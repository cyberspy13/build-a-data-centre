// Every number on the screen "Where the numbers come from" needs an honest label, and every link must be a real address.
const test = require('node:test'), assert = require('node:assert'), DC = require('./load.js');
const items = DC.sources.flatMap(g => g.items);
test('every source has a label and a text', () => { for (const [what, type, text] of items) { assert.ok(DC.sourceTypes[type], what); assert.ok(text.length > 20, what); } });
test('published numbers have a link', () => { for (const [what, type, , ...links] of items) if (type === 'real') assert.ok(links.length, what); });
test('links are complete', () => { for (const [what, , , ...links] of items) for (const [name, url] of links) { assert.ok(name, what); assert.equal(new URL(url).protocol, 'https:', what); } });
test('a bankrupt project closes every open question', () => {
  const S = DC.newGame('cloud', 'broke'), r = DC.regionById['us-tx']; DC.act.country(S, 'us'); DC.act.buy(S, r.id, DC.makePlots(r, 'broke')[0]); DC.act.survey(S); S.money = -DC.MAX_LOAN - 1; DC.tick(S);
  assert.equal(S.phase, 'report'); assert.equal(S.broke, true); assert.equal(S.ask, null); assert.equal(DC.results(S).grade, 'F');
});
