// Map geometry: the same projection the map builder used, plus point-in-region tests.
(function (DC) {
const rad = Math.PI / 180;

// longitude / latitude -> map units of one country (Lambert azimuthal equal-area)
DC.project = function (map, lon, lat) {
  const [lon0, lat0, k, tx, ty] = map.p;
  const s0 = Math.sin(lat0 * rad), c0 = Math.cos(lat0 * rad), dl = (lon - lon0) * rad;
  const s = Math.sin(lat * rad), c = Math.cos(lat * rad);
  const q = Math.sqrt(2 / (1 + s0 * s + c0 * c * Math.cos(dl)));
  return [q * c * Math.sin(dl) * k + tx, -q * (c0 * s - s0 * c * Math.cos(dl)) * k + ty];
};

// longitude / latitude -> world map units (Equal Earth)
DC.projectWorld = function (map, lon, lat) {
  const t = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * rad)), t2 = t * t, t6 = t2 * t2 * t2;
  const x = 2 * Math.sqrt(3) * lon * rad * Math.cos(t) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 + 3 * -0.081106 * t2 + 1.340264));
  const y = -t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264);
  const k = map.w / (2 * 2.7066);
  return [(x + 2.7066) * k, (y + 1.3173) * k];
};

// compact path -> list of rings
const cache = new Map();
DC.rings = function (d) {
  if (cache.has(d)) return cache.get(d);
  const rings = [];
  for (const part of d.split('z')) {
    if (!part) continue;
    const n = part.match(/-?\d+/g).map(Number), ring = [[n[0], n[1]]];
    let x = n[0], y = n[1];
    for (let i = 2; i < n.length; i += 2) ring.push([x += n[i], y += n[i + 1]]);
    rings.push(ring);
  }
  cache.set(d, rings);
  return rings;
};
DC.inPath = function (d, x, y) {
  let hit = false;
  for (const r of DC.rings(d)) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
DC.pathBox = function (d) {
  let a = Infinity, b = Infinity, c = -Infinity, e = -Infinity;
  for (const r of DC.rings(d)) for (const [x, y] of r) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; }
  return { x: a, y: b, w: c - a, h: e - b };
};
// distance from a point to the nearest border line of a path
DC.pathDistance = function (d, x, y) {
  let best = Infinity;
  for (const r of DC.rings(d)) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], dx = r[i][0] - ax, dy = r[i][1] - ay, l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};
})(globalThis.DC = globalThis.DC || {});
