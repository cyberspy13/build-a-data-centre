// The player makes every design decision. Until all of them are made, nothing can be placed, signed or built.
const test = require('node:test'), assert = require('node:assert'), DC = require('./load.js');
const fresh = (region = 'us-va', i = 0) => { const r = DC.regionById[region], S = DC.newGame('cloud', 'd'); DC.act.country(S, r.country); DC.act.buy(S, region, DC.makePlots(r, 'd')[i]); return S; };
const designRow = S => DC.checklist(S).list.find(x => x.id === 'design');
test('a new design starts with every decision open', () => { const S = fresh(); assert.equal(DC.undecided(S).length, DC.choices.length); assert.equal(designRow(S).done, false); });
test('underground and sea plots have no type of building to choose', () => {
  let n = 0; for (const r of DC.countries.flatMap(c => c.regions)) DC.makePlots(r, 'd').forEach((p, i) => { if (p.kind !== 'mine' && p.kind !== 'sea') return; const S = fresh(r.id, i); n++; assert.ok(!DC.undecided(S).some(c => c.id === 'structure'), r.id); assert.equal(DC.undecided(S).length, DC.decisions(S)); });
  assert.ok(n >= 16);
});
test('nothing can be signed or built while one decision is open', () => {
  const S = fresh(); S.layout = DC.autoLayout(S); const open = DC.undecided(S), last = open[open.length - 1];
  for (const c of open.slice(0, -1)) assert.equal(DC.act.choose(S, c.id, S.design[c.id]), '');
  assert.match(DC.act.sign(S), /Still open: .+ \(1\)\.$/); assert.equal(S.signed, false); assert.equal(designRow(S).done, false);
  assert.match(DC.act.orders(S), /Sign the design/); assert.match(DC.act.permit(S), /signed design/); assert.notEqual(DC.act.breakGround(S), ''); assert.equal(S.phase, 'prep');
  DC.act.choose(S, last.id, S.design[last.id]); assert.equal(DC.undecided(S).length, 0); assert.equal(DC.act.sign(S), ''); assert.equal(designRow(S).done, true);
});
test('choosing another option counts as a decision', () => { const S = fresh(), o = DC.choiceById.cooling.options.find(x => x.id !== S.design.cooling && !DC.blocked(S, 'cooling', x)); assert.equal(DC.act.choose(S, 'cooling', o.id), ''); assert.ok(DC.decided(S, 'cooling')); assert.equal(S.design.cooling, o.id); assert.equal(DC.undecided(S).length, DC.choices.length - 1); });
test('games saved before this rule keep their decisions', () => { const S = fresh(); delete S.picked; assert.equal(DC.undecided(S).length, 0); });
