// The leaderboard: every player once, with the best score.
// On a website with the leaderboard server (Cloudflare, see README.md) all players share one list.
// Without the server (the game opened as a file, or a copy without the server) the list stays on this device.
(function (DC) {
const { h, app, screens } = DC;
const ME = 'build-a-data-centre-player', LIST = 'build-a-data-centre-board', TOP = 100;
const NAME = /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'-]*$/u;      // the same rule as worker/index.mjs
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
let saves = true;                       // false when the browser does not let us save: then the list lasts until the page closes
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { saves = false; } };

// Who plays here: a random secret code and the last name used. One browser can play under several names. The code goes only to the leaderboard server,
// which keeps a fingerprint of it, so that nobody else can add scores under this name.
let mine = null;
const me = () => {
  if (mine) return mine;
  const x = read(ME);
  if (x && /^[0-9a-f]{32}$/.test(x.code)) return (mine = { code: x.code, name: typeof x.name === 'string' ? x.name : '' });
  const b = new Uint8Array(16); crypto.getRandomValues(b);
  mine = { code: [...b].map(v => v.toString(16).padStart(2, '0')).join(''), name: '' }; write(ME, mine); return mine;
};

// the same checks as the server, so that most mistakes are explained before anything is sent
DC.cleanName = raw => {
  const name = String(raw || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 20) return [name, 'A name needs 2 to 20 characters.'];
  if (!NAME.test(name)) return [name, 'Please use only letters, numbers, spaces, dots, dashes and apostrophes.'];
  if (/https?|www\.|\.(com|net|org|io|xyz)\b/i.test(name)) return [name, 'No web addresses, please.'];
  return [name, ''];
};

// ------------------------------------------------------------------ the server
const address = () => { const b = DC.config && DC.config.board; if (!b || location.protocol === 'file:') return null; try { return new URL(b, location.href).href; } catch { return null; } };
let local = !address();                 // no server: the list lives on this device
const problem = 'The leaderboard has a problem. Please try again later.';
async function ask(method, body) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 9000); let r;
  try { r = await fetch(address(), { method, cache: 'no-store', signal: stop.signal, headers: body ? { 'content-type': 'application/json' } : { 'x-player': me().code }, body: body && JSON.stringify(body) }); }
  catch (e) { throw new Error(e.name === 'AbortError' ? 'The leaderboard does not answer. Please try again in a moment.' : 'The leaderboard cannot be reached. Check the internet connection and try again.'); }
  finally { clearTimeout(timer); }
  const json = /json/.test(r.headers.get('content-type') || '') ? await r.json().catch(() => null) : null;
  if (!json) { if (r.status === 404 || r.ok) { local = true; return null; } throw new Error(problem); }      // a website without the server
  if (!r.ok) throw Object.assign(new Error(json.error || problem), { status: r.status });
  return json;
}

// ------------------------------------------------------------------ the list on this device
let kept = null;
const here = {
  all: () => kept || (kept = (x => Array.isArray(x) ? x.filter(p => p && typeof p.name === 'string' && Number.isInteger(p.best)) : [])(read(LIST))),
  view(list, key) {
    const rows = list.slice().sort((a, b) => b.best - a.best || a.at - b.at).map((p, i) => ({ rank: i + 1, name: p.name, best: p.best, grade: p.grade, client: p.client, region: p.region, kind: p.kind, week: p.week, at: p.at, games: p.games, you: p.name.toLowerCase() === key || undefined }));
    return { top: rows.slice(0, TOP), players: list.length, games: list.reduce((a, p) => a + (p.games || 0), 0), me: rows.find(p => p.you) || null, local: true };
  },
  list: () => here.view(here.all(), me().name.toLowerCase()),
  add(e) {
    const list = here.all(), key = e.name.toLowerCase(); let p = list.find(x => x.name.toLowerCase() === key), better = false;
    if (list.some(x => (x.ids || []).includes(e.game))) return { counted: false, better, ...here.view(list, key) };     // each game counts once, under whatever name
    if (!p) { p = { name: e.name, best: -1, games: 0, ids: [] }; list.push(p); }
    better = e.total > p.best; p.name = e.name; p.games++; p.ids = [...(p.ids || []), e.game].slice(-50);
    if (better) Object.assign(p, { best: e.total, grade: e.grade, client: e.client, region: e.region, kind: e.kind, week: e.week, at: Date.now() });
    write(LIST, list); return { counted: true, better, ...here.view(list, key) };
  },
};

DC.board = {
  get local() { return local; },
  async list() { if (!local) { const x = await ask('GET'); if (x) return { ...x, local: false }; } return here.list(); },
  async add(S, name) {
    const r = DC.results(S), e = { player: me().code, name, game: String(S.seed).toLowerCase().replace(/[^0-9a-z-]/g, '').slice(0, 24) || 'game', total: r.total, grade: r.grade, broke: !!S.broke, client: S.client, region: S.region, kind: S.plot.kind, week: r.end };
    let x = null; if (!local) x = await ask('POST', e);
    if (x) x.local = false; else x = here.add(e);
    mine.name = name; write(ME, mine); return x;
  },
};

// ------------------------------------------------------------------ on the report
const where = p => { const c = DC.clientById[p.client], r = DC.regionById[p.region], n = DC.countryById[String(p.region).slice(0, 2)]; return [c && c.name, r && n ? `${r.name}, ${n.name}` : n && n.name].filter(Boolean).join(' · '); };
const players = n => `${DC.big(n)} ${n === 1 ? 'player' : 'players'}`;

// the button in the yellow box of the report
DC.boardButton = S => {
  const b = h('button.btn', { onclick: () => (S.sent ? app.go('leaders') : send(S, () => { b.lastChild.textContent = 'See the leaderboard'; })) }, DC.icon('cup'), h('span', S.sent ? 'See the leaderboard' : 'Add to the leaderboard'));
  return b;
};

function send(S, after) {
  const r = DC.results(S), name = me().name, box = h('div');
  const input = h('input', { id: 'lb-name', type: 'text', value: name, maxlength: '24', autocomplete: 'nickname', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'send', 'aria-describedby': 'lb-note lb-err', oninput: () => { err.textContent = ''; input.removeAttribute('aria-invalid'); } });
  const err = h('p.err', { id: 'lb-err', role: 'alert' }), go = h('button.btn.main', { type: 'submit' }, DC.icon('cup'), h('span', 'Add my score'));
  const wrong = t => { err.textContent = t; input.setAttribute('aria-invalid', 'true'); input.focus(); };
  const form = h('form', {
    novalidate: '',
    async onsubmit(e) {
      e.preventDefault(); if (go.disabled) return;
      const [clean, bad] = DC.cleanName(input.value); if (bad) return wrong(bad);
      err.textContent = ''; input.removeAttribute('aria-invalid'); go.disabled = true; go.lastChild.textContent = 'Sending…';
      try { const x = await DC.board.add(S, clean); S.sent = 1; app.save(); after(); done(x); }
      catch (ex) { go.disabled = false; go.lastChild.textContent = 'Add my score'; wrong(ex.message); if (ex.status === 409) input.select(); }
    },
  },
  h('p', h('b', `${r.total} points, grade ${r.grade}. `), `${DC.clientById[S.client].name}, ${S.plot.name}.`),
  h('div.field', h('label', { for: 'lb-name' }, 'Your name on the list'), input, err),
  h('p.small.soft', { id: 'lb-note' }, 'Everybody can see this name. Please do not use your full real name. Each name gets its own line on the list, with its best score, the client and the place.', DC.board.local ? ' This copy of the game has no leaderboard server, so the list stays on this device.' : ''),
  h('div.row', { style: { 'margin-top': '18px' } }, go, h('button.btn', { type: 'button', onclick: () => d.close() }, 'Not now')));
  const done = x => {
    const m = x.me, title = !x.counted ? 'This game is already on the list' : !x.better ? 'Your game is counted' : m && m.games > 1 ? 'A new best score' : 'You are on the leaderboard';
    DC.fill(box, h('h2', title),
      m && h('div.place', h('span', 'Number'), h('b', DC.big(m.rank)), h('span', 'of ' + players(x.players))),
      m && h('p', x.counted && !x.better ? `Your best score is still ${m.best} points (${where(m)}).` : `${m.best} points is your best score.`),
      x.local && h('p.small.soft', saves ? 'This list is kept on this device only.' : 'This browser does not let the game save, so this list is gone when you close the page.'),
      h('div.row', { style: { 'margin-top': '18px' } }, h('button.btn.main', { onclick: () => { d.close(); app.go('leaders'); } }, 'See the leaderboard'), h('button.btn', { onclick: () => d.close() }, 'Close')));
    box.querySelector('.btn.main').focus();
  };
  DC.fill(box, h('h2', 'Add your score to the leaderboard'), form);
  const d = app.dialog([box], { label: 'Leaderboard' });
}

// ------------------------------------------------------------------ the list
screens.leaders = function (main, from) {
  const game = from !== 'start' && app.S, body = h('div', { 'aria-live': 'polite' });
  main.append(h('div.page.board',
    h('button.back', { onclick: () => (game ? app.resume() : app.go('start')) }, DC.icon('back'), game ? 'Back to the game' : 'Start screen'),
    h('header', h('h1', 'Leaderboard'), h('p', 'Every name once, with its best score. Finish a project, then add your score from the report.')), body));
  let alive = true;
  const row = p => h('tr' + (p.you ? '.you' : ''),
    h('td.n.rank', p.rank),
    h('td', h('div.who', h('b', p.name), p.you && h('span.flag', 'you')), h('div.small.soft', DC.icon(p.kind in DC.kinds ? p.kind : 'park'), h('span', where(p), p.games > 1 ? ` · ${p.games} games` : ''))),
    h('td.n', h('span.pts', h('span.gr', h('span.vh', 'grade '), p.grade), h('b', p.best))));
  const show = x => {
    const inside = x.top.some(p => p.you);
    DC.fill(body,
      x.local && DC.say(`This copy of the game has no leaderboard server, so I keep the list on this device only.${saves ? '' : ' This browser does not let me save it, so it is gone when you close the page.'} When the game runs on its website, all players share one list.`, 'worried'),
      x.top.length ? [
        h('p.soft', { style: { margin: '20px 0 6px' } }, `${players(x.players)}, ${DC.big(x.games)} ${x.games === 1 ? 'game' : 'games'}.`, x.me && !inside ? ` You are number ${DC.big(x.me.rank)}.` : ''),
        h('div.scrolls', h('table.lb', h('thead', h('tr', h('th.n', 'Place'), h('th', 'Player'), h('th.n', 'Points'))),
          h('tbody', x.top.map(row), x.me && !inside && [h('tr.gap', h('td', { colspan: '3' }, '…')), row(x.me)]))),
      ] : h('div.empty', h('p', 'Nobody is on the list yet.'), h('p.soft', 'Finish a project, and your score can be the first one.')),
      h('p.small.soft', { style: { 'margin-top': '26px', 'max-width': '46em' } }, 'The points are counted in the browser of each player, the same way as on your report. One browser can play under several names, for example one for each person at home. Each browser keeps a secret code, so nobody else can add scores under its names. On another computer, please use another name.'));
  };
  const load = async () => {
    DC.fill(body, h('p.soft', { style: { 'margin-top': '20px' } }, 'Loading the leaderboard…'));
    try { const x = await DC.board.list(); if (alive) show(x); }
    catch (e) { if (alive) DC.fill(body, h('div.empty', h('p', e.message), h('button.btn', { onclick: load }, 'Try again'))); }
  };
  load();
  return { leave() { alive = false; } };
};
})(globalThis.DC = globalThis.DC || {});
