// Start screen (with a small construction site that builds itself) and the choice of the client.
(function (DC) {
const { h, app, screens } = DC;

// a finished project that only exists to look nice
function demo() {
  const S = DC.newGame('cloud', 'demo'), r = DC.regionById['us-va']; DC.act.country(S, 'us'); DC.act.buy(S, r.id, DC.makePlots(r, 'demo').find(p => p.kind === 'park'));
  S.design.structure = 'concrete'; for (const c of DC.choices) S.picked[c.id] = 1; S.layout = DC.autoLayout(S, .2); S.signed = true; const site = DC.makeSite(S);
  for (const u of Object.keys(site.nodes)) { const how = Object.keys(DC.services[u].how)[0]; S.prep[u] = { st: 'done', left: 0, total: 1, how, path: DC.findRoute(site, u, [], how) }; }
  for (const id of ['permit', 'ground', 'grid', 'orders', 'survey']) S.prep[id] = { st: 'done', left: 0, total: 1, deposit: 0 };
  DC.act.breakGround(S); S.log = []; S.ask = null; return S;
}
const progress = (S, w) => { S.build.now = null; for (const s of S.build.stages) { const k = Math.min(s.total, w); s.left = s.total - k; w -= k; if (s.left && !S.build.now) S.build.now = s.id; } };

screens.start = function (main) {
  // a finished project cannot be continued: the start screen then offers only a new one
  const old = app.S ? app.pack() : app.saved(), S0 = old && old.S, open = S0 && S0.phase !== 'report', where = S0 && (S0.plot ? `${S0.plot.name}, week ${S0.end || S0.week}` : DC.clientById[S0.client].name), box = h('div.stage', { 'aria-hidden': 'true' });
  main.append(h('div.hero', h('div.sign',
    h('h1', 'Build a data centre'),
    h('p', 'A client gives you about $150 million. Pick a country, buy land, bring in the road, the power and the fibre, and build a data centre that keeps running when the lights go out.'),
    h('div.row', open && h('button.btn.dark', { onclick: () => { if (!app.S) app.unpack(old); app.resume(); } }, DC.icon('play'), h('span', 'Continue', h('span.sub', { style: { color: 'inherit' } }, where))),
      h('button.btn.main', { onclick: () => open ? app.confirm('Start a new project?', `Your project “${where}” will be replaced.`, 'Start new', () => app.go('clients')) : app.go('clients') }, 'New project')),
    h('div.row', { style: { gap: '4px 22px' } }, h('button.link', { onclick: app.help }, 'How to play'), h('button.link', { onclick: () => app.go('sources') }, 'Where the numbers come from'), h('button.link', { onclick: () => app.go('leaders', 'start') }, 'Leaderboard'), DC.hosted()),
    DC.say('I am Rivet, your site manager. I know how to dig. You decide where, and why.', 'happy')), box));
  const stage = new DC.Stage(box, { quiet: true }), S = demo(), all = S.build.stages.reduce((a, s) => a + s.total, 0); let w = stage.scene.calm ? all * .5 : all * .18; progress(S, w); stage.pace = 1; stage.show(S);
  const timer = stage.scene.calm ? 0 : setInterval(() => { if (document.hidden) return; w += 1; if (w > all + 14) w = 1; S.phase = w >= all ? 'report' : 'build'; progress(S, Math.min(all, w)); stage.scene.refresh(); }, 620);
  return { leave() { clearInterval(timer); stage.leave(); } };
};

screens.clients = function (main) {
  const pct = t => (t * 100).toFixed(t >= .9999 ? 2 : t > .999 ? 2 : 1) + '%';
  main.append(h('div.page', h('button.back', { onclick: () => app.go('start') }, DC.icon('back'), 'Start screen'), h('header', h('h1', 'Who are you building for?'), h('p', 'The client pays for the project and brings the servers. You deliver the land, the building, the power and the cooling.')),
    h('div.clients', DC.clients.map(c => h('article.client', h('div.top', DC.clientPic(c.id), h('div', h('h2', c.name), h('div.soft', `${c.kind} · ${c.level}`))),
      h('p', c.pitch), h('div.four', [[`$${c.budget}M`, 'budget'], [c.mw + ' MW', 'for the servers'], [pct(c.target), `uptime: at most ${DC.minutes((1 - c.target) * 525600)} offline per year`], [c.weeks + ' weeks', 'until the date in the contract']].map(([a, b]) => h('div', h('b', a), h('span', b)))),
      h('ul', { 'aria-label': 'Wishes' }, c.wishes.map(w => h('li', w.text)), h('li', `${c.kw} kW in each rack`)),
      h('button.btn.main', { onclick: () => { app.S = DC.newGame(c.id, Date.now().toString(36)); DC.sound('cash'); app.go('world'); } }, `Work for ${c.name}`))),
      h('div.client.tipcard', DC.say('First time? Take Popcorn TV. They forgive small mistakes, and 8 MW is enough to learn everything. The bank does not forgive.', 'happy')))));
};
})(globalThis.DC = globalThis.DC || {});
