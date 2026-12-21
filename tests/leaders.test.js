// The leaderboard server (worker/index.mjs) with a pretend Cloudflare D1 database (tests/fake-d1.js).
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const DC = require('./load.js'), fakeD1 = require('./fake-d1.js'), worker = import('../worker/index.mjs');
const regions = DC.countries.map(c => c.regions[0].id), code = n => n.toString(16).padStart(32, '0');
const entry = (o = {}) => ({ player: code(1), name: 'Ana', game: 'g1', total: 84, grade: 'A', broke: false, client: 'bank', region: regions[3], kind: 'park', week: 120, ...o });

async function server(vars = {}) {
  const w = (await worker).default; let now = Date.UTC(2026, 11, 20, 10);
  const env = { DB: fakeD1(), ASSETS: { fetch: async () => new Response('game file') }, clock: () => now, ...vars };
  const call = async (method, body, headers = {}, where = '/api/scores') => {
    const r = await w.fetch(new Request('https://game.test' + where, { method, headers, body: body == null ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
    const text = await r.text(); return { status: r.status, headers: r.headers, text, data: /json/.test(r.headers.get('content-type') || '') && text ? JSON.parse(text) : null };
  };
  return { env, call, later: (ms = 20000) => { now += ms; }, send: o => call('POST', entry(o)), look: n => call('GET', null, n == null ? {} : { 'x-player': code(n) }) };
}

test('the server knows the same grades, clients, countries and kinds of land as the game', async () => {
  const w = await worker;
  for (let t = 0; t <= 100; t++) assert.equal(w.grade(t), DC.grade(t), 'grade for ' + t);
  assert.deepEqual(w.CLIENTS, DC.clients.map(c => c.id));
  assert.deepEqual(w.COUNTRIES, DC.countries.map(c => c.id));
  assert.deepEqual([...w.KINDS].sort(), Object.keys(DC.kinds).sort());
  for (const c of DC.countries) for (const r of c.regions) assert.ok(/^[a-z]{2}-[a-z]{2}$/.test(r.id) && r.id.startsWith(c.id + '-'), r.id);
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'leaders.js'), 'utf8').match(/const NAME = (\/.+?\/u)[,;]/);
  assert.ok(ui, 'js/ui/leaders.js checks names too'); assert.equal(ui[1], String(w.NAME), 'the game and the server check names the same way');
});

test('a player gets on the list, and the secret code stays secret', async () => {
  const s = await server();
  let r = await s.look(); assert.equal(r.status, 200); assert.deepEqual(r.data, { top: [], players: 0, games: 0, me: null });
  r = await s.send(); assert.equal(r.status, 200); assert.equal(r.data.counted, true); assert.equal(r.data.better, true);
  assert.equal(r.data.me.rank, 1); assert.equal(r.data.players, 1); assert.equal(r.data.games, 1);
  r = await s.look(1); assert.equal(r.data.top.length, 1); assert.equal(r.data.top[0].name, 'Ana'); assert.equal(r.data.top[0].best, 84); assert.equal(r.data.top[0].you, true); assert.equal(r.data.me.rank, 1);
  const other = await s.look(2); assert.equal(other.data.top[0].you, undefined); assert.equal(other.data.me, null);
  const hash = crypto.createHash('sha256').update(code(1)).digest('hex');
  for (const t of [r.text, other.text]) { assert.ok(!t.includes(code(1)), 'no code'); assert.ok(!t.includes(hash), 'no hash'); assert.ok(!t.includes('"id"')); }
  assert.equal(s.env.DB.sqlite.prepare('SELECT owner FROM names').get().owner, hash, 'the database keeps only the SHA-256 of the code');
});

test('each game counts once, even when the button is pressed twice', async () => {
  const s = await server(); await s.send(); const r = await s.send();
  assert.equal(r.status, 200); assert.equal(r.data.counted, false); assert.equal(r.data.games, 1); assert.equal(r.data.me.games, 1);
});

test('the list keeps the best score of each player', async () => {
  const s = await server(); await s.send();
  s.later(); let r = await s.send({ game: 'g2', total: 50, grade: 'D', client: 'stream' });
  assert.equal(r.data.counted, true); assert.equal(r.data.better, false); assert.equal(r.data.me.best, 84); assert.equal(r.data.me.client, 'bank'); assert.equal(r.data.me.games, 2);
  s.later(); r = await s.send({ game: 'g3', total: 93, grade: 'S', client: 'ai', region: regions[0], kind: 'sea', week: 99 });
  assert.equal(r.data.better, true); const m = r.data.me;
  assert.deepEqual([m.best, m.grade, m.client, m.region, m.kind, m.week, m.games], [93, 'S', 'ai', regions[0], 'sea', 99, 3]);
  assert.equal(r.data.players, 1); assert.equal(r.data.games, 3);
});

test('one player cannot send games very fast', async () => {
  const s = await server(); await s.send();
  const r = await s.send({ game: 'g2' }); assert.equal(r.status, 429);
  s.later(); assert.equal((await s.send({ game: 'g2' })).status, 200);
});

test('a name belongs to one browser, in big or small letters', async () => {
  const s = await server(); await s.send();
  let r = await s.send({ player: code(2), name: ' ANA ', game: 'h1' }); assert.equal(r.status, 409); assert.match(r.data.error, /another one/);
  r = await s.send({ player: code(2), name: 'Ana  Maria', game: 'h1' }); assert.equal(r.status, 200, 'the refused game can be sent again'); assert.equal(r.data.me.name, 'Ana Maria');
  r = await s.send({ player: code(3), name: 'ana', game: 'k1' }); assert.equal(r.status, 409, 'a name stays with the browser that used it first');
  r = await s.send({ player: code(4), name: 'Zoë O\'Neil-Brâncuși', game: 'k1' }); assert.equal(r.status, 200, 'names from many languages');
});

test('wrong or strange entries are refused, and nothing is saved', async () => {
  const s = await server(), bad = [
    { grade: 'S' }, { total: 101, grade: 'S' }, { total: -1, grade: 'F' }, { total: 84.5 }, { total: '84' }, { broke: true, total: 40, grade: 'E' },
    { name: 'A' }, { name: 'x'.repeat(21) }, { name: 'www.example.com' }, { name: 'see https' }, { name: '<b>Ana</b>' }, { name: '   ' }, { name: '-Ana' }, { name: null },
    { client: 'pizza' }, { region: 'xx-aa' }, { region: 'ie' }, { region: '../etc' }, { kind: 'moon' },
    { player: 'abc' }, { player: code(255).toUpperCase() }, { game: '' }, { game: 'A B' }, { week: -1 }, { week: 1001 }, { week: '5' },
  ];
  for (const o of bad) { const r = await s.send(o); assert.equal(r.status, 400, JSON.stringify(o)); assert.ok(r.data.error.length > 5); }
  for (const body of ['[1]', 'null', '{', '"text"']) assert.equal((await s.call('POST', body)).status, 400, body);
  assert.equal((await s.call('POST', JSON.stringify(entry()) + ' '.repeat(3000))).status, 413);
  assert.equal((await s.call('PUT', entry())).status, 405);
  assert.equal((await s.call('GET', null, {}, '/api/other')).status, 404);
  const r = await s.look(1); assert.equal(r.data.top.length, 0); assert.equal(r.data.games, 0);
  assert.equal(s.env.DB.sqlite.prepare('SELECT COUNT(*) AS n FROM games').get().n, 0);
  assert.equal((await s.send({ broke: true, total: 25, grade: 'F' })).status, 200, 'a project without money can have 25 points');
});

test('the same points: whoever reached them first is higher, also after the first 100', async () => {
  const s = await server();
  for (let i = 1; i <= 105; i++) {
    const total = Math.max(0, 100 - i), r = await s.send({ player: code(i), name: 'Player ' + i, game: 'g' + i, total, grade: DC.grade(total) });
    assert.equal(r.status, 200); s.later(1000);
  }
  const r = await s.look(105); assert.equal(r.data.top.length, 100); assert.equal(r.data.players, 105); assert.equal(r.data.me.rank, 105); assert.equal(r.data.me.you, true); assert.ok(!r.data.top.some(x => x.you));
  assert.deepEqual(r.data.top.slice(0, 3).map(x => x.name), ['Player 1', 'Player 2', 'Player 3']);
  assert.deepEqual(r.data.top.slice(98).map(x => [x.rank, x.name, x.best]), [[99, 'Player 99', 1], [100, 'Player 100', 0]]);
  assert.equal((await s.look(101)).data.me.rank, 101);
});

test('a limit for each day keeps the leaderboard inside the free plan', async () => {
  const s = await server({ DAILY_LIMIT: '3' });
  for (let i = 1; i <= 3; i++) assert.equal((await s.send({ player: code(i), name: 'P' + i, game: 'a' })).status, 200);
  const r = await s.send({ player: code(4), name: 'P4', game: 'a' }); assert.equal(r.status, 429); assert.match(r.data.error, /tomorrow/);
  s.later(24 * 3600 * 1000); assert.equal((await s.send({ player: code(4), name: 'P4', game: 'a' })).status, 200);
});

test('if two players take the same new name at the same moment, the second is refused and can try again', async () => {
  const s = await server(); await s.send();
  const real = s.env.DB.prepare;            // pretend that the other player took the name after our check
  s.env.DB.prepare = sql => (/^SELECT owner, best FROM names WHERE name_key/.test(sql) ? { bind: () => ({ first: async () => null }) } : real(sql));
  let r = await s.send({ player: code(2), name: 'ana', game: 'h1' }); assert.equal(r.status, 409);
  s.env.DB.prepare = real;
  assert.equal(s.env.DB.sqlite.prepare("SELECT COUNT(*) AS n FROM games WHERE game = 'h1'").get().n, 0, 'the game was not counted');
  r = await s.send({ player: code(2), name: 'Bo', game: 'h1' }); assert.equal(r.status, 200); assert.equal(r.data.players, 2); assert.equal(r.data.games, 2);
});

test('other websites need permission, and every other address is a file of the game', async () => {
  const s = await server({ ALLOWED_ORIGINS: 'https://someone.github.io' });
  let r = await s.call('OPTIONS', null, { origin: 'https://someone.github.io', 'access-control-request-method': 'POST' });
  assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://someone.github.io'); assert.match(r.headers.get('access-control-allow-headers'), /x-player/);
  r = await s.call('GET', null, { origin: 'https://other.example' }); assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), null);
  r = await s.call('GET', null, {}, '/index.html'); assert.equal(r.text, 'game file');
});

test('a new, empty database gets its tables on the first visit, and making them again does no harm', async () => {
  const w = await worker, d = fakeD1(); await w.setup(d); await w.setup(d);
  assert.deepEqual(d.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map(r => r.name), ['games', 'names', 'stats']);
  assert.equal(d.sqlite.prepare('SELECT COUNT(*) AS n FROM stats').get().n, 1);
  const s = await server(); assert.equal((await s.send()).status, 200, 'the very first visit can be a new score');
});

test('the server takes the score of a finished game, also right on a grade line', async () => {
  const { play } = require('./bot.js'), s = await server(), seen = []; let n = 1;
  // these games end half a point under a grade line, so their points round up to it: 29.6 is 30 points and an E, not an F
  for (const [client, region, plot, skill] of [['bank', 'sg-nw', 1, 'careless'], ['cloud', 'ie-we', 1, 'careless'], ['green', 'ua-dn', 0, 'careless'], ['stream', 'ca-on', 4, 'careless'], ['stream', 'us-mw', 2, 'normal'], ['stream', 'ie-mi', 0, 'expert']]) {
    const { S } = play(client, region, plot, 'g', skill), r = DC.results(S); seen.push(r.total);
    assert.equal(r.grade, DC.grade(r.total), `${client} ${region}: ${r.total} points, but grade ${r.grade}`);
    s.later(); n++;      // what the game sends (js/ui/leaders.js)
    const x = await s.send({ player: code(n), name: 'Player ' + n, game: 'g' + n, total: r.total, grade: r.grade, broke: !!S.broke, client: S.client, region: S.region, kind: S.plot.kind, week: r.end });
    assert.equal(x.status, 200, `${client} ${region}, ${r.total} points: ${x.text}`);
  }
  assert.ok([30, 45, 57, 69, 80, 90].some(t => seen.includes(t)), 'no game ends on a grade line any more, find new ones: ' + seen.join(', '));
});

test('one browser can play under several names, each on its own line', async () => {
  const s = await server(); await s.send({ name: 'owner', game: 'g1', total: 57, grade: 'C' });
  s.later(); let r = await s.send({ name: 'owner2', game: 'g2', total: 64, grade: 'C' });
  assert.equal(r.status, 200); assert.equal(r.data.me.name, 'owner2'); assert.equal(r.data.me.games, 1); assert.equal(r.data.players, 2); assert.equal(r.data.games, 2);
  r = await s.look(1); assert.deepEqual(r.data.top.map(x => [x.name, x.best, x.games, x.you]), [['owner2', 64, 1, true], ['owner', 57, 1, true]]);
  assert.equal(r.data.me.name, 'owner2', 'the place shown is the one of the name used last');
  assert.ok(!(await s.look(2)).data.top.some(x => x.you), 'another browser sees no "you"');
  s.later(); r = await s.send({ name: 'Owner', game: 'g3', total: 70, grade: 'B' }); assert.equal(r.data.me.name, 'Owner', 'big or small letters: the same line'); assert.equal(r.data.me.best, 70); assert.equal(r.data.players, 2);
  s.later(); r = await s.send({ name: 'owner3', game: 'g3', total: 70, grade: 'B' }); assert.equal(r.data.counted, false, 'a game counts once, also under another name'); assert.equal(r.data.me, null); assert.equal(r.data.games, 3);
  r = await s.send({ player: code(2), name: 'OWNER2', game: 'x1' }); assert.equal(r.status, 409, 'nobody else can use these names');
});

test('one browser can use at most 10 names', async () => {
  const s = await server();
  for (let i = 1; i <= 10; i++) { assert.equal((await s.send({ name: 'Name ' + i, game: 'g' + i })).status, 200); s.later(); }
  let r = await s.send({ name: 'Name 11', game: 'g11' }); assert.equal(r.status, 409); assert.match(r.data.error, /10 names/);
  r = await s.send({ name: 'name 3', game: 'g11' }); assert.equal(r.status, 200, 'its own names still work, and the refused game was not counted');
});

test('an old list with one line per browser moves to one line per name by itself', async () => {
  const s = await server(), db = s.env.DB.sqlite, hash = crypto.createHash('sha256').update(code(1)).digest('hex');
  // the tables of the old server, with one player who renamed themselves from owner to owner2
  db.exec(`CREATE TABLE players (id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE, best INTEGER NOT NULL, grade TEXT NOT NULL, client TEXT NOT NULL, region TEXT NOT NULL, kind TEXT NOT NULL, week INTEGER NOT NULL, best_at INTEGER NOT NULL, games INTEGER NOT NULL DEFAULT 0, last_at INTEGER NOT NULL);
    CREATE TABLE games (player TEXT NOT NULL, game TEXT NOT NULL, score INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, game));
    CREATE TABLE stats (id INTEGER PRIMARY KEY CHECK (id = 1), players INTEGER NOT NULL, games INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', today INTEGER NOT NULL DEFAULT 0);
    INSERT INTO stats (id, players, games) VALUES (1, 1, 2);`);
  db.prepare('INSERT INTO players VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(hash, 'owner2', 'owner2', 64, 'C', 'stream', regions[10], 'sea', 189, 1, 2, 1);
  db.prepare("INSERT INTO games VALUES (?, 'g1', 57, 1), (?, 'g2', 64, 1)").run(hash, hash);
  let r = await s.look(1); assert.equal(r.status, 200);
  assert.deepEqual(r.data.top.map(x => [x.name, x.best, x.games, x.you]), [['owner2', 64, 2, true]]); assert.equal(r.data.players, 1); assert.equal(r.data.games, 2);
  r = await s.send({ name: 'owner', game: 'g1', total: 57, grade: 'C' }); assert.equal(r.data.counted, false, 'old games still count once');
  r = await s.send({ name: 'owner', game: 'g3', total: 57, grade: 'C' }); assert.equal(r.status, 200); assert.equal(r.data.players, 2, 'a new name is a new line'); assert.equal(r.data.games, 3);
  r = await s.send({ player: code(2), name: 'owner2', game: 'x1' }); assert.equal(r.status, 409, 'the moved name still belongs to its browser');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM players').get().n, 1, 'the old table stays as it was');
  db.exec("DELETE FROM names WHERE name_key = 'owner2'"); await (await worker).setup(s.env.DB);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM names WHERE name_key = 'owner2'").get().n, 0, 'the copy happens once: a removed name does not come back');
});
