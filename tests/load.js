// Loads the game logic into Node, in the same order as index.html.
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), html = path.join(root, 'index.html');
const listed = fs.existsSync(html) ? [...fs.readFileSync(html, 'utf8').matchAll(/<script src="(js\/(?:data|engine)\/[^"]+)"/g)].map(m => m[1]) : [];
const files = listed.length ? listed : ['js/data/maps.js', 'js/data/countries.js', 'js/data/clients.js', 'js/data/options.js', 'js/engine/rng.js', 'js/engine/geo.js', 'js/engine/climate.js', 'js/engine/design.js', 'js/engine/plots.js', 'js/engine/terrain.js', 'js/data/events.js', 'js/data/quiz.js', 'js/engine/layout.js', 'js/engine/game.js', 'js/engine/test.js', 'js/engine/score.js'].filter(f => fs.existsSync(path.join(root, f)));
for (const f of files) require(path.join(root, f));
module.exports = globalThis.DC;
