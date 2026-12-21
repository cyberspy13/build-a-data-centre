// A map that can be dragged and zoomed. The land is SVG, the labels and flags are normal HTML on top of it.
(function (DC) {
const h = DC.h, NS = 'http://www.w3.org/2000/svg', clamp = (x, a, b) => Math.max(a, Math.min(b, x));
DC.MapView = class {
  // map = { w, h } in map units, o.max = how far the player can zoom in (1 = whole map), o.pad = free space in pixels [top, right, bottom, left]
  constructor(host, map, o = {}) {
    this.map = map; this.o = o; this.items = []; this.el = h('div.map'); this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('aria-hidden', 'true'); this.pins = h('div.pins'); this.el.append(this.svg, this.pins); host.append(this.el);
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(this.el); this.hands(); this.resize(); this.live = true;
  }
  path(d, cls, to, o = {}) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); if (cls) p.setAttribute('class', cls); for (const k in o) p.setAttribute(k, o[k]); (to || this.svg).append(p); return p; }
  group(cls) { const g = document.createElementNS(NS, 'g'); if (cls) g.setAttribute('class', cls); this.svg.append(g); return g; }
  // diagonal stripes as a fill (fill: url(#id)). They keep the same size on the screen at every zoom
  hatch(id) {
    const make = (tag, o, to) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); to.append(e); return e; };
    const p = make('pattern', { id, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, this.svg);
    (this.hatches = this.hatches || []).push([p, make('rect', { class: 'hbg' }, p), make('rect', { class: 'hbar' }, p)]); this.place();
  }
  // lines along the coast, like on an old engraved map
  coast(d) { for (const c of ['sea1', 'sea2', 'sea3', 'sea4']) this.path(d, c); }
  // the neighbours fade into the paper at the edges of the map (left, right, top, bottom). Draw the country after this, so that it stays sharp
  fade(edges = [0, 1, 2, 3]) {
    const { w, h: H } = this.map, n = Math.min(w, H) * .09, far = Math.max(w, H) * .2, o = n * .05, make = (tag, o, to) => { const e = document.createElementNS(NS, tag); for (const k in o) e.setAttribute(k, o[k]); to.append(e); return e; }, free = { 'pointer-events': 'none' };
    [[0, 0, n, H, 1, 0], [w - n, 0, n, H, 0, 0], [0, 0, w, n, 1, 1], [0, H - n, w, n, 0, 1]].forEach(([x, y, a, b, first, down], i) => {
      if (!edges.includes(i)) return; const id = 'fade' + this.svg.querySelectorAll('linearGradient').length, g = make('linearGradient', { id, x1: 0, y1: 0, x2: down ? 0 : 1, y2: down ? 1 : 0 }, this.svg); make('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': first }, g); make('stop', { offset: 1, 'stop-color': '#fff', 'stop-opacity': 1 - first }, g);
      make('rect', { x, y, width: a, height: b, fill: `url(#${id})`, ...free }, this.svg); make('rect', down ? { ...free, x: -far, y: first ? -far : H - o, width: w + 2 * far, height: far + o, fill: '#fff' } : { ...free, x: first ? -far : w - o, y: -far, width: far + o, height: H + 2 * far, fill: '#fff' }, this.svg);
    });
  }
  // move the camera only if this point is outside the picture
  show(x, y) { const [a, b] = this.px(x, y), [t, r, d, l] = this.o.pad || [0, 0, 0, 0]; if (a > l + 24 && a < this.w - r - 24 && b > t && b < this.h - d - 24) return; const w = (this.w - l - r) / this.k, v = (this.h - t - d) / this.k; this.fly({ x: x - w / 2, y: y - v / 2, w, h: v }); }
  resize() {
    const r = this.el.getBoundingClientRect(); if (!r.width) return; const first = !this.w; this.w = r.width; this.h = r.height; const [t, rt, b, l] = this.o.pad || [0, 0, 0, 0];
    this.min = Math.min(Math.max(60, this.w - l - rt) / this.map.w, Math.max(60, this.h - t - b) / this.map.h); if (first || !this.box) this.whole(0); else this.fly(this.box, 0);
  }
  whole(ms) { this.fly({ x: 0, y: 0, w: this.map.w, h: this.map.h }, ms); }
  // move the camera so that the box fills the picture
  fly(box, ms = 450) {
    this.box = box; const [t, r, b, l] = this.o.pad || [0, 0, 0, 0], k = clamp(Math.min(Math.max(60, this.w - l - r) / box.w, Math.max(60, this.h - t - b) / box.h), this.min, this.min * (this.o.max || 8)), z = { k, x: box.x + box.w / 2 - ((l - r) / 2) / k, y: box.y + box.h / 2 - ((t - b) / 2) / k };
    cancelAnimationFrame(this.af); if (!ms || this.still || !this.k) { Object.assign(this, { k: z.k, cx: z.x, cy: z.y }); return this.place(); }
    const a = { k: this.k, x: this.cx, y: this.cy }, t0 = performance.now(), go = now => { const u = clamp((now - t0) / ms, 0, 1), e = u < .5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2; this.k = a.k * (z.k / a.k) ** e; const m = a.k === z.k ? e : (1 - (a.k / this.k)) / (1 - a.k / z.k); this.cx = a.x + (z.x - a.x) * m; this.cy = a.y + (z.y - a.y) * m; this.place(); if (u < 1) this.af = requestAnimationFrame(go); };
    this.af = requestAnimationFrame(go);
  }
  zoom(f, px = this.w / 2, py = this.h / 2) { cancelAnimationFrame(this.af); const x = this.cx + (px - this.w / 2) / this.k, y = this.cy + (py - this.h / 2) / this.k; this.k = clamp(this.k * f, this.min * .9, this.min * (this.o.max || 8)); this.cx = x - (px - this.w / 2) / this.k; this.cy = y - (py - this.h / 2) / this.k; this.keep(); }
  keep() { this.cx = clamp(this.cx, 0, this.map.w); this.cy = clamp(this.cy, 0, this.map.h); this.box = { x: this.cx - this.w / 2 / this.k, y: this.cy - this.h / 2 / this.k, w: this.w / this.k, h: this.h / this.k }; this.place(); }
  px(x, y) { return [(x - this.cx) * this.k + this.w / 2, (y - this.cy) * this.k + this.h / 2]; }
  pin(el, x, y) { this.items.push({ el, x, y }); this.pins.append(el); this.one(this.items[this.items.length - 1]); return el; }
  clear(test) { this.items = this.items.filter(i => { if (test && !test(i.el)) return true; i.el.remove(); return false; }); }
  one(i) { const p = this.px(i.x, i.y); i.el.style.transform = `translate(${p[0].toFixed(1)}px,${p[1].toFixed(1)}px)`; }
  place() {
    if (!this.k) return; this.svg.setAttribute('viewBox', `${this.cx - this.w / 2 / this.k} ${this.cy - this.h / 2 / this.k} ${this.w / this.k} ${this.h / this.k}`); for (const i of this.items) this.one(i);
    for (const [p, bg, bar] of this.hatches || []) { const s = 7 / this.k; for (const e of [p, bg, bar]) { e.setAttribute('width', e === bar ? s * .22 : s); e.setAttribute('height', s); } }
    if (this.live && this.o.onview) this.o.onview(this);
  }
  hands() {
    const P = new Map(), el = this.el; let moved = 0;
    el.addEventListener('pointerdown', e => { if (e.button) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 1) moved = 0; });
    el.addEventListener('pointermove', e => {
      const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1];
      if (P.size === 1) { moved += Math.hypot(dx, dy); if (moved > 6) { if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId); cancelAnimationFrame(this.af); this.cx -= dx / this.k; this.cy -= dy / this.k; this.keep(); } }
      else if (P.size === 2) { const o = [...P].find(q => q[0] !== e.pointerId)[1], r = el.getBoundingClientRect(), a = Math.hypot(p[0] - o[0], p[1] - o[1]), b = Math.hypot(e.clientX - o[0], e.clientY - o[1]); moved = 99; this.zoom(b / (a || 1), (e.clientX + o[0]) / 2 - r.left, (e.clientY + o[1]) / 2 - r.top); }
      P.set(e.pointerId, [e.clientX, e.clientY]);
    });
    for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => P.delete(e.pointerId));
    el.addEventListener('click', e => { if (moved > 6) { e.stopPropagation(); e.preventDefault(); } moved = 0; }, true);      // a drag is not a click
    el.addEventListener('wheel', e => { e.preventDefault(); const r = el.getBoundingClientRect(); this.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  }
  leave() { this.ro.disconnect(); cancelAnimationFrame(this.af); }
};

// The same for the canvas of the building site.  on = { tap(tile, point), hover(tile), grab(tile) -> true, drag(tile), drop() }
DC.Stage = class {
  constructor(host, on = {}) {
    this.cv = h('canvas', { tabindex: on.quiet ? null : 0, role: 'img' }); this.on = on; host.prepend(this.cv); this.scene = new DC.Scene(this.cv); this.ro = new ResizeObserver(() => { const s = this.scene; s.resize(); s.dirty = true; if (this.fitted !== true && s.S) s.fit(this.o && this.o.whole); if (s.S) s.draw(); }); this.ro.observe(this.cv); if (!on.quiet) this.hands();
    let last = performance.now(), acc = 0; const go = now => { const dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt; if (acc > .03) { if (this.scene.S && !document.hidden) this.scene.frame(acc * this.pace, this.pace > 0); acc = 0; } this.af = requestAnimationFrame(go); }; this.pace = .3; this.af = requestAnimationFrame(go);
  }
  show(S, o) { this.o = o || {}; this.scene.resize(); this.scene.show(S); if (o && o.whole) this.scene.fit(o.whole); this.scene.draw(); }
  zoom(f) { this.fitted = true; this.scene.zoom(f); } fit() { this.fitted = false; this.scene.fit(); }
  hands() {
    const P = new Map(), el = this.cv, s = this.scene, at = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let moved = 0, held = false;
    el.addEventListener('pointerdown', e => { if (e.button) return; const p = at(e); P.set(e.pointerId, p); el.setPointerCapture(e.pointerId); if (P.size === 1) { moved = 0; held = !!(this.on.grab && this.on.grab(s.tile(...p), p)); } else held = false; });
    el.addEventListener('pointermove', e => {
      const p = at(e), q = P.get(e.pointerId); if (!q) { if (this.on.hover) this.on.hover(s.tile(...p), p); return; }
      const d = Math.hypot(p[0] - q[0], p[1] - q[1]); moved += d;
      if (P.size === 2) { const o = [...P].find(x => x[0] !== e.pointerId)[1], a = Math.hypot(q[0] - o[0], q[1] - o[1]), b = Math.hypot(p[0] - o[0], p[1] - o[1]); moved = 99; this.fitted = true; s.zoom(b / (a || 1), (p[0] + o[0]) / 2, (p[1] + o[1]) / 2); }
      else if (held) { if (moved > 5) this.on.drag(s.tile(...p), p); } else if (moved > 5) { this.fitted = true; s.pan(p[0] - q[0], p[1] - q[1]); }
      P.set(e.pointerId, p);
    });
    const up = e => { if (!P.has(e.pointerId)) return; const p = at(e); P.delete(e.pointerId); if (held) { held = false; if (moved > 5) return this.on.drop(); } if (moved <= 5 && e.type === 'pointerup' && this.on.tap) this.on.tap(s.tile(...p), p); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { if (this.on.hover) this.on.hover(null); });
    el.addEventListener('wheel', e => { e.preventDefault(); this.fitted = true; s.zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : .0016)), ...at(e)); }, { passive: false });
    el.addEventListener('keydown', e => { if (this.on.key && this.on.key(e)) return e.preventDefault(); const k = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (k) { this.fitted = true; s.pan(...k); e.preventDefault(); } else if (e.key === '+' || e.key === '=') this.zoom(1.25); else if (e.key === '-') this.zoom(.8); });
  }
  leave() { cancelAnimationFrame(this.af); this.ro.disconnect(); }
};
DC.zoomer = t => h('div.float.zoom', h('button', { 'aria-label': 'Zoom in', onclick: () => t.zoom(1.35) }, DC.icon('plus')), h('button', { 'aria-label': 'Zoom out', onclick: () => t.zoom(1 / 1.35) }, DC.icon('minus')), h('button', { 'aria-label': 'Show everything', onclick: () => t.home ? t.home() : t.fit() }, DC.icon('fit')));
})(globalThis.DC = globalThis.DC || {});
