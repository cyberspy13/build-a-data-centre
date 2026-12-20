// The living site: ground, routes, buildings, machines and traffic on one canvas.
(function (DC) {
const N = DC.SITE, idx = (x, y) => y * N + x, INK = DC.INK, C = DC.C, SP = DC.sprites, MID = '#8d9396', YEL = '#ffd23b';
const TONE = { '.': '#f5f6f6', F: '#eceeee', f: '#e2e5e6', w: '#c5cdd0', m: '#d9dede', r: '#e5e8e8', b: '#fbfbfa', R: '#f5f6f6', S: '#f0f2f2', h: '#f0f2f2', i: '#eceeee', p: '#ffffff', M: '#d3d7d8' };
const DARKER = { green: 0, forest: 0, savanna: 0, desert: 0, tropic: 0, lava: 1 };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

DC.Scene = class {
  constructor(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d'); this.hw = 20; this.cam = [N / 2, N / 2]; this.stamps = new Map(); this.t = 0; this.mode = 'view'; this.dirty = true; this.cars = []; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.resize();
  }
  resize() { const r = this.cv.getBoundingClientRect(); if (!r.width || !r.height) return; this.dpr = Math.min(2, window.devicePixelRatio || 1); this.w = r.width; this.h = r.height; const W = Math.round(r.width * this.dpr), H = Math.round(r.height * this.dpr); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.reset(); } }
  reset() { this.stamps.clear(); this.ground = null; this.dirty = true; }
  // ---------------------------------------------------------------- camera
  // whole = true: the whole map, 'plot': only our land, otherwise the plot and its surroundings
  fit(whole) { const span = whole === true ? N * 1.04 : Math.min(N, Math.max(this.site.plot.w, this.site.plot.h) + (whole === 'plot' ? 4 : 13)); this.hw = clamp(Math.min(this.w / (span * 2), this.h / (span * 1.12)), 4.5, 54); const p = this.site.plot; this.cam = whole === true ? [N / 2, N / 2] : [p.x + p.w / 2, p.y + p.h / 2]; this.reset(); }
  // zoom so that all these tiles are visible
  fitTiles(list) { const u = list.map(p => p[0] - p[1]), v = list.map(p => p[0] + p[1]), a = Math.min(...u), b = Math.max(...u), c = Math.min(...v), d = Math.max(...v); this.hw = clamp(Math.min(this.w / (b - a + 11), this.h * 2 / (d - c + 10)), 4.5, 40); this.cam = [((a + b) / 2 + (c + d) / 2) / 2, ((c + d) / 2 - (a + b) / 2) / 2]; this.reset(); }
  zoom(f, sx = this.w / 2, sy = this.h / 2) { const a = this.world(sx, sy), hw = clamp(this.hw * f, 8, 54); if (hw === this.hw) return; this.hw = hw; const b = this.world(sx, sy); this.cam[0] += a[0] - b[0]; this.cam[1] += a[1] - b[1]; this.keep(); this.reset(); }
  pan(dx, dy) { const u = dx / this.hw, v = dy / (this.hw / 2); this.cam[0] -= (u + v) / 2; this.cam[1] -= (v - u) / 2; this.keep(); this.dirty = true; }
  keep() { this.cam = this.cam.map(v => clamp(v, 1, N - 1)); }
  origin() { return [this.w / 2 - (this.cam[0] - this.cam[1]) * this.hw, this.h / 2 - (this.cam[0] + this.cam[1]) * this.hw / 2]; }
  screen(x, y, z = 0) { const o = this.origin(); return [o[0] + (x - y) * this.hw, o[1] + (x + y) * this.hw / 2 - z * this.hw * 1.2247]; }
  world(sx, sy) { const o = this.origin(), u = (sx - o[0]) / this.hw, v = (sy - o[1]) / (this.hw / 2); return [(u + v) / 2, (v - u) / 2]; }
  tile(sx, sy) { const p = this.world(sx, sy), x = Math.floor(p[0]), y = Math.floor(p[1]); return x >= 0 && y >= 0 && x < N && y < N ? [x, y] : null; }
  // ---------------------------------------------------------------- state
  show(S) { const site = DC.makeSite(S), fresh = this.site !== site; this.S = S; this.site = site; if (fresh) { this.cars = []; this.fit(); } this.refresh(); }
  // call this after something changed on the site
  refresh() {
    const S = this.S, site = this.site, key = JSON.stringify(Object.entries(S.prep).map(([k, p]) => p && p.path ? [k, p.how, p.st, p.path.length, p.path[1]] : 0)) + (S.build ? 1 : 0) + (DC.state(S, 'ground')) + (this.mode !== 'view' ? 1 : 0) + (S.signed ? 1 : 0) + !!this.showFlood;
    if (key !== this.groundKey) { this.groundKey = key; this.ground = null; }
    this.units = S.design ? DC.units(S) : []; this.lay = S.layout ? DC.checkLayout(S, this.units) : null; this.things = null; this.dirty = true; void site;
  }
  progress(u) { const t = this.S.prep[u]; return !t || t.st === 'todo' ? 0 : t.st === 'done' ? 1 : 1 - t.left / t.total; }
  unitProgress(id) {
    const S = this.S, d = s => DC.stageDone(S, s); if (id === 'station') return this.progress('powerA'); if (id === 'plant') return this.progress('plant');
    if (!S.build) return 0; return { gens: d('power'), fuel: d('power'), cooling: d('cooling'), tank: d('cooling'), office: d('shell'), heat: d('fitout'), solar: d('fitout') }[id] || 0;
  }
  hallState(u) {
    const S = this.S, d = s => DC.stageDone(S, s), st = DC.option(S.design, 'structure'), inner = this.site.kind === 'mine' || this.site.kind === 'sea';
    return { g: d('ground'), f: d('frame'), s: d('shell'), k: Math.max(d('cooling'), d('power') * .5), floors: inner ? 1 : st.floors, roof: !inner && st.floors > 1 ? 1 : 0, lit: d('fitout') >= 1 ? 1 : 0 };
  }
  // ---------------------------------------------------------------- ground, drawn once per zoom level
  paintGround() {
    const hw = this.hw * this.dpr, pad = hw * 1.5, high = this.site.kind === 'mine' ? hw * 4.4 : hw * 1.7, W = N * 2 * hw + pad * 2, H = N * hw + pad * 2 + high + hw * 1.6, cv = document.createElement('canvas'); cv.width = Math.ceil(W); cv.height = Math.ceil(H);
    const c = cv.getContext('2d'), b = new DC.Brush(c, hw, N * hw + pad, pad + high), { t, biome, plot, rx, kind } = this.site, get = (x, y) => x < 0 || y < 0 || x >= N || y >= N ? '#' : t[idx(x, y)];
    this.ground = { cv, ox: N * hw + pad, oy: pad + high };
    // the cut sides of the model: soil layers
    const deep = 1.05, strata = [[0, .09, '#7d8386'], [.09, .38, '#c6cacb'], [.38, .72, '#dfe2e3'], [.72, deep, '#b4b9bb']];
    for (const [a, z, col] of strata) { b.fill([[0, N, -a], [N, N, -a], [N, N, -z], [0, N, -z]], col, .5, MID); b.fill([[N, N, -a], [N, 0, -a], [N, 0, -z], [N, N, -z]], col === '#dfe2e3' ? '#c9cecf' : col === '#c6cacb' ? '#aab0b2' : col === '#b4b9bb' ? '#989ea1' : '#646a6d', .5, MID); }
    for (let i = 0; i < N * 3; i++) { const u = hash(i, 1) * N, z = .12 + hash(i, 2) * .85, l = .1 + hash(i, 3) * .3; b.line([[u, N, -z], [Math.min(N, u + l), N, -z]], .7, '#8d9396'); b.line([[N, u, -z], [N, Math.min(N, u + l), -z]], .7, '#6b7275'); }
    for (let y = 0; y < N; y++) { if (get(N - 1, y) === 'w') b.fill([[N, y, 0], [N, y + 1, 0], [N, y + 1, -.3], [N, y, -.3]], '#8f9a9e', 0); } for (let x = 0; x < N; x++) if (get(x, N - 1) === 'w') b.fill([[x, N, 0], [x + 1, N, 0], [x + 1, N, -.3], [x, N, -.3]], '#aab4b8', 0);
    b.line([[0, N, 0], [0, N, -deep], [N, N, -deep], [N, 0, -deep], [N, 0, 0]], 1.4); b.line([[N, N, 0], [N, N, -deep]], 1.2);
    // tiles
    const u = hw, mark = (x, y, f) => { const p = b.p(x, y); f(p[0], p[1]); }; c.lineCap = 'round';
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = get(x, y), tone = DARKER[biome] && '.r'.includes(k) ? '#dde0e1' : TONE[k] || '#f5f6f6'; b.path([[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]); c.fillStyle = tone; c.fill(); c.strokeStyle = tone; c.lineWidth = .7; c.stroke();
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = get(x, y), h1 = hash(x, y), h2 = hash(x, y, 1); c.strokeStyle = '#9aa0a3'; c.lineWidth = b.lw * .8;
      if (k === 'F') { const dir = hash(x >> 2, y >> 2) > .5; for (let i = 1; i < 5; i++) b.line(dir ? [[x, y + i / 5], [x + 1, y + i / 5]] : [[x + i / 5, y], [x + i / 5, y + 1]], .55, '#b4b9bb'); }
      else if (k === 'w') { for (let i = 0; i < 2; i++) if (hash(x, y, i + 4) > .42) mark(x + .2 + hash(x, y, i) * .5, y + .25 + i * .4, (a, d) => { const l = u * .22; c.strokeStyle = '#8b979b'; c.beginPath(); c.moveTo(a - l, d); c.quadraticCurveTo(a - l / 2, d - l * .3, a, d); c.quadraticCurveTo(a + l / 2, d + l * .3, a + l, d); c.stroke(); }); for (const [dx, dy, p] of [[-1, 0, [[x, y], [x, y + 1]]], [1, 0, [[x + 1, y], [x + 1, y + 1]]], [0, -1, [[x, y], [x + 1, y]]], [0, 1, [[x, y + 1], [x + 1, y + 1]]]]) { const n = get(x + dx, y + dy); if (n !== 'w' && n !== '#') b.line(p, 1.1, '#555b5e'); } }
      else if (k === 'm') { mark(x + .3 + h1 * .4, y + .4, (a, d) => { c.beginPath(); c.ellipse(a, d, u * .26, u * .1, 0, 0, 7); c.fillStyle = '#bcc5c8'; c.fill(); c.stroke(); for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(a + (i - 1.5) * u * .12, d - u * .02); c.lineTo(a + (i - 1.5) * u * .15, d - u * (.16 + hash(x, y, i) * .12)); c.stroke(); } }); }
      else if (k === 'b') { for (let i = 0; i < 5; i++) mark(x + hash(x, y, i), y + hash(x, y, i + 9), (a, d) => { c.fillStyle = '#b4b9bb'; c.fillRect(a, d, b.lw, b.lw); }); }
      else if (k === 'r' && biome === 'lava') { mark(x + .5, y + .5, (a, d) => { c.beginPath(); c.moveTo(a - u * .3, d); c.lineTo(a - u * .05, d + u * .08); c.lineTo(a + u * .1, d - u * .07); c.lineTo(a + u * .34, d + u * .02); c.stroke(); }); }
      else if ('.fhi'.includes(k) && h1 > .45) mark(x + .2 + h2 * .6, y + .2 + h1 * .6, (a, d) => {
        if (biome === 'desert') { c.fillStyle = '#b4b9bb'; for (let i = 0; i < 4; i++) c.fillRect(a + (hash(x, y, i + 2) - .5) * u * .7, d + (hash(x, y, i + 7) - .5) * u * .3, b.lw * 1.1, b.lw * 1.1); if (h2 > .8) { c.beginPath(); c.moveTo(a - u * .4, d); c.quadraticCurveTo(a, d - u * .12, a + u * .4, d); c.strokeStyle = '#c3c8ca'; c.stroke(); } }
        else if (biome === 'lava') { c.beginPath(); c.arc(a, d, u * .05, 0, 7); c.stroke(); }
        else { c.beginPath(); for (const q of [-.06, 0, .06]) { c.moveTo(a + q * u, d); c.lineTo(a + q * u * 1.8, d - u * .1); } c.stroke(); } });
    }
    this.roadBand(b, Array.from({ length: N }, (_, y) => [rx, y]), .33, true, 1);
    if (kind === 'mine') this.paintHill(b, get);
    // routes that lie on or under the ground
    const S = this.S, done = (p, t) => t.st === 'done' ? p.length : Math.max(1, Math.floor(p.length * (1 - t.left / t.total) + .001)); this.drawn = {};
    for (const [id, col, dash] of [['water', '#555b5e', [.3, .14]], ['fibreA', INK, [.1, .1]], ['fibreB', INK, [.1, .1]], ['powerA', INK, [.45, .12]], ['powerB', INK, [.45, .12]]]) { const r = S.prep[id]; if (!r || !r.path || (id.startsWith('power') && r.how === 'over')) continue; const n = done(r.path, r), pts = this.smooth(r.path.slice(0, n + (n < r.path.length ? 1 : 0)), id); if (r.st === 'done') pts.push(this.inside(id)); if (pts.length > 1) { b.line(pts, r.st === 'run' ? 5 : 3, r.st === 'run' ? '#b4b9bb' : '#ffffff'); b.line(pts, 1.6, col, dash); } }
    if (S.prep.road && S.prep.road.path) { const r = S.prep.road, n = done(r.path, r); this.roadBand(b, r.path.slice(0, n), r.how === 'gravel' ? .22 : .27, r.how === 'asphalt', n === r.path.length ? 2 : 0, [rx, r.path[0][1]]); }
    this.paintPlot(b);
  }
  // a hill of terraces, drawn from back to front, with lines only where the height changes
  paintHill(b, get) {
    const { plot, rx } = this.site, H = new Map(), key = (x, y) => y * N + x, STEP = .42;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (get(x, y) === 'M') { const d = plot.y - y, r = Math.abs(x - rx), h = .5 + d * .2 + hash(x >> 1, y >> 1) * .75 - Math.abs(x - plot.x - plot.w / 2) * .03; H.set(key(x, y), Math.max(1, Math.min(7, r, Math.round(h / STEP))) * STEP); }
    const at = (x, y) => H.get(key(x, y)) || 0, tone = h => h > 2.2 ? '#ffffff' : h > 1.3 ? '#f1f3f3' : '#e4e7e8';
    for (let s = 0; s < 2 * N; s++) for (let y = Math.max(0, s - N + 1); y <= Math.min(s, N - 1); y++) {
      const x = s - y, h = at(x, y); if (!h) continue; const l = y + 1 < N ? at(x, y + 1) : 0, r = x + 1 < N ? at(x + 1, y) : 0;
      if (l < h) { b.fill([[x, y + 1, l], [x + 1, y + 1, l], [x + 1, y + 1, h], [x, y + 1, h]], '#bcc2c4', 0); for (let z = l + STEP; z < h + .01; z += STEP) b.line([[x, y + 1, z], [x + 1, y + 1, z]], z > h - .01 ? 1 : .5, z > h - .01 ? INK : '#8d9396'); if (hash(x, y, 5) > .5) b.line([[x + .3, y + 1, h - .06], [x + .5, y + 1, (h + l) / 2], [x + .42, y + 1, l + .1]], .6, '#6b7275'); }
      if (r < h) { b.fill([[x + 1, y + 1, r], [x + 1, y, r], [x + 1, y, h], [x + 1, y + 1, h]], '#8f9598', 0); for (let z = r + STEP; z < h + .01; z += STEP) b.line([[x + 1, y, z], [x + 1, y + 1, z]], z > h - .01 ? 1 : .5, z > h - .01 ? INK : '#6b7275'); }
      b.path([[x, y, h], [x + 1, y, h], [x + 1, y + 1, h], [x, y + 1, h]]); b.c.fillStyle = tone(h); b.c.fill(); b.c.strokeStyle = tone(h); b.c.lineWidth = .7; b.c.stroke();
      if (at(x, y - 1) < h && y > 0 || y === 0) b.line([[x, y, h], [x + 1, y, h]], .9); if (at(x - 1, y) < h) b.line([[x, y, h], [x, y + 1, h]], .9);
      if (l < h) { b.line([[x, y + 1, h], [x + 1, y + 1, h]], 1); if (at(x - 1, y + 1) < h && at(x - 1, y) < h) b.line([[x, y + 1, l], [x, y + 1, h]], .9); } if (r < h) b.line([[x + 1, y, h], [x + 1, y + 1, h]], 1); if (l < h && r < h) b.line([[x + 1, y + 1, Math.max(l, r)], [x + 1, y + 1, h]], 1);
      if (hash(x, y, 8) > .8) SP.tree(b.at(x + .5, y + .5, h), 'pine', .7 + hash(x, y, 9) * .3); else if (hash(x, y, 8) < .07) SP.rock(b.at(x + .5, y + .5, h), .8);
    }
  }
  inside(id) { const e = this.site.entry[id]; return [e.in[0] + .5 + (e.x - e.in[0]) * .2, e.in[1] + .5 + (e.y - e.in[1]) * .2]; }
  smooth(path, id) { const o = { water: -.2, fibreA: .2, fibreB: .24, powerA: -.06, powerB: .06 }[id] || 0; return path.map(p => [p[0] + .5 + o, p[1] + .5 + o]); }
  roadBand(b, path, r, asphalt, ends) {
    if (!path.length) return; const fill = asphalt ? '#4b5154' : '#d3d7d8', tile = new Set(path.map(p => p.join())), pts = path.map(p => [p[0] + .5, p[1] + .5]); if (pts.length === 1) pts.push([pts[0][0] + .01, pts[0][1]]);
    if (ends === 2) { const g = this.site.gate; pts.push([g.in[0] + .5, g.in[1] + .5]); } if (ends === 1) { pts[0][1] = 0; pts[pts.length - 1][1] = N; }
    const c = b.c, w = r * 2 * b.hw * .894; c.lineJoin = 'round'; const stroke = (lw, col, dash) => { b.path(pts, false); c.strokeStyle = col; c.lineWidth = lw; c.setLineDash(dash || []); c.lineCap = dash ? 'butt' : 'butt'; c.stroke(); c.setLineDash([]); c.lineCap = 'round'; };
    stroke(w + b.lw * 4.5, asphalt ? '#eef0f0' : '#f5f6f6'); stroke(w + b.lw * 2, INK); stroke(w, fill); if (asphalt) stroke(b.lw * 1.3, '#ffffff', [b.hw * .22, b.hw * .2]); else for (const [x, y] of path) for (let i = 0; i < 4; i++) { const p = b.p(x + .3 + hash(x, y, i) * .4, y + .3 + hash(x, y, i + 5) * .4); c.fillStyle = '#8d9396'; c.fillRect(p[0], p[1], b.lw * 1.2, b.lw * 1.2); } void tile;
  }
  paintPlot(b) {
    const { plot: p, gate, floodTiles } = this.site, S = this.S, ready = DC.state(S, 'ground'), X = p.x, Y = p.y, W = p.w, H = p.h;
    b.fill([[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H]], S.build ? '#e9ebeb' : ready === 'done' ? '#f0f2f2' : '#ffffff', 1.6);
    if (ready === 'run') for (let i = 0; i < W * H * 1.5; i++) { const x = X + hash(i, 3) * (W - .4), y = Y + hash(i, 4) * H; b.line([[x, y], [x + .4, y]], .8, '#b4b9bb'); }
    if (S.build) for (let i = 0; i < W * H; i++) { const x = X + .2 + hash(i, 6) * (W - .8), y = Y + .2 + hash(i, 7) * (H - .4); b.line([[x, y], [x + .35, y + .02]], .7, '#c3c8ca'); }
    if (!S.build || this.mode !== 'view') { for (let i = 1; i < W; i++) b.line([[X + i, Y], [X + i, Y + H]], .5, '#c3c8ca'); for (let i = 1; i < H; i++) b.line([[X, Y + i], [X + W, Y + i]], .5, '#c3c8ca'); }
    if (floodTiles.size && (this.mode === 'layout' || this.showFlood)) for (const k of floodTiles) { const x = k % N, y = (k - x) / N; for (let i = 0; i < 4; i++) b.line([[x + i / 4, y], [x, y + i / 4]], .6, '#8b979b'); for (let i = 0; i < 4; i++) b.line([[x + 1, y + i / 4], [x + i / 4, y + 1]], .6, '#8b979b'); }
    const g = b.p(gate.in[0] + .5, gate.in[1] + .5); void g;
  }
  // ---------------------------------------------------------------- things that stand on the ground
  collect() {
    const S = this.S, site = this.site, { plot, props, gate } = site, list = [], gone = new Set(), prep = S.prep, add = (x, y, w, d, key, draw, o) => list.push({ x, y, w, d, key, draw, ...o });
    for (const id of Object.keys(DC.services)) { const r = prep[id]; if (r && r.path) { const n = r.st === 'done' ? r.path.length : Math.ceil(r.path.length * this.progress(id)) + 1; r.path.slice(0, n).forEach(p => gone.add(idx(p[0], p[1]))); } }
    for (const p of props) {
      if (p.type === 'tree') { if (!gone.has(idx(p.tx, p.ty))) add(p.x - .04, p.y - .04, .08, .08, 't' + p.v + p.s.toFixed(1), b => SP.tree(b, p.v, +p.s.toFixed(1)), { at: [p.x, p.y], box: [1, 1, 1] }); }
      else if (p.type === 'rock') { if (!gone.has(idx(p.tx, p.ty))) add(p.x - .04, p.y - .04, .08, .08, 'r' + p.s.toFixed(1), b => SP.rock(b, +p.s.toFixed(1)), { at: [p.x, p.y], box: [1, 1, .6] }); }
      else if (p.type === 'house') add(p.x + .1, p.y + .1, .8, .8, `h${p.v}${p.r}`, b => SP.house(b, p.v, p.r), { at: [p.x, p.y], box: [1, 1, .8] });
      else if (p.type === 'shed') add(p.x, p.y, p.w, p.d, `s${p.w}${p.d}${p.v}`, b => SP.shed(b, p.w, p.d, p.v), { box: [p.w, p.d, .7] });
      else if (p.type === 'oldplant') add(p.x, p.y, 4, 4, 'old', b => SP.oldplant(b), { box: [4, 4, 3] });
      else if (p.type === 'portal') add(p.x, p.y, 2.1, .95, 'portal', b => SP.portal(b), { box: [2.2, 1, 1.2] });
      else add(p.x + .25, p.y + .25, .5, .5, p.type, b => SP[p.type](b), { at: [p.x, p.y], box: [1, 1, .6] });
    }
    for (const s of site.stations) add(s[0], s[1], 2, 2, 'grid', b => SP.gridstation(b), { box: [2, 2, 1] });
    for (const id of ['powerA', 'powerB']) { const r = prep[id]; if (!r || !r.path || r.how !== 'over') continue; const n = r.path.length, p = this.progress(id); for (const i of this.pylons(r.path)) if (i / n <= p) add(r.path[i][0] + .4, r.path[i][1] + .4, .2, .2, 'py', b => SP.pylon(b), { at: [r.path[i][0] + .5, r.path[i][1] + .5], box: [1, 1, 1.4] }); }
    // fence, with the gate open
    const P = plot, post = (x, y, w, d) => add(x, y, w, d, null, b => { const c = '#555b5e', h = .11; b.line([[0, 0, h], [w, d, h]], .8, c); b.line([[0, 0, h * .5], [w, d, h * .5]], .5, c); const n = Math.max(1, Math.round((w + d) * 2)); for (let i = 0; i <= n; i++) b.line([[w * i / n, d * i / n, 0], [w * i / n, d * i / n, h]], .9, c); }, { thin: true });
    for (let i = 0; i < P.w; i++) { post(P.x + i, P.y, 1, 0); post(P.x + i, P.y + P.h, 1, 0); } for (let i = 0; i < P.h; i++) for (const x of [P.x, P.x + P.w]) if (!(P.y + i === gate.y && x === (gate.x < P.x ? P.x : P.x + P.w))) post(x, P.y + i, 0, 1);
    if (!S.layout && !S.build) add(gate.in[0] + .5, gate.in[1] + .6 - 1, .1, .6, 'sold', b => SP.sold(b), { at: [gate.in[0] + .5, gate.in[1] - .2], box: [1.4, 1.4, 1] });
    // our buildings
    if (S.layout && this.mode !== 'layout') for (const u of this.units) {
      const q = S.layout[u.id]; if (!q) continue; const [w, d] = DC.size(u, q), x = P.x + q.x, y = P.y + q.y, p = this.unitProgress(u.id), run = S.phase === 'report' || S.phase === 'test';
      if (u.id === 'hall') { const st = this.hallState(u); if (S.build) add(x, y, w, d, 'hall' + w + d + [st.g, st.f, st.s, st.k].map(v => v.toFixed(2)).join() + st.lit, b => SP.hall(b, w, d, u.tall, st), { box: [w, d, u.tall + .5], flat: st.g < 1 }); else this.plan(list, u, x, y, w, d); continue; }
      if (p <= 0) { this.plan(list, u, x, y, w, d); continue; }
      const k = Math.ceil(p * 16) / 16, kind = S.design.cooling, live = run && !this.calm && ['cooling', 'plant'].includes(u.id), count = parseInt(u.name) || 6;
      const f = { gens: S.design.gens === 'none' ? b => SP.batteryfield(b, w, d, k) : b => SP.gens(b, w, d, count, k, this.blackout ? this.t : null), cooling: b => SP.cooling(b, w, d, kind, k, live ? this.t : null), plant: b => SP.plant(b, w, d, k, live ? this.t : null) }[u.id] || (b => SP[u.id](b, w, d, k));
      add(x, y, w, d, live || (u.id === 'gens' && this.blackout) ? null : u.id + w + d + k + kind + S.design.gens, f, { box: [w, d, 1.6] });
    }
    if (prep.bridge && DC.state(S, 'grid') !== 'done') { const e = site.entry.powerA, p = this.progress('bridge'); if (p > 0) add(e.x + .1, e.y + .1, .8, .8, 'br' + Math.ceil(p * 8), b => { SP.gens(b, 1, 1, 3, Math.ceil(p * 8) / 8); }, { at: [e.x, e.y], box: [1, 1, 1] }); }
    site.capsules.forEach((q, i) => { const p = S.build ? clamp(DC.buildProgress(S) * 1.3 * site.capsules.length - i, 0, 1) : 0; if (p > 0) add(q.x, q.y, 2, .9, 'cap' + Math.ceil(p * 8), b => SP.capsule(b, Math.ceil(p * 8) / 8), { box: [2.2, 1, .8] }); });
    this.things = DC.depthSort(list); this.gone = gone;
  }
  // a building that is only planned: its outline and name on the ground
  plan(list, u, x, y, w, d) { list.push({ x, y, w, d, key: null, flat: true, draw: b => { b.fill([[.08, .08], [w - .08, .08], [w - .08, d - .08], [.08, d - .08]], 'rgba(255,255,255,.85)', 0); b.line([[.08, .08], [w - .08, .08], [w - .08, d - .08], [.08, d - .08], [.08, .08]], 1.1, '#6b7275', [.16, .1]); } }); }
  pylons(path) { const out = []; for (let i = 0; i < path.length - 1; i += 2) out.push(i); out.push(path.length - 1); return out; }
  stamp(th) { // draw once, then copy
    const k = this.hw.toFixed(1) + th.key; let s = this.stamps.get(k); if (s) return s;
    const hw = this.hw * this.dpr, [w, d, h] = th.box, pad = hw * .7, W = Math.ceil((w + d) * hw + pad * 2), H = Math.ceil((w + d) * hw / 2 + h * hw * 1.2247 + pad * 2), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    s = { cv, ax: d * hw + pad, ay: h * hw * 1.2247 + pad }; th.draw(new DC.Brush(cv.getContext('2d'), hw, s.ax, s.ay)); if (this.stamps.size > 500) this.stamps.clear(); this.stamps.set(k, s); return s;
  }
  // ---------------------------------------------------------------- machines and traffic
  movers() {
    const S = this.S, site = this.site, out = [], t = this.t, P = site.plot, put = (x, y, r, draw) => out.push({ x: x - r, y: y - r, w: r * 2, d: r * 2, at: [x, y], draw });
    const follow = (path, s, lane, draw) => { const n = path.length - 1; if (n < 1) return; s = clamp(s, 0, n - .001); const i = Math.floor(s), a = path[i], b = path[i + 1], f = s - i, dx = Math.sign(b[0] - a[0]), dy = Math.sign(b[1] - a[1]), dir = dx > 0 ? 0 : dy > 0 ? 1 : dx < 0 ? 2 : 3; put(a[0] + (b[0] - a[0]) * f + .5 - dy * lane, a[1] + (b[1] - a[1]) * f + .5 + dx * lane, .16, q => draw(q, dir)); };
    // the main road never sleeps
    for (let i = 0; i < 6; i++) { const down = i % 2, v = .9 + hash(i, 11) * .7, y = ((t * v + i * 7.3) % (N + 4)) - 2, yy = down ? y : N - y; if (yy > .2 && yy < N - .2) put(site.rx + .5 + (down ? -.15 : .15), yy, .14, q => i % 3 === 1 ? SP.lorry(q, down ? 1 : 3) : SP.car(q, down ? 1 : 3, i)); }
    const road = S.prep.road, open = road && road.st === 'done';
    if (open && (S.phase === 'prep' || S.phase === 'build')) {
      const way = [[site.rx, road.path[0][1]], ...road.path.filter(p => p[0] !== site.rx), site.gate.in], L = way.length - 1, busy = S.phase === 'build' ? 4 : 2;
      for (let i = 0; i < busy; i++) { const s = (t * .8 + i * L * 2 / busy) % (L * 2 + 3); if (s < L) follow(way, s, .12, (q, d) => i % 2 ? SP.mixer(q, d, t) : SP.truck(q, d, 1)); else if (s > L + 1.5 && s < L * 2 + 1.5) follow(way.slice().reverse(), s - L - 1.5, .12, (q, d) => i % 2 ? SP.mixer(q, d, t) : SP.truck(q, d, 0)); }
      const o = S.prep.orders; if (o && o.st === 'done' && S.phase === 'build' && DC.stageDone(S, 'power') < .25) follow(way, (t * .25) % (L + 1), 0, (q, d) => SP.lowloader(q, d));
    }
    // crews that build routes
    for (const id of Object.keys(DC.services)) { const r = S.prep[id]; if (!r || r.st !== 'run' || !r.path) continue; const i = Math.min(r.path.length - 1, Math.floor(r.path.length * this.progress(id))), p = r.path[i], big = id === 'road' || id.startsWith('power'); put(p[0] + .5, p[1] + .5, .3, q => SP.excavator(q, .4 + i, t + i, big ? 1.15 : .8)); if (id === 'road') put(p[0] + .9, p[1] + .85, .1, q => SP.person(q, t)); if (i > 1) { const b = r.path[i - 1]; put(b[0] + .5, b[1] + .5, .2, q => id === 'road' ? SP.truck(q, 0, 1) : SP.person(q, t + 1)); } }
    const free = this.freeTiles();
    if (DC.state(S, 'survey') === 'run') { const k = Math.floor(t / 5) % 3, p = [[.25, .3], [.7, .45], [.4, .75]][k]; put(P.x + P.w * p[0], P.y + P.h * p[1], .3, q => SP.rig(q, t)); put(P.x + P.w * p[0] + .5, P.y + P.h * p[1] + .2, .1, q => SP.person(q, t)); }
    if (DC.state(S, 'ground') === 'run') { for (let i = 0; i < 3; i++) { const x = P.x + P.w * (.22 + i * .28), y = P.y + P.h * (.3 + (i % 2) * .35); put(x, y, .35, q => SP.excavator(q, 1 + i * 2.1 + Math.sin(t * .3 + i), t + i, 1.1)); } const d = (t * .4) % 2, x = P.x + 1.2 + (d < 1 ? d : 2 - d) * (P.w - 2.4); put(x, P.y + P.h * .82, .25, q => SP.dozer(q, d < 1 ? 0 : 2)); }
    if (S.phase === 'build' && S.layout) {
      const now = S.build.now || 'ground', u = this.units.find(v => v.id === 'hall'), q = S.layout.hall, [w, d] = DC.size(u, q), hx = P.x + q.x, hy = P.y + q.y;
      if (now === 'ground') { put(hx + w * .3, hy + d * .4, .35, b => SP.excavator(b.at(0, 0, -.15), t * .25, t, 1.15)); put(hx + w * .7, hy + d * .65, .35, b => SP.excavator(b.at(0, 0, -.15), 2.5 + Math.sin(t * .4), t + 2, 1.15)); }
      const job = { power: 'gens', cooling: 'cooling' }[now], ju = job && this.units.find(v => v.id === job), jq = ju && S.layout[job]; if (jq) { const [a, b] = DC.size(ju, jq), x = P.x + jq.x + a / 2, y = P.y + jq.y + b + .35; if (y < P.y + P.h) put(x, y, .3, g => SP.truck(g, 0, 1)); }
      free.slice(0, 5).forEach((f, i) => put(f[0] + .5 + Math.sin(t * .5 + i * 2) * .3, f[1] + .5 + Math.cos(t * .4 + i) * .25, .08, b => SP.person(b, t + i)));
      if (['ground', 'frame', 'shell', 'power', 'cooling'].includes(now) && site.kind !== 'mine') { const spot = this.craneSpot(hx, hy, w, d), r = Math.max(w, d) * .62, tall = u.tall + 1.15, a = t * .22, hook = .55 + .35 * Math.sin(t * .3), hang = .45 + .3 * Math.sin(t * .5); out.push({ x: spot[0] - .2, y: spot[1] - .2, w: .4, d: .4, at: spot, draw: b => SP.crane(b, tall, a, r, hook, hang, 1), over: b => SP.crane(b, tall, a, r, hook, hang, 2) }); }
      if (site.kind === 'sea' && now !== 'ground') { const i = Math.min(site.capsules.length - 1, Math.floor(DC.buildProgress(S) * 1.3 * site.capsules.length)), p = site.capsules[i]; if (p) put(p.x + 1, p.y - .6, .5, b => ship(b, t)); }
    }
    return out;
  }
  craneSpot(x, y, w, d) { const P = this.site.plot, used = (a, b) => this.units.some(u => { const q = this.S.layout[u.id]; if (!q) return false; const [m, n] = DC.size(u, q), X = P.x + q.x, Y = P.y + q.y; return a > X - .2 && a < X + m + .2 && b > Y - .2 && b < Y + n + .2; }); for (const [a, b] of [[x + w + .4, y - .3], [x - .4, y + d * .5], [x + w * .5, y - .4], [x + w + .4, y + d * .5], [x + w * .5, y + d + .4]]) if (a > P.x && b > P.y && a < P.x + P.w && b < P.y + P.h && !used(a, b)) return [a, b]; return [x + w * .5, y + d * .5]; }
  freeTiles() { if (!this.lay || !this.lay.roads) return []; const P = this.site.plot, W = P.w, a = [...this.lay.roads]; return a.filter((_, i) => i % Math.max(1, Math.floor(a.length / 6)) === 1).map(k => [P.x + k % W, P.y + Math.floor(k / W)]); }
  // ---------------------------------------------------------------- one picture
  draw() {
    if (!this.S || !this.w) return; const c = this.ctx, k = this.dpr, hw = this.hw * k, o = this.origin().map(v => v * k);
    if (!this.ground) this.paintGround(); if (!this.things) this.collect();
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.cv.width, this.cv.height); c.drawImage(this.ground.cv, Math.round(o[0] - this.ground.ox), Math.round(o[1] - this.ground.oy));
    this.tags = []; const b = new DC.Brush(c, hw, o[0], o[1]), W = this.cv.width, H = this.cv.height, seen = (x, y, r) => { const p = b.p(x, y); return p[0] > -r * hw && p[0] < W + r * hw && p[1] > -hw * 1.5 && p[1] < H + hw * 4; };
    const one = th => { const a = th.at || [th.x, th.y]; if (!seen(a[0], a[1], 5)) return; if (th.key && th.box) { const s = this.stamp(th), p = b.p(a[0], a[1]); c.drawImage(s.cv, Math.round(p[0] - s.ax), Math.round(p[1] - s.ay)); } else th.draw(b.at(a[0], a[1])); };
    const moving = this.mode === 'layout' ? [] : this.movers(), slots = new Map(); for (const th of this.things) if (th.flat) one(th);
    const solid = this.things.filter(th => !th.flat); moving.sort((m, n) => m.x + m.y - n.x - n.y); for (const m of moving) { let at = 0; for (let i = 0; i < solid.length; i++) if (DC.isBehind(solid[i], m)) at = i + 1; if (!slots.has(at)) slots.set(at, []); slots.get(at).push(m); }
    for (let i = 0; i <= solid.length; i++) { for (const m of slots.get(i) || []) one(m); if (i < solid.length) one(solid[i]); }
    this.wires(b); for (const m of moving) if (m.over) m.over(b.at(m.at[0], m.at[1]));
    if (this.mode === 'layout') this.drawLayout(b); if (this.mode === 'route') this.drawRoute(b); this.labels(b);
    if (this.dark) this.night(b);
    this.dirty = false;
  }
  // the grid is gone: the country is dark, and only our site has light (if it works). dark = 0..1, glow = 0..1
  night(b) {
    const c = b.c, W = this.cv.width, H = this.cv.height, P = this.site.plot, p = b.p(P.x + P.w / 2, P.y + P.h / 2, .3), r = Math.max(P.w, P.h) * b.hw * 1.25, g = c.createRadialGradient(0, 0, r * .45, 0, 0, r), a = .74 * this.dark;
    g.addColorStop(0, `rgba(23,25,27,${a * (1 - (this.glow == null ? 1 : this.glow))})`); g.addColorStop(1, `rgba(23,25,27,${a})`);
    c.save(); c.translate(p[0], p[1]); c.scale(1, .62); c.fillStyle = g; c.fillRect(-W * 2, -H * 3, W * 4, H * 6); c.restore();
  }
  wires(b) {
    for (const id of ['powerA', 'powerB']) { const r = this.S.prep[id]; if (!r || !r.path || r.how !== 'over') continue; const n = r.path.length, p = this.progress(id), at = this.pylons(r.path).filter(i => i / n <= p).map(i => r.path[i]), c = b.c; if (r.st === 'done') at.push(this.inside(id).map(v => v - .5));
      c.strokeStyle = INK; c.lineWidth = b.lw * .8; for (let i = 1; i < at.length; i++) for (const [s, z] of [[-.16, .83], [.16, .83], [-.16, 1.03], [.16, 1.03]]) { const u = b.p(at[i - 1][0] + .5 + s, at[i - 1][1] + .5 - s, z), v = b.p(at[i][0] + .5 + s, at[i][1] + .5 - s, i === at.length - 1 && r.st === 'done' ? z * .75 : z); c.beginPath(); c.moveTo(u[0], u[1]); c.quadraticCurveTo((u[0] + v[0]) / 2, (u[1] + v[1]) / 2 + b.hw * .14, v[0], v[1]); c.stroke(); } }
  }
  tag(b, x, y, z, text, on, small) {
    const c = b.c, p = b.p(x, y, z), s = (small ? 13 : 14) * this.dpr; c.font = `600 ${s}px "Barlow Condensed","Bahnschrift","Arial Narrow",sans-serif`; const w = c.measureText(text).width + s * .9, h = s * 1.5;
    const free = (x, y) => !this.tags.some(q => Math.abs(q[0] - x) < (q[2] + w) / 2 + 3 && Math.abs(q[1] - y) < h + 3); let spot = null; for (const s of [0, -.3, .3]) for (const k of [0, -1, 1, -2, 2, -3, 3]) { const x = p[0] + s * w, y = p[1] + k * (h + 4) * .55; if (!spot && free(x, y)) spot = [x, y]; }
    if (spot) { p[0] = spot[0]; p[1] = spot[1]; } else if (!on) return;                                  // no room: the name appears when the player chooses the building
    this.tags.push([p[0], p[1], w]); c.fillStyle = on ? YEL : '#fff'; c.strokeStyle = INK; c.lineWidth = this.dpr * 1.2; c.beginPath(); c.roundRect(p[0] - w / 2, p[1] - h, w, h, h * .22); c.fill(); c.stroke(); c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, p[0], p[1] - h / 2 + s * .04); c.textAlign = 'left'; }
  labels(b) {
    const S = this.S, site = this.site, P = site.plot; if (this.hw < 13) return;
    if (S.layout && this.mode === 'view' && (S.phase === 'prep' || this.hoverUnit)) for (const u of this.units) { const q = S.layout[u.id]; if (!q || (S.phase !== 'prep' && this.hoverUnit !== u.id)) continue; const [w, d] = DC.size(u, q), built = this.unitProgress(u.id); this.tag(b, P.x + q.x + w / 2, P.y + q.y + d / 2, (built > 0 ? u.tall + .25 : .08), u.name, this.hoverUnit === u.id, true); }
    if (this.mode !== 'layout' && S.phase === 'prep') { const R = this.route; for (const [id, name] of [['powerA', 'Grid station A'], ['powerB', 'Grid station B'], ['fibreA', 'Fibre A'], ['fibreB', 'Fibre B'], ['water', 'Water main']]) { const n = site.nodes[id]; if (!n || (R && R.id !== id) || (!R && this.hw < 17)) continue; const s = id === 'powerA' ? site.stations[0] : id === 'powerB' ? site.stations[1] : null; this.tag(b, s ? s[0] + 1 : n[0] + .5, s ? s[1] + 1 : n[1] + .5, s ? 1 : .62, name, R && R.id === id, true); } if (!S.layout || (R && R.id === 'road')) this.tag(b, site.gate.in[0] + .5, site.gate.in[1] + .5, .62, 'Gate', R && R.id === 'road', true); }
  }
  // ---------------------------------------------------------------- tools
  drawRoute(b) {
    const R = this.route; if (!R || !R.path) return; const c = b.c, pts = R.path.map(p => [p[0] + .5, p[1] + .5]), e = this.site.entry[R.id]; pts.push([e.in[0] + .5, e.in[1] + .5]);
    for (const [x, y] of R.path) { b.path([[x + .06, y + .06], [x + .94, y + .06], [x + .94, y + .94], [x + .06, y + .94]]); c.fillStyle = 'rgba(255,210,59,.45)'; c.fill(); }
    b.line(pts, 6.5, INK); b.line(pts, 4, YEL); for (const v of R.via) { const p = b.p(v[0] + .5, v[1] + .5); c.beginPath(); c.arc(p[0], p[1], b.hw * .24, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = INK; c.lineWidth = b.lw * 2; c.stroke(); }
    if (R.hover && DC.canPass(this.site, R.hover[0], R.hover[1])) { const [x, y] = R.hover; b.line([[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]], 2); }
  }
  drawLayout(b) {
    const S = this.S, P = this.site.plot, c = b.c, sel = this.sel, lay = this.lay, bad = new Set(lay && lay.ready ? lay.items.filter(i => !i.ok).flatMap(i => i.units || []) : []);
    const list = this.units.filter(u => S.layout && S.layout[u.id]).map(u => { const q = sel && sel.id === u.id && sel.pos ? sel.pos : S.layout[u.id], [w, d] = DC.size(u, q); return { u, q, x: P.x + q.x, y: P.y + q.y, w, d }; });
    const st = { g: 1, f: 1, s: 1, k: 1, floors: DC.option(S.design, 'structure').floors, roof: DC.option(S.design, 'structure').floors > 1 ? 1 : 0, lit: 0 }, inner = this.site.kind === 'mine' || this.site.kind === 'sea'; if (inner) { st.floors = 1; st.roof = 0; }
    for (const it of DC.depthSort(list)) {
      const { u, x, y, w, d } = it, on = sel && sel.id === u.id, q = b.at(x, y), ok = !on || !sel.pos || sel.ok; b.fill([[x + .03, y + .03], [x + w - .03, y + .03], [x + w - .03, y + d - .03], [x + .03, y + d - .03]], on ? (ok ? 'rgba(255,210,59,.6)' : 'rgba(23,25,27,.55)') : 'rgba(23,25,27,.06)', on ? 2 : 1);
      c.globalAlpha = on ? .85 : .95; if (u.id === 'hall') SP.hall(q, w, d, u.tall, st); else if (u.id === 'gens') S.design.gens === 'none' ? SP.batteryfield(q, w, d, 1) : SP.gens(q, w, d, parseInt(u.name) || 6, 1); else if (u.id === 'cooling') SP.cooling(q, w, d, S.design.cooling, 1); else SP[u.id](q, w, d, 1); c.globalAlpha = 1;
    }
    const rank = u => sel && sel.id === u.id ? 2 : bad.has(u.id) ? 1 : 0; list.sort((a, b) => rank(b.u) - rank(a.u));
    for (const { u, x, y, w, d } of list) this.tag(b, x + w / 2, y + d / 2, u.tall + .2, (bad.has(u.id) ? '! ' : '') + u.name, sel && sel.id === u.id, true);
    const g = this.site.gate.in; this.tag(b, g[0] + .5, g[1] + .5, .1, 'Gate', true, true);
  }
  unitAt(tile) { if (!tile || !this.S.layout) return null; const P = this.site.plot; for (const u of this.units) { const q = this.S.layout[u.id]; if (!q) continue; const [w, d] = DC.size(u, q), x = tile[0] - P.x - q.x, y = tile[1] - P.y - q.y; if (x >= 0 && y >= 0 && x < w && y < d) return u; } return null; }
  // ---------------------------------------------------------------- clock of the pictures
  frame(dt, running) { if (running && !this.calm) { this.t += dt; this.dirty = true; } if (this.dirty) this.draw(); }
};
const ship = (b, t) => { const y = Math.sin(t) * .02; b = b.at(0, 0, y); b.box(-.9, -.22, 0, 1.8, .44, .16, C.dark); b.box(.45, -.16, .16, .34, .32, .3, C.white); b.box(-.7, -.14, .16, .3, .28, .06, C.yellow); b.line([[-.5, 0, .2], [-.5, 0, 1]], 2.4, C.yellow[1]); b.line([[-.5, 0, 1], [.1, .5, .86]], 2.2, C.yellow[1]); b.line([[.1, .5, .86], [.1, .5, .1]], .8); };
})(globalThis.DC = globalThis.DC || {});
