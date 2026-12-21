// Leaderboard server of "Build a data centre", for Cloudflare Workers.
// Cloudflare serves the game files as static assets. This script only answers /api/scores and keeps
// one row per name, with its best score, in a D1 database. It creates its tables itself (see SCHEMA).
// One browser can play under several names (a family on one computer); a name belongs to the browser that used it first.
//
//   GET  /api/scores   the best 100 names, and how many names and games there are.
//                      With the header  X-Player: <code>  the names of that browser are marked, with the place of the last one used.
//   POST /api/scores   { player, name, game, total, grade, broke, client, region, kind, week }
//
// The score is calculated in the player's browser, so somebody who really wants to cheat can send a
// false one. The checks below stop mistakes and simple tricks. Bad rows can be deleted by hand (README.md).

export const GRADES = [[90, 'S'], [80, 'A'], [69, 'B'], [57, 'C'], [45, 'D'], [30, 'E'], [0, 'F']];   // the same as DC.grade
export const grade = total => GRADES.find(([min]) => total >= min)[1];
export const CLIENTS = ['stream', 'cloud', 'green', 'bank', 'ai'];
export const COUNTRIES = ['us', 'ca', 'br', 'ie', 'gb', 'de', 'no', 'is', 'ro', 'ae', 'in', 'sg', 'jp', 'au', 'za', 'ke', 'ua'];
export const KINDS = ['park', 'ready', 'farm', 'brown', 'mine', 'sea'];
export const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u;
const TOP = 100, PAUSE = 15000, MAX_BODY = 2000, CODE = /^[0-9a-f]{32}$/, DAILY = 5000, MAX_NAMES = 10;
const FIELDS = 'name, best, grade, client, region, kind, week, best_at, games';

// The tables. The server creates them the first time it finds them missing, so a new database needs no setup.
export const SCHEMA = [
  // one row per name, with its best score
  `CREATE TABLE IF NOT EXISTS names (
    name_key TEXT PRIMARY KEY,        -- the name in small letters: two browsers cannot share a name
    owner    TEXT NOT NULL,           -- SHA-256 of the secret code that the browser keeps
    name     TEXT NOT NULL,
    best     INTEGER NOT NULL,        -- the best score, 0 to 100, and where and for whom it was reached
    grade    TEXT NOT NULL,
    client   TEXT NOT NULL,
    region   TEXT NOT NULL,
    kind     TEXT NOT NULL,
    week     INTEGER NOT NULL,
    best_at  INTEGER NOT NULL,        -- when, in milliseconds since 1970
    games    INTEGER NOT NULL DEFAULT 0,
    last_at  INTEGER NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS names_rank ON names (best DESC, best_at)',
  'CREATE INDEX IF NOT EXISTS names_owner ON names (owner, last_at)',
  // one row per game of each browser, so that each game counts only once, under whatever name
  'CREATE TABLE IF NOT EXISTS games (player TEXT NOT NULL, game TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, game))',
  // counters, so that the list does not need to count every row; and today's games, for the limit of each day
  "CREATE TABLE IF NOT EXISTS stats (id INTEGER PRIMARY KEY CHECK (id = 1), players INTEGER NOT NULL, games INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', today INTEGER NOT NULL DEFAULT 0)",
  'INSERT OR IGNORE INTO stats (id, players, games) VALUES (1, 0, 0)',
];
// Until 21 December 2026 the list kept one row per browser, in the table players. Its rows are copied into names once, while names is still empty;
// players stays as it was.
const MOVE = 'INSERT OR IGNORE INTO names (name_key, owner, name, best, grade, client, region, kind, week, best_at, games, last_at) SELECT name_key, id, name, best, grade, client, region, kind, week, best_at, games, last_at FROM players WHERE NOT EXISTS (SELECT 1 FROM names)';
export async function setup(db) {
  const old = await db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'players'").first();
  // one batch is one transaction: nobody can add a name between making the table and filling it
  await db.batch([...SCHEMA, ...(old ? [MOVE] : [])].map(sql => db.prepare(sql)));
}
const TAKEN = 'Somebody already plays with this name. Please choose another one.';

class Refusal extends Error { constructor(status, message) { super(message); this.status = status; } }
const no = (status, message) => { throw new Refusal(status, message); };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...cors(request, env) };
    const send = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status, headers });
    if (url.pathname !== '/api/scores') return send(404, { error: 'Not found.' });
    if (request.method === 'OPTIONS') return send(204);
    if (request.method !== 'GET' && request.method !== 'POST') return send(405, { error: 'Only GET and POST.' });
    try {
      const body = request.method === 'POST' ? await read(request) : null;
      const run = () => (request.method === 'POST' ? add(env, body) : board(env, request.headers.get('x-player')));
      try { return send(200, await run()); } catch (e) {
        if (!/no such table/i.test(String(e && e.message))) throw e;
        await setup(env.DB); return send(200, await run());          // a new database: make the tables, then try again
      }
    } catch (e) {
      if (e instanceof Refusal) return send(e.status, { error: e.message });
      console.error(e);
      return send(500, { error: 'The leaderboard has a problem. Please try again later.' });
    }
  },
};

// Only needed when the game runs on another website than this server, for example on GitHub Pages.
// Set ALLOWED_ORIGINS to that address, for example "https://yourname.github.io".
function cors(request, env) {
  const origin = request.headers.get('origin'), allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type, x-player', 'access-control-max-age': '86400', vary: 'Origin' };
}

async function read(request) {
  const text = await request.text(); if (text.length > MAX_BODY) no(413, 'Too much data.');
  try { return JSON.parse(text); } catch { return no(400, 'That is not JSON.'); }
}
const clock = env => (typeof env.clock === 'function' ? env.clock() : Date.now());        // the tests bring their own clock

// The browser keeps a random secret code. The database only keeps its SHA-256, so the database reveals no codes.
async function idOf(code) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 20) no(400, 'A name needs 2 to 20 characters.');
  if (!NAME.test(name)) no(400, 'Please use only letters, numbers, spaces, dots, dashes and apostrophes.');
  if (/https?|www\.|\.(com|net|org|io|xyz)\b/i.test(name)) no(400, 'No web addresses, please.');
  return name;
}

function check(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) no(400, 'Nothing to add.');
  if (!CODE.test(String(b.player || ''))) no(400, 'The player code is missing.');
  const name = cleanName(b.name), total = b.total;
  if (!Number.isInteger(total) || total < 0 || total > 100) no(400, 'A score is a whole number from 0 to 100.');
  if (b.grade !== grade(total)) no(400, 'The grade does not match the score.');
  if (b.broke === true && total > 25) no(400, 'A project that ran out of money has 25 points at most.');
  if (!/^[0-9a-z-]{1,24}$/.test(String(b.game || ''))) no(400, 'The game code is missing.');
  if (!CLIENTS.includes(b.client)) no(400, 'Unknown client.');
  if (!/^[a-z]{2}-[a-z]{2}$/.test(String(b.region || '')) || !COUNTRIES.includes(b.region.slice(0, 2))) no(400, 'Unknown region.');
  if (!KINDS.includes(b.kind)) no(400, 'Unknown kind of land.');
  if (!Number.isInteger(b.week) || b.week < 0 || b.week > 1000) no(400, 'Unknown week.');
  return { name, key: name.toLowerCase(), total, grade: b.grade, client: b.client, region: b.region, kind: b.kind, week: b.week, game: b.game };
}

const row = r => ({ name: r.name, best: r.best, grade: r.grade, client: r.client, region: r.region, kind: r.kind, week: r.week, at: r.best_at, games: r.games });

async function totals(db) { const s = await db.prepare('SELECT players, games FROM stats WHERE id = 1').first(); return { players: s ? s.players : 0, games: s ? s.games : 0 }; }

// the place of one name of this browser: everybody with more points is above, and with the same points whoever reached them first
async function standing(db, key, id) {
  const me = await db.prepare(`SELECT ${FIELDS} FROM names WHERE name_key = ? AND owner = ?`).bind(key, id).first();
  if (!me) return null;
  const above = await db.prepare('SELECT COUNT(*) AS n FROM names WHERE best > ? OR (best = ? AND best_at < ?)').bind(me.best, me.best, me.best_at).first();
  return { rank: above.n + 1, ...row(me), you: true };
}

async function board(env, code) {
  const db = env.DB, id = code && CODE.test(code) ? await idOf(code) : null;
  const top = await db.prepare(`SELECT owner, name_key, ${FIELDS} FROM names ORDER BY best DESC, best_at ASC LIMIT ${TOP}`).all();
  const list = top.results.map((r, i) => ({ rank: i + 1, ...row(r), ...(id && r.owner === id ? { you: true } : {}) }));
  // me: the name that this browser used last
  const last = id && await db.prepare('SELECT name_key FROM names WHERE owner = ? ORDER BY last_at DESC LIMIT 1').bind(id).first();
  const me = last ? list.find((x, i) => top.results[i].name_key === last.name_key) || await standing(db, last.name_key, id) : null;
  return { top: list, ...(await totals(db)), me };
}

async function add(env, body) {
  const e = check(body), db = env.DB, id = await idOf(body.player), now = clock(env), day = new Date(now).toISOString().slice(0, 10);
  const answer = async (counted, better) => ({ counted, better, me: await standing(db, e.key, id), ...(await totals(db)) });
  const forget = () => db.prepare('DELETE FROM games WHERE player = ? AND game = ?').bind(id, e.game).run();
  // every game counts once, even if the button is pressed twice, and also under another name
  if (await db.prepare('SELECT 1 AS x FROM games WHERE player = ? AND game = ?').bind(id, e.game).first()) return answer(false, false);
  const mine = await db.prepare('SELECT COUNT(*) AS n, MAX(last_at) AS last FROM names WHERE owner = ?').bind(id).first();
  if (mine.last != null && now - mine.last < PAUSE) no(429, 'One moment, please. Try again in a few seconds.');
  const old = await db.prepare('SELECT owner, best FROM names WHERE name_key = ?').bind(e.key).first();
  if (old && old.owner !== id) no(409, TAKEN);
  if (!old && mine.n >= MAX_NAMES) no(409, `This browser already plays under ${MAX_NAMES} names. Please use one of them.`);
  // a limit for each day keeps a flood of false scores inside the free plan of Cloudflare
  const stats = await db.prepare('SELECT day, today FROM stats WHERE id = 1').first();
  if (stats && stats.day === day && stats.today >= (Number(env.DAILY_LIMIT) || DAILY)) no(429, 'The leaderboard takes no more scores today. Please try again tomorrow.');
  const game = await db.prepare('INSERT OR IGNORE INTO games (player, game, score, at) VALUES (?, ?, ?, ?)').bind(id, e.game, e.total, now).run();
  if (!game.meta.changes) return answer(false, false);
  const better = !old || e.total > old.best;
  let done;
  try {
    done = await db.batch([
      // if another browser took this name a moment ago, nothing changes (the WHERE), and the game is refused below
      db.prepare(`INSERT INTO names (name_key, owner, name, best, grade, client, region, kind, week, best_at, games, last_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT (name_key) DO UPDATE SET name = excluded.name, games = games + 1, last_at = excluded.last_at`
        + (better ? ', best = excluded.best, grade = excluded.grade, client = excluded.client, region = excluded.region, kind = excluded.kind, week = excluded.week, best_at = excluded.best_at' : '')
        + ' WHERE names.owner = excluded.owner')
        .bind(e.key, id, e.name, e.total, e.grade, e.client, e.region, e.kind, e.week, now, now),
      db.prepare('UPDATE stats SET players = players + ?, games = games + 1, today = CASE WHEN day = ? THEN today + 1 ELSE 1 END, day = ? WHERE id = 1 AND EXISTS (SELECT 1 FROM names WHERE name_key = ? AND owner = ?)')
        .bind(old ? 0 : 1, day, day, e.key, id),
    ]);
  } catch (err) { await forget(); throw err; }
  if (!done[0].meta.changes) { await forget(); no(409, TAKEN); }
  return answer(true, better);
}
