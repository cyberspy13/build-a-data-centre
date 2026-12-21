// "At the end" in the top bar is the money now minus every part still to pay. Tapping it shows the parts, so they must add up, every week.
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
require('./load.js'); const DC = globalThis.DC, { play } = require('./bot.js');
test('the sums behind "At the end" add up in every phase', () => {
  const owed = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui', 'app.js'), 'utf8').match(/const OWED = \{(.*?)\};/)[1], kinds = new Set(), phases = new Set(); let weeks = 0;
  for (const [client, region, plot] of [['cloud', 'ae-du', 1], ['bank', 'ua-od', 3], ['stream', 'ie-mi', 0]]) play(client, region, plot, 'sums', 'basic', S => {
    const f = DC.forecast(S); if (!f) return; weeks++; phases.add(S.phase);
    let sum = 0; for (const [id, v] of f.parts) { kinds.add(id); assert.ok(v > 0, `${id} costs ${v}`); sum += v; }
    assert.ok(Math.abs(S.money - sum - f.left) < 1e-6, `${client} week ${S.week} ${S.phase}: ${S.money} - ${sum} is not ${f.left}`);
    assert.equal(new Set(f.parts.map(p => p[0])).size, f.parts.length, 'each part once');
    assert.ok(f.parts.findIndex(p => p[0] === 'building') <= 0, 'the building comes first');
  });
  assert.ok(weeks > 100, 'checked ' + weeks + ' weeks');
  assert.ok(phases.has('prep') && phases.has('build'), [...phases].join());
  for (const k of ['building', 'road', 'power', 'water', 'fibre', 'permit', 'team', 'plant']) assert.ok(kinds.has(k), 'never saw ' + k);
  for (const k of kinds) assert.ok(new RegExp(`\\b${k}: \\['`).test(owed), k + ' has no name in OWED of js/ui/app.js');
});
