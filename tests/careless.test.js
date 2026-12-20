const test = require('node:test'), assert = require('node:assert/strict');
const games = require('./games.js')('careless', 13), DC = globalThis.DC, mid = a => a.sort((x, y) => x - y)[a.length >> 1];
test('careless players can always finish, but rarely do well', () => {
  assert.ok(games.length > 100);
  for (const g of games) { assert.ok(!g.unfit, g.name + ' does not fit'); assert.ok(g.r.total >= 0 && g.r.total <= 100, g.name); }
  const m = mid(games.map(g => g.r.total)); assert.ok(m > 30 && m < 58, 'middle score ' + m);
});
test('the money always adds up', () => {
  for (const { S, name } of games) { const spent = Object.values(S.spent).reduce((a, b) => a + b, 0); assert.ok(Math.abs(S.budget - spent - S.money) < .01, `${name}: ${S.budget} - ${spent} != ${S.money}`); }
});
