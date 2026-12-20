// Isometric drawing kit. World units are map tiles: x goes right-down, y goes left-down, z goes up.
// A Brush turns world points into pixels and draws boxes, roofs and cylinders with ink outlines.
(function (DC) {
DC.INK = '#17191b';
DC.C = {                                                           // [top, left side, right side]
  white: ['#ffffff', '#dfe2e3', '#b1b6b8'], pale: ['#f1f3f3', '#d3d7d8', '#a3a9ab'], grey: ['#cfd3d5', '#a9aeb1', '#7d8386'], dark: ['#6f7679', '#555b5e', '#3c4144'], black: ['#3d4245', '#2c3033', '#1d2022'],
  yellow: ['#ffd23b', '#f4b700', '#c48f00'], soil: ['#e4e6e6', '#c6cacb', '#a2a7a9'],
};
const C = DC.C;

class Brush {
  // hw = half the width of a tile in pixels, (ox, oy) = where the world point 0,0,0 is drawn
  constructor(ctx, hw, ox, oy) { this.c = ctx; this.hw = hw; this.hh = hw / 2; this.vz = hw * 1.2247; this.ox = ox; this.oy = oy; this.lw = Math.max(.6, hw * .034); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
  at(dx, dy, dz = 0) { const b = Object.create(this); const p = this.p(dx, dy, dz); b.ox = p[0]; b.oy = p[1]; return b; }
  p(x, y, z = 0) { return [this.ox + (x - y) * this.hw, this.oy + (x + y) * this.hh - z * this.vz]; }
  path(pts, close = true) { const c = this.c; c.beginPath(); pts.forEach((q, i) => { const a = this.p(q[0], q[1], q[2] || 0); i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1]); }); if (close) c.closePath(); }
  fill(pts, color, lw = 1, ink = DC.INK) { this.path(pts); if (color) { this.c.fillStyle = color; this.c.fill(); } if (lw) { this.c.strokeStyle = ink; this.c.lineWidth = this.lw * lw; this.c.stroke(); } }
  line(pts, lw = 1, ink = DC.INK, dash) { this.path(pts, false); this.c.strokeStyle = ink; this.c.lineWidth = this.lw * lw; if (dash) this.c.setLineDash(dash.map(d => d * this.hw)); this.c.stroke(); if (dash) this.c.setLineDash([]); }
  // box from (x, y, z) with width w (along x), depth d (along y), height h
  box(x, y, z, w, d, h, col = C.white, lw = 1) {
    const X = x + w, Y = y + d, Z = z + h;
    this.fill([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], col[1], lw);
    this.fill([[X, Y, z], [X, y, z], [X, y, Z], [X, Y, Z]], col[2], lw);
    this.fill([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], col[0], lw);
  }
  // drawings on the two visible walls: a and b are 0..1 along the wall, u and v are heights
  onLeft(x, Y, w, a, b, u, v, color, lw = .6) { this.fill([[x + w * a, Y, u], [x + w * b, Y, u], [x + w * b, Y, v], [x + w * a, Y, v]], color, lw); }
  onRight(X, y, d, a, b, u, v, color, lw = .6) { this.fill([[X, y + d * a, u], [X, y + d * b, u], [X, y + d * b, v], [X, y + d * a, v]], color, lw); }
  ribsLeft(x, Y, z, w, h, n, ink = '#8d9396', lw = .5) { for (let i = 1; i < n; i++) this.line([[x + w * i / n, Y, z], [x + w * i / n, Y, z + h]], lw, ink); }
  ribsRight(X, y, z, d, h, n, ink = '#7b8184', lw = .5) { for (let i = 1; i < n; i++) this.line([[X, y + d * i / n, z], [X, y + d * i / n, z + h]], lw, ink); }
  gable(x, y, z, w, d, h, col = C.white, along = 'x', over = .04) {
    const X = x + w, Y = y + d, o = over;
    if (along === 'x') { const m = y + d / 2; this.fill([[x - o, y - o, z], [X + o, y - o, z], [X + o, m, z + h], [x - o, m, z + h]], col[2]); this.fill([[X + o, y, z], [X + o, Y, z], [X + o, m, z + h]], col[2], .8); this.fill([[x - o, Y + o, z], [X + o, Y + o, z], [X + o, m, z + h], [x - o, m, z + h]], col[0]); }
    else { const m = x + w / 2; this.fill([[x - o, y - o, z], [x - o, Y + o, z], [m, Y + o, z + h], [m, y - o, z + h]], col[0]); this.fill([[x, Y + o, z], [X, Y + o, z], [m, Y + o, z + h]], col[1], .8); this.fill([[X + o, y - o, z], [X + o, Y + o, z], [m, Y + o, z + h], [m, y - o, z + h]], col[2]); }
  }
  disc(x, y, z, r, color, lw = 1, ink = DC.INK) { const a = this.p(x, y, z), c = this.c; c.beginPath(); c.ellipse(a[0], a[1], r * this.hw * 1.414, r * this.hw * .707, 0, 0, 7); if (color) { c.fillStyle = color; c.fill(); } if (lw) { c.strokeStyle = ink; c.lineWidth = this.lw * lw; c.stroke(); } }
  // upright cylinder or cone piece: r at the bottom, r2 at the top
  tube(x, y, z, r, h, col = C.white, r2 = r, lw = 1) {
    const a = this.p(x, y, z), b = this.p(x, y, z + h), c = this.c, k = this.hw * 1.414, j = this.hw * .707;
    const side = () => { c.beginPath(); c.ellipse(a[0], a[1], r * k, r * j, 0, 0, Math.PI); c.lineTo(b[0] - r2 * k, b[1]); c.ellipse(b[0], b[1], r2 * k, r2 * j, 0, Math.PI, 0, true); c.closePath(); };
    side(); const g = c.createLinearGradient(a[0] - r * k, 0, a[0] + r * k, 0); g.addColorStop(0, col[1]); g.addColorStop(.35, col[0]); g.addColorStop(1, col[2]); c.fillStyle = g; c.fill(); c.strokeStyle = DC.INK; c.lineWidth = this.lw * lw; c.stroke();
    this.disc(x, y, z + h, r2, col[0], lw);
  }
  // lying cylinder along x
  barrel(x, y, z, r, len, col = C.white, lw = 1) {
    const c = this.c, a = this.p(x, y, z + r), b = this.p(x + len, y, z + r), k = r * this.vz, dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, nx = -dy / n * k, ny = dx / n * k;
    c.beginPath(); c.moveTo(a[0] - nx, a[1] - ny); c.lineTo(b[0] - nx, b[1] - ny); c.lineTo(b[0] + nx, b[1] + ny); c.lineTo(a[0] + nx, a[1] + ny); c.arc(a[0], a[1], k, Math.atan2(ny, nx), Math.atan2(-ny, -nx)); c.closePath();
    const g = c.createLinearGradient(a[0] - nx, a[1] - ny, a[0] + nx, a[1] + ny); g.addColorStop(0, col[0]); g.addColorStop(.5, col[0]); g.addColorStop(1, col[2]); c.fillStyle = g; c.fill(); c.strokeStyle = DC.INK; c.lineWidth = this.lw * lw; c.stroke();
    c.beginPath(); c.ellipse(b[0], b[1], k * .62, k, 0, 0, 7); c.fillStyle = col[2]; c.fill(); c.stroke();
  }
  shadow(x, y, w, d, k = .16) { this.fill([[x, y + d], [x + w, y + d], [x + w + k * 1.6, y + d - k * .2], [x + w + k * 1.6, y - k * .2], [x + w, y]], 'rgba(23,25,27,.13)', 0); }
}
DC.Brush = Brush;

// Sorts things from back to front. Every thing has a footprint { x, y, w, d } in tiles.
DC.depthSort = function (list) {
  const n = list.length, behind = Array.from({ length: n }, () => []), e = .001;
  const order = (a, b) => (a.x + a.w <= b.x + e || a.y + a.d <= b.y + e) ? (b.x + b.w <= a.x + e || b.y + b.d <= a.y + e) ? 0 : -1 : (b.x + b.w <= a.x + e || b.y + b.d <= a.y + e) ? 1 : 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = list[i], b = list[j], al = a.x - a.y - a.d, ar = a.x + a.w - a.y, bl = b.x - b.y - b.d, br = b.x + b.w - b.y;
    if (ar + .6 < bl || br + .6 < al) continue;                    // they do not overlap on the screen
    const o = order(a, b); if (o < 0) behind[j].push(i); else if (o > 0) behind[i].push(j);
  }
  const out = [], seen = new Uint8Array(n), visit = i => { if (seen[i]) return; seen[i] = 1; for (const j of behind[i]) visit(j); out.push(list[i]); };
  const first = list.map((_, i) => i).sort((p, q) => (list[p].x + list[p].y + (list[p].w + list[p].d) / 2) - (list[q].x + list[q].y + (list[q].w + list[q].d) / 2));
  for (const i of first) visit(i);
  return out;
};
DC.isBehind = (a, b) => (a.x + a.w <= b.x + .001 || a.y + a.d <= b.y + .001) && !(b.x + b.w <= a.x + .001 || b.y + b.d <= a.y + .001);
})(globalThis.DC = globalThis.DC || {});
