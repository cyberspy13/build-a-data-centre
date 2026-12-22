// The moments of one real game for the reel: Popcorn TV in Rift Valley, Kenya, played by the test robot with the plan that reaches 100 points.
const { play } = require('../../tests/bot.js'), DC = require('../../tests/load.js');
const PLAN = { structure: 'steel', air: 'hot', temp: 't27', power: 'n1', battery: 'vrla', gens: 'none', fuel: 'f12', cooling: 'fresh', spare: 'c1', buffer: 'b0',
  fire: 'wet', security: 's1', quake: 'no', flood: 'no', storm: 'no', energy: 'solar', heat: 'yes', staff: 'lean', builder: 'solid', orders: 'factory' };
const FUNNY = ['The cable is gone', 'A bird moved into the crane', 'Hollywood calls', 'The ground is glowing', 'A strange email'];
const built = S => 1 - S.build.stages.reduce((a, s) => a + s.left, 0) / S.build.stages.reduce((a, s) => a + s.total, 0);
const copy = S => JSON.parse(JSON.stringify(S));

// the first seed whose game scores 100 at the first test, with a funny event and a question of the inspector on the way
module.exports = function moments() {
  for (let k = 0; k < 400; k++) {
    const seed = 'reel' + k, snap = {}, plots = DC.makePlots(DC.regionById['ke-rv'], DC.newGame('stream', seed).seed), i = plots.findIndex(p => p.kind === 'ready');
    if (i < 0) continue;
    const g = play('stream', 'ke-rv', i, seed, 'expert', S => {
      if (S.phase === 'prep' && !snap.prep && S.prep.road && S.prep.road.st === 'run' && S.prep.road.left / S.prep.road.total < .55) snap.prep = copy(S);
      if (S.phase === 'build' && !snap.build && built(S) > .55) snap.build = copy(S);
      if (S.ask && S.ask.type === 'quiz' && S.phase === 'build' && !snap.quiz) snap.quiz = copy(S);
      if (S.ask && S.ask.type === 'event' && !snap.event && FUNNY.includes(DC.eventById[S.ask.id].title)) snap.event = copy(S);
      if (S.phase === 'test' && !snap.test) snap.test = copy(S);
    }, { design: PLAN, perfect: true });
    if (g.unfit || g.r.total !== 100 || g.S.test.runs !== 1 || ['prep', 'build', 'quiz', 'event', 'test'].some(m => !snap[m])) continue;
    snap.report = copy(g.S); snap.report.sent = 0;
    return { seed, plot: g.S.plot.name, score: g.r.total, grade: g.r.grade, event: DC.eventById[snap.event.ask.id].title, states: snap };
  }
  throw new Error('No game with everything for the reel in 400 seeds. Did the rules change?');
};
