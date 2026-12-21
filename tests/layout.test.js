// Every design must fit on some plot, and the automatic layout must be a good one.
const test = require('node:test');
const assert = require('node:assert/strict');
const DC = require('./load.js');

const cases = [];
let i = 0;
for (const c of DC.countries) for (const r of c.regions) for (const plot of DC.makePlots(r, 'L')) {
  const S = { client: DC.clients[i++ % 5].id, country: c.id, region: r.id, plot }; S.design = DC.basicDesign(S); cases.push(S);
}
test('a basic design is always allowed', () => {
  for (const S of cases) for (const ch of DC.choices) {
    if (ch.id === 'structure' && 'mine sea'.includes(S.plot.kind)) continue;
    assert.equal(DC.blocked(S, ch.id, DC.option(S.design, ch.id)), '', `${S.plot.id} ${S.client} ${ch.id}`);
  }
});
test('the automatic layout fits, and is good', () => {
  const t0 = Date.now(), bad = [], scores = []; let n = 0, slow = 0;
  for (const S of cases.filter((_, k) => k % 4 === 0)) {
    const t = Date.now(), lay = DC.autoLayout(S), c = lay && DC.checkLayout(S, null, lay); n++; slow = Math.max(slow, Date.now() - t);
    if (!c || !c.ready) { bad.push(`${S.plot.id} ${S.plot.kind} ${S.plot.tiles} ${S.client}: does not fit`); continue; }
    scores.push(c.score); if (c.score < 75) bad.push(`${S.plot.id} ${S.plot.kind} ${S.plot.tiles} ${S.client}: ${c.score} ${c.items.filter(x => !x.ok).map(x => x.title).join(' / ')}`);
  }
  scores.sort((a, b) => a - b);
  console.log(`# ${n} layouts in ${Date.now() - t0} ms, slowest ${slow} ms, lowest ${scores[0]}, middle ${scores[scores.length >> 1]}`);
  assert.ok(bad.length < n * .06, bad.join('\n'));
});
test('a failed check names the buildings to move, and says why', () => {
  const tags = new Set(), rng = DC.rng('messy');
  for (const S of cases.filter((_, k) => k % 3 === 1)) {
    const units = DC.units(S), [W, H] = S.plot.tiles;
    for (let n = 0; n < 4; n++) {
      const lay = {};      // a careless player drops the buildings anywhere they fit
      for (const u of units) for (let t = 0; t < 60 && !lay[u.id]; t++) { const p = { x: rng.int(0, W - 1), y: rng.int(0, H - 1), r: rng.chance(.5) ? 1 : 0 }; if (DC.canPlace(S, units, lay, u, p)) lay[u.id] = p; }
      const c = DC.checkLayout(S, units, lay); if (!c.ready) continue;
      for (const i of c.items) {
        for (const t of [i.title, i.text, ...Object.values(i.why)]) assert.doesNotMatch(t, /undefined|NaN|\$-/, t);
        if (i.ok) { assert.equal(i.units.length, 0, i.title); continue; }
        tags.add(i.tag); assert.ok(i.tag && i.units.length, `${i.title}: marks no building`);
        for (const id of i.units) { assert.ok(lay[id], `${i.title}: ${id} is not on the plot`); assert.match(i.why[id], /^[A-Z0-9].*\.$/, `${i.title}: ${id}`); }
        if (i.tag === 'too far') for (const id of i.units) { assert.ok(['station', 'gens', 'cooling'].includes(id), id); assert.ok(parseInt(i.why[id]) >= 2 * DC.TILE, `${id} is close, but marked: ${i.why[id]}`); }
      }
    }
  }
  for (const t of ['too far', 'too close', 'no way in', 'at the fence', 'too loud', 'low ground']) assert.ok(tags.has(t), `never saw "${t}", only: ${[...tags].join(', ')}`);
});
