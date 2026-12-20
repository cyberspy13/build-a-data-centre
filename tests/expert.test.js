const test = require('node:test'), assert = require('node:assert/strict');
const games = require('./games.js')('expert', 41), mid = a => a.sort((x, y) => x - y)[a.length >> 1];
test('good engineers get good grades', () => {
  const ok = games.filter(g => !g.S.broke), m = mid(ok.map(g => g.r.total)); assert.ok(m >= 86, 'middle score ' + m);
  for (const c of globalThis.DC.clients) assert.ok(ok.some(g => g.S.client === c.id && g.r.total >= 86), 'nobody does well for ' + c.id);
});
