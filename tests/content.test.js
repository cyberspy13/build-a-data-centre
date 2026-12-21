// Texts, events and questions.
const test = require('node:test'), assert = require('node:assert/strict'), DC = require('./load.js');
const started = (region, i, change) => { const r = DC.regionById[region], S = DC.newGame('cloud', 'c'); DC.act.country(S, r.country); DC.act.buy(S, region, DC.makePlots(r, 'c')[i]); Object.assign(S.design, change); S.layout = DC.autoLayout(S); for (const c of DC.undecided(S)) DC.act.choose(S, c.id, S.design[c.id]); DC.act.sign(S); S.ask = null; return S; };

test('every answer of every event works, before and during construction', () => {
  for (const phase of ['prep', 'build']) for (const [reg, kind] of [['gb-se', 'farm'], ['is-re', 'park'], ['no-we', 'mine'], ['ae-du', 'sea']]) {
    const i = DC.makePlots(DC.regionById[reg], 'c').findIndex(p => p.kind === kind), fresh = started(reg, i);
    for (const id of ['road', 'powerA', 'fibreA', 'water', 'grid', 'permit', 'ground', 'orders']) fresh.prep[id] = { st: phase === 'prep' ? 'run' : 'done', left: 30, total: 40, how: 'gravel', deposit: 5 };
    if (phase === 'build') { fresh.prep.road.how = 'asphalt'; fresh.prep.survey = { st: 'done' }; assert.equal(DC.act.breakGround(fresh), ''); }
    const saved = JSON.stringify(fresh);
    for (const e of DC.events.filter(x => x.phase.includes(phase))) for (let k = 0; k < e.opts(JSON.parse(saved)).length; k++) {
      const S = JSON.parse(saved); S.ask = { type: 'event', id: e.id };
      const text = DC.act.answer(S, k); assert.ok(text && text.length > 10, `${e.id} answer ${k} says nothing`); assert.ok(isFinite(S.money) && S.quality >= 0 && S.quality <= 1, e.id);
    }
  }
});
test('every event has a title, a text, at least two answers and a true story', () => {
  const S = started('gb-se', 1); S.prep.grid = { st: 'run', left: 40, total: 60 };
  for (const e of DC.events) { const text = typeof e.text === 'function' ? e.text(S) : e.text; assert.ok(e.title && text.length > 40 && e.real.length > 40, e.id); assert.ok(e.opts(S).length >= 2, e.id); for (const o of e.opts(S)) assert.ok(o.t && o.d, e.id); }
});
test('questions have four different answers and an explanation', () => {
  for (const q of DC.quiz) { assert.equal(new Set(q.o).size, 4, q.id); assert.equal(q.a, 0, q.id); assert.ok(q.why.length > 40, q.id); assert.ok(q.on.length, q.id); }
  for (const t of ['place', 'site', 'design', ...DC.STAGES.map(s => s.id)]) assert.ok(DC.quiz.filter(q => q.on.includes(t)).length >= 3, 'few questions for ' + t);
});
test('budgets average 150 million', () => assert.equal(DC.clients.reduce((a, c) => a + c.budget, 0) / DC.clients.length, 150));
test('efficiency is physically sensible', () => {
  const base = DC.basicDesign(started('ie-du', 0)), pue = (r, c, x) => DC.efficiency({ ...base, cooling: c, ...x }, DC.regionById[r], { cold: 10 }).pue;
  for (const r of Object.keys(DC.regionById)) for (const c of DC.choiceById.cooling.options) { const v = pue(r, c.id); assert.ok(v > 1.05 && v < 1.6, `${r} ${c.id} ${v}`); }
  assert.ok(pue('ie-du', 'chiller') < pue('ae-ad', 'chiller') - .1, 'cold places need less cooling');
  assert.ok(pue('ae-ad', 'chiller', { temp: 't27' }) < pue('ae-ad', 'chiller', { temp: 't20' }) - .03, 'warm halls need less cooling');
  assert.ok(pue('de-fr', 'chiller', { air: 'open' }) > pue('de-fr', 'chiller', { air: 'hot' }) + .02, 'containment helps');
});
test('more spare machines always mean less downtime and more cost', () => {
  const S = started('us-va', 0); let last = [1e9, 0];
  for (const p of ['n', 'n1', 'n32', '2n']) { const T = { ...S, design: { ...S.design, power: p } }, now = [DC.downtime(T).parts.power, DC.buildCost(T).total]; assert.ok(now[0] < last[0] && now[1] > last[1], p); last = now; }
});
test('every local law can be obeyed', () => {
  const { improve } = require('./bot.js');
  for (const [r, cl] of [['de-fr', 'bank'], ['de-no', 'stream'], ['sg-we', 'cloud'], ['sg-we', 'ai'], ['ie-du', 'cloud']]) { const S = started(r, 0); S.client = cl; S.design = DC.basicDesign(S); S.prep.plant = {}; improve(S, 1); assert.ok(DC.lawCheck(S).ok, `${r} ${cl}: ${(DC.lawCheck(S).bad || []).join()}`); }
});
test('air attacks add downtime, and rock and concrete protect', () => {
  const r = DC.regionById['ua-od'], plots = DC.makePlots(r, 'c'), park = started('ua-od', plots.findIndex(p => p.kind === 'park')), mine = started('ua-od', plots.findIndex(p => p.kind === 'mine'));
  const calm = S => { const keep = r.haz; r.haz = [...keep.slice(0, 4), 0]; try { return DC.downtime(S).parts.disaster; } finally { r.haz = keep; } };
  const war = S => DC.downtime(S).parts.disaster - calm(S), concrete = { ...park, design: { ...park.design, structure: 'concrete' } };
  assert.ok(war(park) > 30, 'attacks cost a park plot ' + war(park));
  assert.ok(war(mine) < war(park) * .3, 'rock protects');
  assert.ok(war(concrete) < war(park), 'concrete protects');
  for (const c of DC.countries) if (c.id !== 'ua') for (const x of c.regions) assert.ok(!x.haz[4], x.id + ' is not at war');
});
