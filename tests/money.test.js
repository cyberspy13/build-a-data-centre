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

// A calm game: the plain design, the cheapest routes, no events, every quiz right. The money at the end must be what the forecast said,
// once when the design is signed and once when every job has started. Quiz answers pay a small reward that no forecast can know.
function calm(client, regionId, kind, seed, gas) {
  const S = DC.newGame(client, seed), must = e => { if (e) throw new Error(e); }, r = DC.regionById[regionId]; DC.act.country(S, r.country);
  const plot = DC.makePlots(r, S.seed).find(p => p.kind === kind); DC.act.buy(S, regionId, plot);
  S.layout = DC.autoLayout(S, 1, 72) || DC.autoLayout(S, 4); assert.ok(S.layout && DC.checkLayout(S).ready, regionId + ': no layout');
  for (const c of DC.undecided(S)) must(DC.act.choose(S, c.id, S.design[c.id])); must(DC.act.sign(S));
  const signed = DC.forecast(S), rule = DC.countryById[S.country].rule; must(DC.act.orders(S)); must(DC.act.permit(S, false));
  for (const u of ['road', 'powerA', 'fibreA', 'water']) { const a = DC.autoRoute(S, u); must(DC.act.route(S, u, a.how, a.path)); }
  must(rule && rule.id === 'onsite' ? DC.act.plant(S) : DC.act.grid(S)); if (gas) must(DC.act.bridge(S)); must(DC.act.ground(S, 0));
  const started = DC.forecast(S), right = S.quiz.right;
  for (let g = 0; g < 500 && (S.phase === 'prep' || S.phase === 'build'); g++) {
    S.nextEvent = 1e9;
    if (S.ask) { assert.equal(S.ask.type, 'quiz'); DC.act.quiz(S, DC.quizById[S.ask.id].a); DC.act.close(S); continue; }
    if (S.phase === 'prep' && DC.checklist(S).ready) { must(DC.act.breakGround(S)); continue; }
    DC.tick(S);
  }
  assert.equal(S.phase, 'test', regionId + ' did not finish');
  return { signed, started, end: S.money - (S.quiz.right - right) * .1, ground: plot.ground };
}
test('with nothing going wrong, the money at the end is what the forecast said', () => {
  for (const [client, region, kind, seed, part, gas] of [['cloud', 'ae-du', 'farm', 'mxwil9et', 'cables'], ['ai', 'us-va', 'park', 'case', 'late'], ['ai', 'us-ne', 'farm', 'case', 'loan'], ['ai', 'us-va', 'park', 'case', 'gas', true], ['stream', 'ie-du', 'park', 'case', 'plant']]) {
    const x = calm(client, region, kind, seed, gas), name = `${client} ${region} ${kind} (${part})`;
    assert.equal(x.ground, 'good', name + ': a calm game needs good ground, or the blind dig is a surprise');
    assert.ok([...x.signed.parts, ...x.started.parts].some(p => p[0] === part), `${name} should show ${part}`);
    for (const f of gas ? [x.started] : [x.signed, x.started]) assert.ok(      // the gas engines are a choice made after signing
      Math.abs(x.end - f.left) < .5, `${name}: ended with ${x.end.toFixed(2)}, the forecast said ${f.left.toFixed(2)}`);
  }
});
