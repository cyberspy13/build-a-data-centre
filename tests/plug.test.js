// The big test: pull the plug, and see what the builders left behind.
const test = require('node:test'), assert = require('node:assert/strict');
const DC = require('./load.js'), { play } = require('./bot.js');

// the problems that n different projects of the same design leave behind
const roll = (design, quality, n) => { const found = []; for (let k = 0; k < n; k++) found.push(DC.testFaults({ design, quality, prep: {}, rng: DC.hash('plug' + k) }).map(f => f.id)); return found; };
const clean = list => list.filter(f => !f.length).length / list.length;

test('a careful team finds a mix of problems, not only a generator', () => {
  const design = { gens: 'diesel', cooling: 'liquid' }, careful = roll(design, .95, 800), sloppy = roll(design, .5, 800), all = careful.flat();
  const share = id => all.filter(x => x === id).length / all.length, pct = x => `${Math.round(x * 100)}%`;
  for (const id of ['gen', 'ups', 'switch', 'ats', 'restart', 'smoke', 'drip']) assert.ok(share(id) > .05, `${id} is only ${pct(share(id))} of the problems`);
  assert.ok(share('gen') < .35, `the generator is ${pct(share('gen'))} of all problems`);
  assert.ok(clean(careful) > .35 && clean(careful) < .7, `a careful team passes the first test ${pct(clean(careful))} of the time`);
  assert.ok(clean(careful) > clean(sloppy) + .25, `careful ${pct(clean(careful))}, sloppy ${pct(clean(sloppy))}`);
  const quiet = roll({ gens: 'none', cooling: 'dx' }, .5, 300).flat();     // no engines and no chillers: nothing can fail to start
  for (const id of ['gen', 'ats', 'restart', 'drip']) assert.ok(!quiet.includes(id), id);
});

test('every problem shows up in the live log when it happens', () => {
  const { S } = play('ai', 'us-va', 0, 'g', 'normal');      // a finished project: the test only needs its design
  Object.assign(S.design, { gens: 'diesel', cooling: 'liquid', power: 'n1', buffer: 'b0' });
  const ids = ['gen', 'ups', 'switch', 'ats', 'restart', 'smoke', 'settle', 'drip'], fault = id => ({ id, title: id, text: id, cost: .01, weeks: 1, minutes: 1 });
  const all = DC.runTest(S, { faults: ids.map(fault), runs: 0 }), calm = DC.runTest(S, { faults: [], runs: 0 });
  for (const id of ids) { const s = all.steps.find(x => x.fault === id); assert.ok(s && s.bad && s.s >= 0 && s.s <= 600, `${id} has no red line in the log`); }
  assert.ok(!calm.steps.some(x => x.fault), 'a clean test shows no fault');
  const times = all.steps.map(x => x.s); assert.deepEqual(times, times.slice().sort((a, b) => a - b), 'the log runs in time order');
  assert.equal(all.coolBack - calm.coolBack, 90, 'chillers without their start command wait for a technician');
});
