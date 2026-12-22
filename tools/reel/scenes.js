// The reel: 1080 x 1920, about 27 seconds. draw(t) paints the moment t (in seconds).
const W = 1080, H = 1920, YEL = '#ffd23f', INK = '#1b1b1b', NIGHT = '#141414';
const img = {}; const ready = Promise.all(Object.entries(PICS).map(([k, src]) => new Promise(ok => { const i = new Image(); i.onload = () => { img[k] = i; ok(); }; i.src = src; }))).then(() => document.fonts.ready).then(() => Promise.all(['700 80px Cond', '600 40px Body', '400 40px Body'].map(f => document.fonts.load(f))));
const plug = [0, 1, 2, 3, 4, 5, 6, 7].map(i => '11_plug_' + i);
// each scene: how long, the caption (two lines at most), the picture(s), the colours
const S = [
  { d: 2.6, top: 'I built a game', big: 'about building data centres', pic: ['01_start'] },
  { d: 1.8, top: 'A client gives you', big: 'about $150 million', pic: ['02_clients'] },
  { d: 1.7, top: 'Pick one of', big: '17 countries', pic: ['03_world'] },
  { d: 1.7, top: 'Buy the land', big: 'every region has its price', pic: ['04_land'] },
  { d: 1.9, top: 'Bring in the road,', big: 'power, water and fibre', pic: ['05_prep'] },
  { d: 1.9, top: 'Make', big: '20 design decisions', pic: ['06_design'] },
  { d: 1.6, top: 'Build it', big: 'week by week', pic: ['07_build'] },
  { d: 2.1, top: 'Deal with surprises', big: '(yes, lava)', pic: ['08_event'] },
  { d: 1.8, top: 'Answer', big: 'the inspector', pic: ['09_quiz'] },
  { d: 1.5, top: 'And at the end...', big: 'pull the plug', pic: ['10_test'] },
  { d: 2.8, top: 'Does it keep running', big: 'when the lights go out?', pic: [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => '11_plug_' + i), dark: true },
  { d: 2.4, top: 'Ten minutes without the grid.', big: 'The servers did not notice.', pic: ['11_plug_9'] },
  { d: 2.6, top: 'Score', big: '100 of 100', pic: ['12_report'], count: true },
  { d: 3.6, end: true },
];
let at = 0; for (const s of S) { s.at = at; at += s.d; } const TOTAL = at;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = x => 1 - Math.pow(1 - clamp(x), 3), mix = (a, b, k) => a + (b - a) * k;
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), blend = (a, b, k) => 'rgb(' + hex(a).map((v, i) => Math.round(mix(v, hex(b)[i], k))).join(',') + ')';
const c = document.getElementById('c'), g = c.getContext('2d');

function round(x, y, w, h, r, q = g) { q.beginPath(); q.moveTo(x + r, y); q.arcTo(x + w, y, x + w, y + h, r); q.arcTo(x + w, y + h, x, y + h, r); q.arcTo(x, y + h, x, y, r); q.arcTo(x, y, x + w, y, r); q.closePath(); }
// the soft shadow under a card, painted once
const shade = document.createElement('canvas'); shade.width = 1060; shade.height = 1400; { const q = shade.getContext('2d'); q.shadowColor = 'rgba(0,0,0,.28)'; q.shadowBlur = 40; q.shadowOffsetY = 18; round(80, 80, 900, 1200, 34, q); q.fillStyle = '#fff'; q.fill(); }
// the phone-sized screen in a card, sliding in from the right and out to the left, with a slow zoom
function card(s, t, dx) {
  const k = clamp(t / s.d), name = s.pic.length > 1 ? s.pic[Math.min(s.pic.length - 1, Math.floor(k * s.pic.length * 1.15))] : s.pic[0], p = img[name];
  const w = 900, h = 1200, x = (W - w) / 2 + dx, y = 560, z = 1 + .045 * k;
  g.drawImage(shade, x - 80, y - 80);
  g.save(); round(x, y, w, h, 34); g.clip(); const iw = w * z, ih = iw * p.height / p.width; g.drawImage(p, x - (iw - w) / 2, y - (ih - h) * .25 - (iw - w) * .2, iw, ih); g.restore();
  g.save(); round(x, y, w, h, 34); g.lineWidth = 7; g.strokeStyle = INK; g.stroke(); g.restore();
}
function caption(s, t, color) {
  const k = s === S[0] ? 1 : ease(t / .45), lift = (1 - k) * 40; g.globalAlpha = k; g.fillStyle = color; g.textAlign = 'center';
  g.font = '600 50px Body'; g.fillText(s.top, W / 2, 250 + lift);
  let size = 118; g.font = `700 ${size}px Cond`; while (g.measureText(s.big).width > W - 110) { size -= 4; g.font = `700 ${size}px Cond`; }
  let text = s.big; if (s.count) { const n = Math.round(100 * ease((t - .2) / .9)); text = n + ' of 100'; }
  g.fillText(text, W / 2, 250 + 30 + size + lift); g.globalAlpha = 1;
}
function footer(color) { g.fillStyle = color; g.textAlign = 'center'; g.font = '600 34px Body'; g.fillText('Build a data centre  ·  free, in your browser', W / 2, 1855); }
function bar(t, color) { g.fillStyle = color; g.globalAlpha = .25; g.fillRect(60, 70, W - 120, 8); g.globalAlpha = 1; g.fillRect(60, 70, (W - 120) * clamp(t / TOTAL), 8); }
function ending(t) {
  const k = ease(t / .6); g.fillStyle = YEL; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.textAlign = 'center';
  g.globalAlpha = k; g.font = '700 150px Cond'; g.fillText('Build a', W / 2, 640 + (1 - k) * 50); g.fillText('data centre', W / 2, 790 + (1 - k) * 50);
  const k2 = ease((t - .5) / .6); g.globalAlpha = k2; g.font = '600 52px Body';
  ['Free. In your browser.', 'Nothing to install.', '17 countries. One leaderboard.'].forEach((l, i) => g.fillText(l, W / 2, 960 + i * 78));
  const k3 = ease((t - 1.2) / .6); g.globalAlpha = k3; round(W / 2 - 330, 1250, 660, 130, 65); g.fillStyle = INK; g.fill();
  g.fillStyle = YEL; g.font = '700 64px Cond'; g.fillText('Can you beat my score?', W / 2, 1338); g.fillStyle = INK; g.font = '600 46px Body'; g.fillText('Link in the comments', W / 2, 1500);
  g.globalAlpha = 1;
}
function draw(t) {
  t = clamp(t, 0, TOTAL - .001); const i = S.findIndex(s => t < s.at + s.d), s = S[i], local = t - s.at, prev = S[i - 1];
  if (s.end) { if (prev) { draw(s.at - .001); } ending(local); return; }
  const dark = s.dark ? 1 : 0, wasDark = prev && prev.dark ? 1 : 0, kb = ease(local / .5), shade = mix(wasDark, dark, kb);
  const bg = blend(YEL, NIGHT, shade), ink = shade > .5 ? '#ffffff' : INK; g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const slide = i === 0 ? 1 : ease(local / .42);
  if (prev && !prev.end && slide < 1) card(prev, prev.d, -W * slide);
  card(s, local, W * (1 - slide));
  caption(s, local, ink); footer(ink); bar(t, ink);
}
// the recorder: plays the reel in real time and keeps the video in window.reel
// the recorder: one frame every 1/30 s, each painted completely before it is handed over; the video is kept in window.reel
window.record = async function (mime, pace = 1) {             // pace 2: half speed, so that the encoder never drops a frame
  await ready; const stream = c.captureStream(0), track = stream.getVideoTracks()[0], rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 9e6 }), parts = [];
  rec.ondataavailable = e => e.data.size && parts.push(e.data); const done = new Promise(ok => rec.onstop = ok);
  const n = Math.ceil((TOTAL + .2) * 30), sleep = ms => new Promise(ok => setTimeout(ok, ms)); let late = 0, slow = 0;
  draw(0); g.getImageData(0, 0, 1, 1); rec.start(1000); const t0 = performance.now();
  for (let i = 0; i <= n; i++) {
    const a = performance.now(); draw(i / 30); g.getImageData(0, 0, 1, 1); slow = Math.max(slow, performance.now() - a);
    const due = t0 + i * 1000 / 30 * pace, now = performance.now(); if (now < due) await sleep(due - now); else late = Math.max(late, now - due);
    track.requestFrame();
  }
  rec.stop(); await done; window.reel = new Blob(parts, { type: mime }); return { size: window.reel.size, frames: n + 1, slowest: Math.round(slow), late: Math.round(late) };
};
window.still = async t => { await ready; draw(t); return 1; };
window.TOTAL = TOTAL;
