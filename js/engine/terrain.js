// The site: a 30 x 30 tile map around the plot, and the cheapest routes across it.
// Tile codes:  . ground   f forest   F field   w water   m marsh   r rock   h house   i industry   R main road
//              S grid station   p our plot   b beach   M mountain
(function (DC) {
const N = DC.SITE = 30;
const idx = (x, y) => y * N + x, inside = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

// smooth random field, used for forests and hills
function noise(rng, cell) {
  const g = Array.from({ length: 400 }, () => rng.next()), s = t => t * t * (3 - 2 * t), at = (i, j) => g[(i * 17 + j * 31 + 400) % 400];
  return (x, y) => {
    const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), a = s(u - i), b = s(v - j);
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

const cache = {};
DC.makeSite = function (S) {
  const key = S.plot.seed + S.plot.id + S.client;
  if (cache.key === key) return cache.site;
  let site; for (let k = 0; k < 40; k++) { site = build(S, S.plot.seed + k * 7919); if (Object.values(site.base).every(n => n > 1)) break; }   // try again if houses or rocks close a way
  cache.key = key; cache.site = site;
  return site;
};
function build(S, seed) {
  const plot = S.plot, region = DC.regionById[S.region];
  const rng = DC.rng(seed), t = new Array(N * N).fill('.'), [pw, ph] = plot.tiles, biome = region.biome, kind = plot.kind;
  const px = Math.floor((N - pw) / 2) + rng.int(-1, 1) - (kind === 'sea' ? 1 : 0), py = Math.floor((N - ph) / 2) + rng.int(-1, 1) + (kind === 'mine' ? 2 : 0);
  const onPlot = (x, y) => x >= px && y >= py && x < px + pw && y < py + ph;
  const gap = (x, y) => Math.max(px - x, x - (px + pw - 1), py - y, y - (py + ph - 1), 0);   // tiles between here and the plot
  const props = [], get = (x, y) => inside(x, y) ? t[idx(x, y)] : '#';
  const set = (x, y, c) => { if (inside(x, y) && !onPlot(x, y)) t[idx(x, y)] = c; };
  for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) t[idx(x, y)] = 'p';

  // nature
  const trees = noise(rng, 5), hills = noise(rng, 6);
  const wood = { green: .6, forest: .42, tropic: .48, savanna: .74, desert: .95, lava: .97 }[biome], stone = { green: .86, forest: .72, tropic: .9, savanna: .8, desert: .62, lava: .5 }[biome];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (gap(x, y) < 2) continue;
    if (trees(x, y) > wood) set(x, y, 'f'); else if (hills(x, y) > stone) set(x, y, 'r');
  }
  if (kind === 'farm' && biome !== 'desert' && biome !== 'lava') for (let k = 0; k < 5; k++) {
    const w = rng.int(4, 7), h = rng.int(4, 7), x0 = rng.int(0, N - w), y0 = rng.int(0, N - h);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (get(x, y) === '.' || (get(x, y) === 'f' && rng.chance(.6))) set(x, y, 'F');
  }

  // sea, mountain or river
  const coast = px + pw + 1, capsules = [];
  if (kind === 'sea') {
    const wave = noise(rng, 4);
    for (let y = 0; y < N; y++) {
      const c = Math.round(coast + wave(y, 3) * 2.4 - .6);
      for (let x = 0; x < N; x++) if (x > c) set(x, y, 'w'); else if (x === c || x === c - 1) set(x, y, 'b');
    }
    const count = Math.ceil(DC.clientById[S.client].mw / 1.5);
    for (let k = 0; k < count; k++) capsules.push({ x: Math.min(N - 2.4, coast + 5 + (k % 2) * 2.8), y: py - 1 + Math.floor(k / 2) * 2.4 });
  } else if (kind === 'mine') {
    const rough = noise(rng, 3);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (y < py - 1 + rough(x, 2) * 2 - Math.abs(x - px - pw / 2) * .16) set(x, y, 'M');
    for (let x = Math.max(0, px - 1); x <= Math.min(N - 1, px + pw); x++) for (let y = 0; y < py; y++) set(x, y, 'M');
  }
  const river = kind !== 'sea' && biome !== 'desert' && (plot.flood > 0 || (kind === 'mine' && plot.cold != null) || rng.chance(.5));
  let wetSide = 0;
  if (river) {
    const near = plot.flood === 2 ? 2 : plot.flood === 1 ? 4 : 7, limit = plot.flood === 2 ? 2 : 3, wide = kind === 'mine' ? 3 : 2;
    wetSide = kind !== 'mine' && rng.chance(.5) && py - near >= 2 ? -1 : 1;
    let c = wetSide < 0 ? py - near : Math.min(N - 2, py + ph - 1 + near);
    for (let x = 0; x < N; x++) {
      if (rng.chance(.3)) c += rng.int(-1, 1);
      c = wetSide < 0 ? Math.min(py - limit, Math.max(1, c)) : Math.max(py + ph - 1 + limit, Math.min(N - 2, c));
      for (let k = 0; k < wide; k++) set(x, c + (wetSide < 0 ? -k : k), 'w');
      for (const k of [-1, wide]) { const y = c + (wetSide < 0 ? -k : k); if (get(x, y) !== 'w' && gap(x, y) > 0 && rng.chance(plot.flood ? .55 : .25)) set(x, y, 'm'); }
    }
  }

  // the main road runs along one side of the plot
  const far = { park: 3, ready: 4, farm: 8, brown: 4, mine: 7, sea: 6 }[kind], left = kind === 'sea' || rng.chance(.5);
  const rx = left ? Math.max(1, px - far) : Math.min(N - 2, px + pw - 1 + far);
  for (let y = 0; y < N; y++) t[idx(rx, y)] = 'R';

  // big things: grid stations, neighbours, houses
  const clear = (x, y, w, h, g) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (!inside(i, j) || !'.fFr'.includes(get(i, j)) || gap(i, j) < g) return false;
    return true;
  };
  const place = (w, h, want, tries = 400, g = 3) => {       // choose the free spot that is best for "want"
    let best = null, score = -1e9;
    for (let k = 0; k < tries; k++) {
      const x = rng.int(1, N - w - 1), y = rng.int(1, N - h - 1); if (!clear(x, y, w, h, g)) continue;
      const s = want(x + w / 2, y + h / 2); if (s > score) { score = s; best = [x, y]; }
    }
    return best;
  };
  const cx = px + pw / 2, cy = py + ph / 2, dist = (x, y, a, b) => Math.hypot(x - a, y - b);
  const fill = (p, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) t[idx(p[0] + i, p[1] + j)] = c; };
  const reach = { park: 8, ready: 7, farm: 13, brown: 6, mine: 11, sea: 10 }[kind];
  const wanted = (x, y) => -Math.abs(gap(Math.round(x), Math.round(y)) - reach * .7) + rng.next();
  const sA = place(2, 2, wanted) || place(2, 2, wanted, 4000, 2) || [1, 1]; fill(sA, 2, 2, 'S');
  let sB = null;
  if (plot.feeds === 2) { sB = place(2, 2, (x, y) => dist(x, y, sA[0], sA[1]) * .8 + wanted(x, y)); if (sB) fill(sB, 2, 2, 'S'); }
  if (kind === 'brown') {
    const a = place(4, 4, (x, y) => -dist(x, y, cx, cy) + rng.next());
    if (a) { fill(a, 4, 4, 'i'); props.push({ type: 'oldplant', x: a[0], y: a[1], w: 4, d: 4 }); }
  }
  if (kind === 'park' || kind === 'ready' || kind === 'brown') for (let k = 0; k < (kind === 'park' ? 6 : 3); k++) {
    const w = rng.int(2, 4), h = rng.int(2, 3), a = place(w, h, (x, y) => -Math.abs(x - rx) * .6 - dist(x, y, cx, cy) * .2 + rng.range(0, 3), 160);
    if (a) { fill(a, w, h, 'i'); props.push({ type: 'shed', x: a[0], y: a[1], w, d: h, v: rng.int(0, 2) }); }
  }
  const homes = [3, 7, 14][Math.min(2, plot.near)], hg = [9, 6, 4][Math.min(2, plot.near)];
  const vill = place(5, 5, (x, y) => -Math.abs(gap(Math.round(x), Math.round(y)) - hg) + rng.next(), 300, 3);
  if (vill) for (let k = 0, made = 0; k < 120 && made < homes; k++) {
    const x = vill[0] + rng.int(-1, 5), y = vill[1] + rng.int(-1, 5);
    if (inside(x, y) && '.fF'.includes(get(x, y)) && gap(x, y) >= Math.max(3, hg - 2)) { t[idx(x, y)] = 'h'; made++; props.push({ type: 'house', x, y, v: rng.int(0, 3), r: rng.int(0, 1) }); }
  }

  // where the pipes and cables start, and where they enter the plot
  const gateY = Math.max(py + 1, Math.min(py + ph - 2, Math.round(cy) + rng.int(-1, 1)));
  const gate = { x: left ? px - 1 : px + pw, y: gateY, in: [left ? px : px + pw - 1, gateY] };
  const doors = [];                                         // all tiles that touch the fence from outside
  for (let x = px; x < px + pw; x++) doors.push([x, py - 1, x, py], [x, py + ph, x, py + ph - 1]);
  for (let y = py; y < py + ph; y++) doors.push([px - 1, y, px, y], [px + pw, y, px + pw - 1, y]);
  const used = [[gate.x, gate.y]];
  const door = (from, awayFrom) => {
    let best = null, s = 1e9;
    for (const d of doors) {
      if (!inside(d[0], d[1]) || 'MwihS'.includes(get(d[0], d[1])) || used.some(u => Math.abs(u[0] - d[0]) + Math.abs(u[1] - d[1]) < 2)) continue;
      const v = dist(d[0], d[1], from[0], from[1]) - (awayFrom ? 1.2 * dist(d[0], d[1], awayFrom.x, awayFrom.y) : 0); if (v < s) { s = v; best = d; }
    }
    best = best || [gate.x, gate.y, ...gate.in]; used.push([best[0], best[1]]);
    return { x: best[0], y: best[1], in: [best[2], best[3]] };
  };
  const taken = new Set();                                  // start points never share a tile
  const beside = (p, w, to) => {                            // free tile next to a w x w block, closest to the plot
    let best = null, s = 1e9;
    for (let k = -1; k <= w; k++) for (const [x, y] of [[p[0] + k, p[1] - 1], [p[0] + k, p[1] + w], [p[0] - 1, p[1] + k], [p[0] + w, p[1] + k]]) {
      if (!inside(x, y) || !'.fFrmRb'.includes(get(x, y)) || taken.has(idx(x, y))) continue;
      const v = dist(x, y, to[0], to[1]); if (v < s) { s = v; best = [x, y]; }
    }
    best = best || [p[0], p[1]]; taken.add(idx(best[0], best[1]));
    return best;
  };
  const node = (p, type) => { props.push({ type, x: p[0], y: p[1] }); taken.add(idx(p[0], p[1])); return p; };
  const open = (x, y) => inside(x, y) && '.fFrb'.includes(get(x, y)) && gap(x, y) > 1 && !taken.has(idx(x, y));
  const side = left ? 1 : -1, nodes = {}, entry = { road: gate };
  const along = want => { for (let k = 0; k < N; k++) for (const s of [side, -side]) for (const y of [want + k, want - k]) if (open(rx + s, y)) return [rx + s, y]; return [rx, Math.max(0, Math.min(N - 1, want))]; };
  nodes.road = [rx, gateY];
  nodes.powerA = beside(sA, 2, [cx, cy]); entry.powerA = door(nodes.powerA);
  if (sB) { nodes.powerB = beside(sB, 2, [cx, cy]); entry.powerB = door(nodes.powerB, entry.powerA); }
  const up = rng.chance(.5), fa = along(up ? 3 : N - 4);
  nodes.fibreA = node(fa, 'cabinet'); entry.fibreA = door(nodes.fibreA);
  const across = kind === 'sea' ? null : place(1, 1, (x, y) => dist(x, y, fa[0], fa[1]) + gap(Math.round(x), Math.round(y)) * .5 + (left ? x : N - x) * .6, 300);
  nodes.fibreB = node(across && !taken.has(idx(across[0], across[1])) ? across : along(up ? N - 4 : 3), 'cabinet'); entry.fibreB = door(nodes.fibreB, entry.fibreA);
  nodes.water = node(along(up ? N - 8 : 7), 'valve'); entry.water = door(nodes.water);
  if (kind === 'mine') props.push({ type: 'portal', x: px + Math.floor(pw / 2) - 1, y: py - 1 });

  // trees and stones, only for decoration
  const treeKind = { green: ['round', 'round', 'pine'], forest: ['pine', 'pine', 'round'], savanna: ['flat', 'bush'], desert: ['cactus', 'bush'], tropic: ['palm', 'round', 'palm'], lava: ['bush'] }[biome];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const c = get(x, y); if (taken.has(idx(x, y))) continue;
    const n = c === 'f' ? rng.int(2, 3) : c === '.' && gap(x, y) > 1 && rng.chance(biome === 'desert' ? .03 : .06) ? 1 : 0;
    for (let k = 0; k < n; k++) props.push({ type: 'tree', x: x + .15 + (k * .37 + rng.range(0, .25)) % .75, y: y + .15 + rng.range(0, .7), tx: x, ty: y, s: rng.range(.75, 1.2), v: rng.pick(treeKind) });
    if (c === 'r') for (let k = rng.int(1, 2); k > 0; k--) props.push({ type: 'rock', x: x + rng.range(.2, .8), y: y + rng.range(.2, .8), tx: x, ty: y, s: rng.range(.7, 1.3) });
  }

  // tiles of the plot that go under water in a bad flood
  const floodTiles = new Set();
  if (plot.flood && river) for (let y = py; y < py + ph; y++) for (let x = px; x < px + pw; x++) { const d = wetSide < 0 ? y - py : py + ph - 1 - y; if (d < (plot.flood === 2 ? 3 : 2)) floodTiles.add(idx(x, y)); }

  const site = { N, t, plot: { x: px, y: py, w: pw, h: ph }, gate, rx, left, nodes, entry, props, stations: [sA, sB].filter(Boolean), capsules, coast, floodTiles, biome, kind, base: {} };
  // the natural route of every service. Its length on the map stands for the real distance in kilometres.
  for (const u of Object.keys(nodes)) { const p = DC.findRoute(site, u, []); site.base[u] = p ? p.length : 0; }
  return site;
}

// --------------------------------------------------------------- routes
//   perKm and fixed = US$ million        weeks = weeks per km on easy ground
const road = { name: 'Access road', km: 'road', how: {
  asphalt: { name: 'Heavy road', text: 'Asphalt on a deep stone base. Carries a 60-tonne transformer in any weather.', perKm: 2.1, fixed: .25, weeks: 1.5 },
  gravel: { name: 'Gravel track', text: 'Cheap and quick. Turns to soup when it rains, and no heavy transport may use it.', perKm: .4, fixed: .1, weeks: .7 } } };
const power = { name: 'Power line A', km: 'power', how: {
  over: { name: 'Overhead line', text: 'Steel pylons. Quick and cheap, but storms and neighbours do not like them.', perKm: .95, fixed: .5, weeks: 1 },
  under: { name: 'Buried cable', text: 'About four times the price of pylons. Nobody sees it, and no storm can break it.', perKm: 3.9, fixed: .6, weeks: 1.8 } } };
const fibre = { name: 'Fibre route A', km: 'fibre', how: { duct: { name: 'Fibre in the ground', text: 'A narrow trench, with empty pipes for later.', perKm: .11, fixed: .15, weeks: .6 } } };
const water = { name: 'Water pipe', km: 'water', how: { pipe: { name: 'Water main', text: 'For people, for fire fighting and maybe for cooling.', perKm: .5, fixed: .2, weeks: .9 } } };
DC.services = { road, powerA: power, powerB: { ...power, name: 'Power line B' }, fibreA: fibre, fibreB: { ...fibre, name: 'Fibre route B' }, water };

// how much harder each kind of ground is, compared with a flat field
const HARD = {
  road: { '.': 1, F: 1, b: 1.3, f: 1.5, r: 2.6, m: 2.6, w: 4.5, R: .02 },
  over: { '.': 1, F: 1, b: 1.1, f: 1.6, r: 1.35, m: 1.6, w: 1.5, R: 1.1 },
  under: { '.': 1, F: 1, b: 1.1, f: 1.35, r: 2.6, m: 1.8, w: 3, R: 1.2 },
};
const table = (u, how) => u === 'road' ? HARD.road : how === 'over' ? HARD.over : HARD.under;
const STEP = [[1, 0], [-1, 0], [0, 1], [0, -1]];
DC.canPass = (site, x, y) => inside(x, y) && !'phiSM'.includes(site.t[idx(x, y)]);

// cheapest path from the start of a service to the plot, through the points the player clicked
DC.findRoute = function (site, u, via, how) {
  const hard = table(u, how || Object.keys(DC.services[u].how)[0]), a = site.nodes[u], z = site.entry[u];
  if (!a || !z) return null;
  const stops = [a, ...(via || []), [z.x, z.y]], whole = [];
  for (let i = 1; i < stops.length; i++) {
    const leg = search(site, hard, stops[i - 1], stops[i]); if (!leg) return null;
    whole.push(...(i > 1 ? leg.slice(1) : leg));
  }
  // remove loops, then remove the part that already is the main road
  const seen = new Map(), path = [];
  for (const p of whole) {
    const k = idx(p[0], p[1]);
    if (seen.has(k)) { for (const q of path.splice(seen.get(k) + 1)) seen.delete(idx(q[0], q[1])); continue; }
    seen.set(k, path.length); path.push(p);
  }
  if (u === 'road') { let last = 0; path.forEach((p, i) => { if (site.t[idx(p[0], p[1])] === 'R') last = i; }); path.splice(0, last); }
  return path;
};
function search(site, hard, a, z) {
  const cost = new Float64Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), goal = idx(z[0], z[1]), heap = [[0, idx(a[0], a[1])]];
  cost[heap[0][1]] = 0;
  while (heap.length) {
    let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i;
    const [c0, k] = heap.splice(m, 1)[0]; if (k === goal) break;
    if (c0 > cost[k] + 2) continue;
    const x = k % N, y = (k - x) / N, p = from[k], dx0 = p < 0 ? 0 : x - p % N, dy0 = p < 0 ? 0 : y - Math.floor(p / N);
    for (const [dx, dy] of STEP) {
      const nx = x + dx, ny = y + dy; if (!DC.canPass(site, nx, ny)) continue;
      const n = idx(nx, ny), turn = p >= 0 && (dx !== dx0 || dy !== dy0) ? .12 : 0;      // fewer corners look better and cost less
      const c = cost[k] + (hard[site.t[n]] || 1) + turn;
      if (c < cost[n] - 1e-9) { cost[n] = c; from[n] = k; heap.push([c + (Math.abs(nx - z[0]) + Math.abs(ny - z[1])) * .02, n]); }
    }
  }
  if (cost[goal] === Infinity) return null;
  const out = []; for (let k = goal; k >= 0; k = from[k]) out.push([k % N, Math.floor(k / N)]);
  return out.reverse();
}

// price, time and side effects of a route
DC.routeInfo = function (S, u, how, path) {
  const site = DC.makeSite(S), sv = DC.services[u], o = sv.how[how], hard = table(u, how), per = S.plot.km[sv.km] / Math.max(1, site.base[u]), spot = Math.min(per, .25);
  let work = 0, bridges = 0, nature = 0, homes = 0, wet = false;
  for (const [x, y] of path) {
    const c = site.t[idx(x, y)], h = hard[c] || 1;
    work += h <= 1 ? per * h : per + (h - 1) * spot;                // a river or a rock is a local problem, however long the route is
    if (c === 'w' && !wet) bridges++;
    wet = c === 'w';
    if (c === 'f' || c === 'm') nature++;
    if (how === 'over' && STEP.some(([a, b]) => inside(x + a, y + b) && site.t[idx(x + a, y + b)] === 'h')) homes++;
  }
  const start = u === 'road' ? 3 : u.startsWith('power') ? 7 : 2;
  return { km: per * path.length, cost: (o.fixed + work * o.perKm) * DC.priceLevel(S), weeks: Math.max(2, Math.round(start + work * o.weeks)), bridges, nature, homes };
};
// how much of route B runs next to route A (0 = never, 1 = always)
DC.sharedPart = function (a, b) {
  if (!a || !b || b.length < 4) return 0;
  const mid = b.slice(1, -1); let s = 0;
  for (const [x, y] of mid) { const d = Math.min(...a.map(p => Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)))); s += d === 0 ? 1 : d === 1 ? .5 : 0; }
  return s / mid.length;
};
})(globalThis.DC = globalThis.DC || {});
