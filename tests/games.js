// Plays a spread of whole games with one kind of player and returns the results.
const { play } = require('./bot.js'), DC = globalThis.DC;
module.exports = function (skill, every) {
  const out = []; let i = 0;
  for (const c of DC.clients) for (const r of Object.values(DC.regionById)) for (let p = 0; p < DC.makePlots(r, 'g').length; p++) if (i++ % every === 0) out.push({ ...play(c.id, r.id, p, 'g', skill), name: `${c.id} ${r.id} ${p}` });
  return out;
};
