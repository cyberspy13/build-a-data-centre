const test = require('node:test'), assert = require('node:assert/strict');
const games = require('./games.js')('basic', 13), DC = globalThis.DC, mid = a => a.sort((x, y) => x - y)[a.length >> 1];
test('a normal design gives a normal grade', () => {
  const m = mid(games.map(g => g.r.total)); assert.ok(m > 62 && m < 82, 'middle score ' + m);
  assert.ok(games.filter(g => g.r.grade === 'S').length / games.length < .12, 'too many top grades without effort');
});
test('most places are affordable for most clients', () => assert.ok(games.filter(g => g.S.broke).length / games.length < .2));
test('a saved game continues exactly like the original', () => {
  const { play } = require('./bot.js'), a = play('cloud', 'ie-mi', 1, 'same', 'basic'), b = play('cloud', 'ie-mi', 1, 'same', 'basic');
  assert.deepEqual(JSON.parse(JSON.stringify(a.S)), JSON.parse(JSON.stringify(b.S)));
  assert.ok(JSON.stringify(a.S).length < 60000, 'save file is ' + JSON.stringify(a.S).length);
});
test('the advice at the end really helps', () => { for (const g of games.slice(0, 25)) if (!g.S.broke) for (const x of DC.whatIf(g.S)) assert.ok(x.gain > 0, g.name); });
