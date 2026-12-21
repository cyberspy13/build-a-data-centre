// Placing the buildings on the plot, and checking the result like a careful engineer would.
(function (DC) {
const T2 = DC.TILE * DC.TILE;
// smallest rectangle with at least n tiles that is not too long
function shape(n, maxW, maxH) {
  let best = null;
  for (let h = 1; h <= maxH; h++) for (let w = h; w <= maxW; w++) {
    if (w * h < n || w / h > 2.6) continue;
    const s = w * h - n + (w / h - 1.5) ** 2 * .3; if (!best || s < best.s) best = { w, h, s };
  }
  return best || { w: maxW, h: maxH };
}

// The list of things that must stand on the plot for this design
DC.units = function (S) {
  const { client, region, kind, country } = DC.ctx(S), d = S.design, O = id => DC.option(d, id), [pw, ph] = S.plot.tiles, big = Math.max(pw, ph), small = Math.min(pw, ph), U = [];
  const add = (id, name, w, h, tall, text) => U.push({ id, name, w, h, tall, text });
  const eff = DC.efficiency(d, region, S.plot), load = client.mw * Math.min(1.6, eff.peak);       // MW that the generators must carry
  const spareK = { n: 1, n1: 0, n32: 1.5, '2n': 2 }[d.power], need = Math.ceil(load / 2.5), gens = d.power === 'n1' ? need + 1 : Math.ceil(need * spareK);
  // the hall
  const racks = Math.ceil(client.mw * 1000 / client.kw), white = racks * (client.kw >= 50 ? 5 : 3) * 2 + client.mw * 330, st = O('structure');
  if (kind === 'mine') add('hall', 'Entrance building', 3, 2, .45, 'Trucks, people and air go into the hill here. The data halls are behind it, in the rock.');
  else if (kind === 'sea') add('hall', 'Shore station', 2, 2, .4, 'The sea cable comes on land here. The capsules are out in the water.');
  else { const f = shape(Math.ceil(white * (st.area || 1) / st.floors / T2), big, small); add('hall', 'Data hall', f.w, f.h, .3 + .34 * st.floors, `${racks} racks, ${Math.round(white / 100) * 100} m² in total.`); }
  // power
  if (d.gens === 'none') add('gens', 'Battery field', 2, 2, .2, 'About 50 MWh of batteries instead of engines.');
  else { const n = Math.ceil(gens / 3); add('gens', `${gens} generators`, n >= 4 ? Math.ceil(n / 2) : n, n >= 4 ? 2 : 1, .28, `2.5 MW each. Together they can carry the whole site.`); }
  if (d.gens === 'diesel' || d.gens === 'hvo') add('fuel', 'Fuel tanks', 1, 1, .2, `${O('fuel').hours} hours of fuel, about ${Math.round(load * .25 * O('fuel').hours / 10) * 10} m³.`);
  add('station', 'Transformer station', (S.net && S.net.feeds === 2) || d.power === '2n' ? 3 : 2, 2, .3, 'High voltage comes in, medium voltage goes out.');
  if (country.rule && country.rule.id === 'onsite') add('plant', 'On-site power plant', 2, 2, .4, 'The law asks for your own power, so here it is.');
  // cooling
  const roof = kind !== 'mine' && st.floors > 1 ? .5 : 1, yard = { dx: 2, chiller: 4, tower: 2, fresh: 2, evap: 3, liquid: 4, bath: 3, sea: 1 }[d.cooling] * (client.mw > 7 ? 1 : .75) * roof, k = Math.max(1, Math.ceil(yard));
  add('cooling', { dx: 'Outdoor units', chiller: 'Chiller yard', tower: 'Cooling towers', fresh: 'Air intake', evap: 'Air coolers', liquid: 'Dry coolers', bath: 'Dry coolers', sea: 'Pump house' }[d.cooling], k >= 4 ? 2 : k, k >= 4 ? Math.ceil(k / 2) : 1, d.cooling === 'tower' ? .5 : .26, 'The heat leaves the site here.');
  add('tank', 'Water tanks', 1, 1, .34, d.cooling === 'tower' || d.cooling === 'evap' ? 'For cooling and for the fire brigade.' : 'For the fire brigade.');
  add('office', 'Office and gatehouse', kind === 'sea' ? 1 : 2, 1, .3, 'Everybody must pass here.');
  if (O('heat').reuse) add('heat', 'Heat station', 1, 1, .28, 'Heat pumps send warm water to the town.');
  if (O('energy').solar) add('solar', 'Solar field', 3, 3, .1, `About ${(3 * 3 * T2 / 10000 * 1.1).toFixed(1)} MW on a sunny day. The servers need ${client.mw} MW all day and all night.`);
  return U;
};
DC.size = (u, pos) => pos && pos.r ? [u.h, u.w] : [u.w, u.h];

// Checks the layout. Returns a list of findings; the bad ones cost uptime (minutes), money or safety points.
DC.checkLayout = function (S, units, layout) {
  units = units || DC.units(S); layout = layout || S.layout || {};
  const [W, H] = S.plot.tiles, grid = new Array(W * H).fill(0), out = [], at = {}, site = DC.makeSite(S), d = S.design;
  let missing = 0;
  units.forEach((u, i) => {
    const p = layout[u.id]; if (!p) { missing++; return; }
    const [w, h] = DC.size(u, p); at[u.id] = { x: p.x, y: p.y, w, h };
    for (let y = p.y; y < p.y + h; y++) for (let x = p.x; x < p.x + w; x++) if (x < 0 || y < 0 || x >= W || y >= H || grid[y * W + x]) missing++; else grid[y * W + x] = i + 1;
  });
  if (missing) return { ready: false, items: [{ ok: false, title: 'Not everything is placed yet' }], score: 0, minutes: 0, cost: 0 };
  const gap = (a, b) => Math.max(at[a].x - (at[b].x + at[b].w), at[b].x - (at[a].x + at[a].w), at[a].y - (at[b].y + at[b].h), at[b].y - (at[a].y + at[a].h));   // free tiles between two units
  // A failed check marks the buildings it is about. tag is the short word on their mark, why says for each one what is wrong and what to do.
  const add = (ok, title, text, minutes = 0, points = 0, cost = 0, tag = '', why = {}) => out.push({ ok, title, text, minutes: ok ? 0 : minutes, points: ok ? 0 : points, cost, units: ok ? [] : Object.keys(why), tag, why: ok ? {} : why });
  const name = id => units.find(u => u.id === id).name.replace(/^\d+ /, '').toLowerCase(), m = tiles => `${Math.round(tiles * DC.TILE)}\u00a0m`, hall = name('hall'), one = `Leave one free tile (${m(1)}) between.`;

  // trucks: flood fill from the gate over free tiles
  const gate = [site.gate.in[0] - site.plot.x, site.gate.in[1] - site.plot.y], seen = new Set(), stack = [];
  if (!grid[gate[1] * W + gate[0]]) stack.push(gate);
  while (stack.length) { const [x, y] = stack.pop(), k = y * W + x; if (x < 0 || y < 0 || x >= W || y >= H || grid[k] || seen.has(k)) continue; seen.add(k); stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  const reach = u => { const a = at[u.id]; for (let x = a.x; x < a.x + a.w; x++) if (seen.has((a.y - 1) * W + x) && a.y > 0 || seen.has((a.y + a.h) * W + x)) return true; for (let y = a.y; y < a.y + a.h; y++) if (a.x > 0 && seen.has(y * W + a.x - 1) || a.x + a.w < W && seen.has(y * W + a.x + a.w)) return true; return false; };
  const shut = units.filter(u => !reach(u));
  if (grid[gate[1] * W + gate[0]]) add(false, 'The gate is blocked', 'A building stands right behind the gate. Nobody can get in.', 25, 30, 0, 'in the way', { [units[grid[gate[1] * W + gate[0]] - 1].id]: 'Right behind the gate, so nobody can get in. Keep the tiles behind the gate free.' });
  else add(!shut.length, shut.length ? 'A fire truck cannot reach everything' : 'Fire trucks reach every building', shut.length ? 'No free path to: ' + shut.map(u => u.name.toLowerCase()).join(', ') + '. Leave free tiles between the buildings, so a truck can drive from the gate to each one.' : 'There is a free path from the gate to each building.', 10 * shut.length, 14 * Math.min(2, shut.length), 0, 'no way in', Object.fromEntries(shut.map(u => [u.id, 'A fire truck cannot drive here from the gate. Leave a lane of free tiles.'])));
  if (at.fuel) { const g = gap('fuel', 'hall'); add(g >= 1, g >= 1 ? `Fuel is away from the ${hall}` : `Fuel touches the ${hall}`, g >= 1 ? 'A fire at the tanks stays at the tanks.' : `Leave at least one free tile (${m(1)}) between the tanks and the ${hall}.`, 9, 15, 0, 'too close', { fuel: `Touches the ${hall}. ${one}`, hall: `Touches the fuel tanks. ${one}` }); }
  if (d.gens !== 'none' && d.cooling !== 'sea') { const g = gap('gens', 'cooling'); add(g >= 1, g >= 1 ? 'Coolers breathe clean air' : 'Generators blow hot air into the coolers', g >= 1 ? 'The hot exhaust goes somewhere else.' : 'In a blackout, the coolers would suck in hot exhaust gas. Leave one free tile between them.', 8, 13, 0, 'too close', { gens: `Touches the ${name('cooling')}, which would suck in the hot exhaust. ${one}`, cooling: `Touches the generators and would suck in their hot exhaust. ${one}` }); }
  // neighbours
  const homes = site.props.filter(p => p.type === 'house');
  if (homes.length && d.gens !== 'none') {
    const g = at.gens, gx = site.plot.x + g.x + g.w / 2, gy = site.plot.y + g.y + g.h / 2, near = Math.min(...homes.map(p => Math.hypot(p.x + .5 - gx, p.y + .5 - gy)));
    const limit = S.plot.near >= 2 ? 8 : 7; add(near >= limit, near >= limit ? 'Generators are far from the houses' : 'Generators are close to the houses', near >= limit ? `${m(near)} to the next bedroom.` : `Only ${m(near)} to the next bedroom. The monthly test run will be loud. ${m(limit)} is far enough.`, 0, 12, 0, 'too loud', { gens: `Only ${m(near)} from the next house. Move them to ${m(limit)} or more.` });
  }
  // water
  if (site.floodTiles.size) {
    const wet = ['hall', 'station', 'gens'].filter(id => { const a = at[id]; for (let y = a.y; y < a.y + a.h; y++) for (let x = a.x; x < a.x + a.w; x++) if (site.floodTiles.has((site.plot.y + y) * DC.SITE + site.plot.x + x)) return true; return false; });
    const safe = DC.option(d, 'flood').guard; add(!wet.length || !!safe, wet.length ? (safe ? 'Low ground, but behind flood walls' : 'Important machines stand on low ground') : 'Important machines stand on high ground', wet.length ? (safe ? 'The flood design protects them.' : 'These tiles go under water in a big flood. Move the hall, transformers and generators, or choose the flood design.') : 'The river can come. They stay dry.', 12 * wet.length * S.plot.flood, 9 * wet.length, 0, 'low ground', Object.fromEntries(wet.map(id => [id, 'Stands on ground that floods. Choose higher tiles, or the flood design.'])));
  }
  // security: some distance between the hall and the street
  const a = at.hall, edge = Math.min(a.x, a.y, W - a.x - a.w, H - a.y - a.h), strict = DC.clientById[S.client].wishes.some(w => w.id === 'security');
  if (S.plot.kind !== 'mine' && S.plot.kind !== 'sea') add(edge >= 1, edge >= 1 ? 'The hall keeps its distance from the fence' : 'The hall touches the fence', edge >= 1 ? 'Nobody can park a van against the wall.' : 'Anybody could stop a van right next to your servers.', strict ? 6 : 2, strict ? 14 : 7, 0, 'at the fence', { hall: `Touches the fence. Leave one free tile (${m(1)}) between.` });
  // cables and pipes: the transformers, the generators and the coolers may each stand one free tile from the hall. Every tile more costs thick copper or long pipes
  const lv = DC.priceLevel(S), far = id => Math.max(0, gap('hall', id)), copper = Math.max(0, far('station') + far('gens') - 2), pipes = Math.max(0, far('cooling') - 1), cost = (copper * .16 + pipes * .1) * lv, ok = copper + pipes <= 3;
  const long = ['station', 'gens', 'cooling'].filter(id => far(id) > 1).sort((x, y) => far(y) - far(x));     // never empty when the check fails
  add(ok, ok ? 'Short cables and pipes' : 'Long cables and pipes', ok ? 'Little copper, little loss.' : `Far from the ${hall}: ${long.map(id => `${name(id)} ${m(far(id))}`).join(', ')}. Thick copper and long pipes cost about $${cost.toFixed(1)}M extra. One free tile (${m(1)}) from the ${hall} is enough.`, 0, Math.min(14, (copper + pipes) * 1.6), cost, 'too far', Object.fromEntries(long.map(id => [id, `${m(far(id))} from the ${hall}. One free tile (${m(1)}) is enough.`])));
  const minutes = out.reduce((s, i) => s + i.minutes, 0), score = Math.max(0, Math.round(100 - out.reduce((s, i) => s + i.points, 0)));
  return { ready: true, items: out, score, minutes, cost, roads: seen };
};

// Finds a decent layout by trying many, then improving the best one step by step.
// stop = good enough: Rivet stops at a decent sketch, so that the player can still improve it.
DC.autoLayout = function (S, effort = 1, stop = 99) {
  const units = DC.units(S), [W, H] = S.plot.tiles, rng = DC.rng(S.plot.seed + 7), order = units.slice().sort((a, b) => b.w * b.h - a.w * a.h);
  const free = (lay, u, p) => {
    const [w, h] = DC.size(u, p); if (p.x < 0 || p.y < 0 || p.x + w > W || p.y + h > H) return false;
    for (const v of units) { const q = lay[v.id]; if (v === u || !q) continue; const [a, b] = DC.size(v, q); if (p.x < q.x + a && q.x < p.x + w && p.y < q.y + b && q.y < p.y + h) return false; }
    return true;
  };
  const random = u => { const r = u.w !== u.h && rng.chance(.5) ? 1 : 0, [w, h] = DC.size(u, { r }); return { x: rng.int(0, Math.max(0, W - w)), y: rng.int(0, Math.max(0, H - h)), r }; };
  const rate = lay => { const c = DC.checkLayout(S, units, lay); return c.ready ? c.score - c.cost * 2 - c.minutes * .1 : -1e3; };
  let best = null, top = -1e9;
  for (let k = 0; k < 46 * effort && top < stop; k++) {
    const lay = {}; let ok = true;
    for (const u of order) { let p = null; for (let i = 0; i < 70 && !p; i++) { const q = random(u); if (free(lay, u, q)) p = q; } if (!p) { ok = false; break; } lay[u.id] = p; }
    if (!ok) continue;
    let s = rate(lay);
    for (let i = 0, still = 0; i < 150 && still < 60 && s < stop; i++, still++) {
      const u = rng.pick(units), old = lay[u.id], p = random(u); if (!free(lay, u, p)) continue;
      lay[u.id] = p; const n = rate(lay); if (n > s) { s = n; still = 0; } else lay[u.id] = old;
    }
    if (s > top) { top = s; best = lay; }
  }
  return best;
};
})(globalThis.DC = globalThis.DC || {});
