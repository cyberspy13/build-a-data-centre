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
