// The 30-second reel for LinkedIn, made from real screens of the game.
//   node tools/reel/make.mjs              both steps: about two minutes
//   node tools/reel/make.mjs shots        1. play one game and take pictures of its screens in Chrome (about 30 s)
//   node tools/reel/make.mjs video        2. draw the reel from those pictures and record it (about 70 s)
//   --out file.mp4                        where the video goes; the default is Reel/build-a-data-centre-reel.mp4, with Reel/thumbnail.png
// Needs Node 22 or newer and Google Chrome. The pictures wait between the steps in a temporary folder. The captions are in scenes.js.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { openChrome } from './chrome.mjs';
const require = createRequire(import.meta.url), HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const WORK = path.join(os.tmpdir(), 'build-a-data-centre-reel'), SHOTS = path.join(WORK, 'shots');
const args = process.argv.slice(2), o = args.indexOf('--out'), OUT = path.resolve(o >= 0 ? args[o + 1] : path.join(ROOT, 'Reel', 'build-a-data-centre-reel.mp4'));
const step = args.find((a, i) => !a.startsWith('--') && !(o >= 0 && i === o + 1));   // the word after --out is the file, not a step
const GAME = pathToFileURL(path.join(ROOT, 'index.html')).href;

async function shots() {
  const m = require('./moments.js')(); console.log(`The game: Popcorn TV, ${m.plot}, Rift Valley, Kenya (seed ${m.seed}), ${m.score} points, grade ${m.grade}, with "${m.event}".`);
  mkdirSync(SHOTS, { recursive: true });
  const t = await openChrome(), shot = name => t.shot(path.join(SHOTS, name + '.png'));
  const load = async (name, screen) => { await t.run(`(() => { DC.app.S = JSON.parse(${JSON.stringify(JSON.stringify(m.states[name]))}); DC.app.${screen ? `go('${screen}')` : 'resume()'}; return 1; })()`); await t.wait(900); };
  try {
    await t.size(480, 640, 2, true); await t.go(GAME); await t.wait(1500); await shot('01_start');
    await t.run(`(() => { DC.app.go('clients'); return 1; })()`); await t.wait(700); await shot('02_clients');
    await t.run(`(() => { DC.app.S = DC.newGame('stream', ${JSON.stringify(m.seed)}); DC.app.go('world'); return 1; })()`); await t.wait(1200); await shot('03_world');
    await t.run(`(() => { DC.act.country(DC.app.S, 'ke'); DC.app.go('land'); return 1; })()`); await t.wait(1200); await shot('04_land');
    await load('prep'); await shot('05_prep');
    await load('prep', 'design'); await shot('06_design');
    await load('build'); await shot('07_build');
    await load('event'); await shot('08_event');
    await load('quiz'); await shot('09_quiz');
    await load('test'); await shot('10_test');
    await t.click('Pull the plug'); const pulled = Date.now();
    for (let i = 0; i < 8; i++) { await t.wait(450); await shot('11_plug_' + i); }
    await t.wait(Math.max(0, 6000 - (Date.now() - pulled))); await shot('11_plug_8');
    await t.click('Show the end'); await t.wait(1500); await shot('11_plug_9');
    await load('report'); await shot('12_report');
    if (t.errors.length) throw new Error('The game showed errors: ' + t.errors.slice(0, 3).join(' | '));
  } finally { await t.close(); }
  console.log(`${readdirSync(SHOTS).length} pictures in ${SHOTS}`);
}

async function video() {
  const need = ['01_start', '02_clients', '03_world', '04_land', '05_prep', '06_design', '07_build', '08_event', '09_quiz', '10_test', ...[...Array(10).keys()].map(i => '11_plug_' + i), '12_report'];
  const data = (file, type) => `data:${type};base64,` + readFileSync(file).toString('base64');
  let pics; try { pics = Object.fromEntries(need.map(n => [n, data(path.join(SHOTS, n + '.png'), 'image/png')])); } catch { throw new Error('The pictures are missing: run "node tools/reel/make.mjs shots" first.'); }
  // pictures and fonts go inside the page, so that the canvas may be recorded
  const font = f => data(path.join(ROOT, 'fonts', f), 'font/woff2');
  const page = path.join(WORK, 'reel.html');
  writeFileSync(page, `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Cond; font-weight: 700; src: url(${font('barlow-condensed-latin-700-normal.woff2')}); }
@font-face { font-family: Body; font-weight: 600; src: url(${font('barlow-latin-600-normal.woff2')}); }
@font-face { font-family: Body; font-weight: 400; src: url(${font('barlow-latin-400-normal.woff2')}); }
html, body { margin: 0; background: #000; } canvas { display: block; width: 540px; height: 960px; }
</style></head><body><canvas id="c" width="1080" height="1920"></canvas><script>
const PICS = ${JSON.stringify(pics)};
${readFileSync(path.join(HERE, 'scenes.js'), 'utf8')}
</script></body></html>`);
  const t = await openChrome();
  try {
    await t.size(540, 960); await t.go(pathToFileURL(page).href); await t.wait(1500);
    mkdirSync(path.dirname(OUT), { recursive: true });
    const still = await t.run(`window.still(0).then(() => document.getElementById('c').toDataURL('image/png'))`);
    writeFileSync(path.join(path.dirname(OUT), 'thumbnail.png'), Buffer.from(still.split(',')[1], 'base64'));
    console.log('Recording at half speed...');
    const info = await t.run(`window.record('video/mp4;codecs=avc1.640028', 2)`), parts = [];
    for (let at = 0; at < info.size; at += 4e6) parts.push(Buffer.from(await t.run(`window.reel.slice(${at}, ${at + 4e6}).arrayBuffer().then(b => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); })`), 'base64'));
    const r = require('./remux.js').remux(Buffer.concat(parts), 30);
    if (r.frames < info.frames - 3) throw new Error(`The encoder dropped frames: ${r.frames} of ${info.frames}. Close other programs and try again.`);
    writeFileSync(OUT, r.mp4);
    console.log(`${OUT}: ${r.seconds.toFixed(1)} s, ${r.frames} frames, ${(r.mp4.length / 1e6).toFixed(1)} MB, with thumbnail.png next to it`);
    if (t.errors.length) throw new Error('The reel page showed errors: ' + t.errors.slice(0, 3).join(' | '));
  } finally { await t.close(); }
}

try { if (step !== 'video') await shots(); if (step !== 'shots') await video(); }
catch (e) { console.error(e.message); process.exitCode = 1; }
