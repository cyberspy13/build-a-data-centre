// Computer players. They use the same actions as a human, so a whole game can be tested in milliseconds.
const DC = require('./load.js');

// Predicts the result of a design before the work is done
function guess(S) {
  const f = DC.forecast(S), T = { ...S, money: f.left - 3, end: f.end + 4, net: { ...S.net, fibres: 2, shared: 0 }, test: { pass: true, runs: 1 }, quiz: { right: 8, total: 10 }, marks: [], layout: null };
  return DC.results(T).cats.reduce((a, c) => a + c.points, 0) - (DC.lawCheck({ ...S, prep: { ...S.prep, plant: {} } })?.ok === false ? 10 : 0);
}
function improve(S, rounds = 2) {
  for (let r = 0; r < rounds; r++) for (const c of DC.choices) {
    let best = S.design[c.id], top = -1; for (const o of c.options) { if (DC.blocked(S, c.id, o)) continue; const s = guess({ ...S, design: { ...S.design, [c.id]: o.id } }); if (s > top + .01) { top = s; best = o.id; } }
    S.design[c.id] = best;
  }
}
// skill: 'careless' | 'basic' | 'expert'. opts.design: choices that replace the robot's own; opts.perfect: every question of the inspector right
function play(clientId, regionId, plotIndex, seed, skill, watch, opts = {}) {        // watch(S) is called once every turn of the loop
  const S = DC.newGame(clientId, seed), region = DC.regionById[regionId], careless = skill === 'careless', expert = skill === 'expert';
  DC.act.country(S, region.country);
  const plots = DC.makePlots(region, S.seed), plot = plots[Math.min(plotIndex, plots.length - 1)]; DC.act.buy(S, regionId, plot);
  const must = e => { if (e) throw new Error(`${clientId} ${plot.id} ${skill}: ${e}`); };
  if (careless) { const r = DC.rng(seed + 'x'); for (const c of DC.choices) { const ok = c.options.filter(o => !DC.blocked(S, c.id, o)); if (ok.length) S.design[c.id] = r.pick(ok).id; } }
  if (expert) improve(S);
  if (opts.design) Object.assign(S.design, opts.design);
  S.layout = expert ? DC.autoLayout(S) : DC.autoLayout(S, 1, 72); if (!S.layout) { S.design.structure = 'concrete'; S.layout = DC.autoLayout(S, 4); } if (!S.layout) { S.design.structure = 'tower'; S.layout = DC.autoLayout(S, 4); }
  if (!S.layout) return { S, unfit: true };
  for (const c of DC.undecided(S)) must(DC.act.choose(S, c.id, S.design[c.id]));          // a player must make every decision before signing
  must(DC.act.sign(S));
  const rule = DC.countryById[S.country].rule, onsite = rule && rule.id === 'onsite', site = DC.makeSite(S);
  if (!careless) must(DC.act.survey(S));
  const go = (u, how) => must(DC.act.route(S, u, how, DC.findRoute(site, u, [], how)));
  const rush = expert && !onsite && DC.prices(S).grid.weeks > 48;
  for (let guard = 0; guard < 400 && S.phase !== 'report'; guard++) {
    if (watch) watch(S);
    if (S.ask) {
      if (S.ask.type === 'quiz') { const q = DC.quizById[S.ask.id], right = opts.perfect ? (DC.roll(S), true) : DC.roll(S) < (careless ? .35 : expert ? .9 : .65); DC.act.quiz(S, right ? q.a : (q.a + 1) % 4); }
      else if (S.ask.type === 'event') { const o = DC.eventById[S.ask.id].opts(S); DC.act.answer(S, careless ? o.length - 1 : 0); }
      DC.act.close(S); continue;
    }
    if (S.phase === 'prep') {
      const st = id => DC.state(S, id);
      if (st('orders') === 'todo') must(DC.act.orders(S));
      if (st('permit') === 'todo') must(DC.act.permit(S, expert));
      if (st('road') === 'todo') go('road', careless ? 'gravel' : 'asphalt');
      if (st('powerA') === 'todo') go('powerA', 'over');
      if (st('water') === 'todo') go('water', 'pipe');
      if (st('fibreA') === 'todo') go('fibreA', 'duct');
      if (!careless && st('fibreB') === 'todo' && (expert || S.client !== 'stream')) go('fibreB', 'duct');
      if (onsite) { if (st('plant') === 'todo') must(DC.act.plant(S)); } else if (st('grid') === 'todo') must(DC.act.grid(S));
      if (rush && st('bridge') === 'todo') must(DC.act.bridge(S));
      if (st('ground') === 'todo' && (careless || st('survey') === 'done')) must(DC.act.ground(S, 0));
      if (DC.checklist(S).ready) { must(DC.act.breakGround(S)); continue; }
    }
    if (S.phase === 'test') { if (careless) DC.act.test(S, false); else { DC.act.test(S, true); for (let k = 0; k < 4 && !S.test.pass; k++) DC.act.fix(S); DC.act.open(S); } break; }
    DC.tick(S);
  }
  if (S.phase !== 'report') throw new Error(`${clientId} ${plot.id} ${skill}: never finished, phase ${S.phase}, week ${S.week}, ${JSON.stringify(DC.checklist(S).list.filter(x => !x.done).map(x => x.id))}`);
  return { S, r: DC.results(S) };
}
module.exports = { play, improve, guess };
