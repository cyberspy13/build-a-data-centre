// Builds js/data/maps.js from Natural Earth (public domain) data.
//
// You only need this if you want to add a country or change how regions are grouped.
// The game itself just loads the generated file.
//
//   node tools/build-maps.mjs <folder with Natural Earth geojson> <path to mapshaper bin> [work folder]
//
// Needs: ne_10m_admin_1_states_provinces_lakes, ne_10m_admin_1_states_provinces,
//        ne_50m_admin_0_countries, ne_110m_admin_0_countries  (all .geojson)

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [, , NE, MAPSHAPER, WORK = path.join(os.tmpdir(), 'dc-maps')] = process.argv;
if (!NE || !MAPSHAPER) { console.error('usage: node tools/build-maps.mjs <natural earth folder> <mapshaper bin> [work folder]'); process.exit(1); }
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'js', 'data', 'maps.js');
const SIZE = 2000;   // longest side of every country map, in map units
const PAD = 90;      // empty border around the country

// ---------------------------------------------------------------- region groups
// region id -> list of first-level units, or {by: value} to match Natural Earth's "region" field
//   take    units that Natural Earth files under another country, but that belong to this one by the
//           internationally recognised borders. They move to this country on every map.
//   closed  units drawn as part of the country, but with no land for sale (occupied, front line or border zone)
const G = {
  us: { a3: 'USA', regions: {
    'us-va': 'Virginia|Maryland|District of Columbia|Delaware|West Virginia',
    'us-ne': 'Pennsylvania|New Jersey|New York|Connecticut|Rhode Island|Massachusetts|Vermont|New Hampshire|Maine',
    'us-se': 'Georgia|North Carolina|South Carolina|Florida|Alabama|Mississippi|Tennessee|Kentucky',
    'us-mw': 'Ohio|Indiana|Illinois|Michigan|Wisconsin|Minnesota',
    'us-pl': 'Iowa|Missouri|Kansas|Nebraska|North Dakota|South Dakota',
    'us-tx': 'Texas|Oklahoma|Louisiana|Arkansas',
    'us-sw': 'Arizona|Nevada|New Mexico|Utah',
    'us-ca': 'California',
    'us-nw': 'Oregon|Washington|Idaho',
    'us-mt': 'Colorado|Wyoming|Montana' } },
  ca: { a3: 'CAN', fit: [-139, 41.5, -52, 61], regions: {
    'ca-qc': 'Québec', 'ca-on': 'Ontario', 'ca-ab': 'Alberta|Saskatchewan|Manitoba', 'ca-bc': 'British Columbia',
    'ca-at': 'New Brunswick|Nova Scotia|Prince Edward Island|Newfoundland and Labrador',
    'ca-no': 'Yukon|Northwest Territories|Nunavut' } },
  br: { a3: 'BRA', regions: {
    'br-sp': 'São Paulo', 'br-rj': 'Rio de Janeiro|Minas Gerais|Espírito Santo', 'br-so': 'Paraná|Santa Catarina|Rio Grande do Sul',
    'br-ne': 'Ceará|Rio Grande do Norte|Paraíba|Pernambuco|Alagoas|Sergipe|Bahia|Piauí|Maranhão',
    'br-co': 'Distrito Federal|Goiás|Mato Grosso|Mato Grosso do Sul|Tocantins',
    'br-am': 'Amazonas|Pará|Acre|Rondônia|Roraima|Amapá' } },
  ie: { a3: 'IRL', regions: {
    'ie-du': 'Dublin|Dún Laoghaire–Rathdown|Fingal|South Dublin', 'ie-me': 'Kildare|Meath|Wicklow|Louth',
    'ie-mi': 'Laoighis|Longford|Offaly|Westmeath', 'ie-co': 'Cork|Kerry|Waterford|Wexford|Kilkenny|Carlow|South Tipperary',
    'ie-mw': 'Clare|Limerick|North Tipperary', 'ie-we': 'Galway|Mayo|Roscommon|Sligo|Leitrim|Donegal|Cavan|Monaghan' } },
  gb: { a3: 'GBR', regions: {
    'gb-lo': { by: 'Greater London', also: 'Slough|Royal Borough of Windsor and Maidenhead|Reading|Wokingham|Bracknell Forest|Buckinghamshire|Hertfordshire' },
    'gb-se': { by: 'South East|East' }, 'gb-wa': { by: 'South West|East Wales|West Wales and the Valleys' },
    'gb-mi': { by: 'East Midlands|West Midlands' }, 'gb-no': { by: 'North West|North East|Yorkshire and the Humber' },
    'gb-sc': { by: 'North Eastern|Eastern|South Western|Highlands and Islands' }, 'gb-ni': { by: 'Northern Ireland' } } },
  de: { a3: 'DEU', regions: {
    'de-fr': 'Hessen', 'de-by': 'Bayern|Baden-Württemberg', 'de-nw': 'Nordrhein-Westfalen|Rheinland-Pfalz|Saarland',
    'de-be': 'Berlin|Brandenburg', 'de-no': 'Schleswig-Holstein|Hamburg|Bremen|Niedersachsen|Mecklenburg-Vorpommern',
    'de-ea': 'Sachsen|Thüringen|Sachsen-Anhalt' } },
  no: { a3: 'NOR', fit: [4.2, 57.8, 31.3, 71.3], regions: {
    'no-os': 'Oslo|Akershus|Buskerud|Vestfold|Østfold', 'no-in': 'Hedmark|Oppland', 'no-so': 'Telemark|Aust-Agder|Vest-Agder|Rogaland',
    'no-we': 'Hordaland|Sogn og Fjordane|Møre og Romsdal', 'no-mi': 'Sør-Trøndelag|Nord-Trøndelag', 'no-no': 'Nordland|Troms|Finnmark' } },
  is: { a3: 'ISL', regions: {
    'is-re': 'Höfuðborgarsvæði|Reykjavík|Suðurnes', 'is-we': 'Vesturland|Vestfirðir', 'is-no': 'Norðurland eystra|Norðurland vestra',
    'is-ea': 'Austurland', 'is-su': 'Suðurland' } },
  ro: { a3: 'ROU', regions: {
    'ro-bu': 'Bucharest|Ilfov', 'ro-mu': 'Prahova|Dâmbovita|Ialomita|Calarasi|Giurgiu|Teleorman|Arges|Buzau|Braila',
    'ro-ol': 'Dolj|Olt|Vâlcea|Gorj|Mehedinti', 'ro-ba': 'Timis|Arad|Caras-Severin|Bihor',
    'ro-tr': 'Cluj|Alba|Sibiu|Mures|Brasov|Covasna|Harghita|Bistrita-Nasaud|Salaj|Hunedoara|Satu Mare|Maramures',
    'ro-mo': 'Iasi|Vaslui|Bacau|Neamt|Suceava|Botosani|Galati|Vrancea', 'ro-do': 'Constanta|Tulcea' } },
  ae: { a3: 'ARE', regions: {
    'ae-ad': 'Abu Dhabi', 'ae-du': 'Dubay', 'ae-no': 'Sharjah|Ajman|Umm Al Qaywayn|Ras Al Khaymah|Neutral Zone', 'ae-fu': 'Fujayrah' } },
  in: { a3: 'IND', regions: {
    'in-mh': 'Maharashtra|Goa', 'in-gj': 'Gujarat|Rajasthan|Dadra and Nagar Haveli and Daman and Diu',
    'in-dl': 'Delhi|Haryana|Uttar Pradesh|Punjab|Chandigarh|Uttarakhand|Himachal Pradesh|Jammu and Kashmir|Ladakh',
    'in-tn': 'Tamil Nadu|Puducherry|Kerala', 'in-ka': 'Karnataka', 'in-ap': 'Telangana|Andhra Pradesh',
    'in-ea': 'West Bengal|Odisha|Bihar|Jharkhand|Chhattisgarh|Madhya Pradesh|Sikkim|Assam|Arunachal Pradesh|Nagaland|Manipur|Mizoram|Tripura|Meghalaya' } },
  sg: { a3: 'SGP', context10m: ['MYS', 'IDN'], regions: {
    'sg-we': 'South West', 'sg-nw': 'North West', 'sg-ce': 'Central Singapore', 'sg-ne': 'North East', 'sg-se': 'South East' } },
  jp: { a3: 'JPN', regions: {
    'jp-ho': 'Hokkaidō', 'jp-to': 'Akita|Aomori|Fukushima|Iwate|Miyagi|Yamagata', 'jp-ka': 'Chiba|Gunma|Ibaraki|Kanagawa|Saitama|Tochigi|Tokyo',
    'jp-ch': 'Aichi|Fukui|Gifu|Ishikawa|Nagano|Niigata|Shizuoka|Toyama|Yamanashi', 'jp-ki': 'Hyōgo|Kyōto|Mie|Nara|Shiga|Wakayama|Ōsaka',
    'jp-cs': 'Hiroshima|Okayama|Shimane|Tottori|Yamaguchi|Ehime|Kagawa|Kōchi|Tokushima',
    'jp-ky': 'Fukuoka|Kagoshima|Kumamoto|Miyazaki|Ōita|Nagasaki|Saga' }, fit: [128.8, 30.8, 146, 45.7] },
  au: { a3: 'AUS', fit: [112.5, -44, 154, -10], regions: {
    'au-ns': 'New South Wales|Australian Capital Territory|Jervis Bay Territory', 'au-vi': 'Victoria', 'au-ql': 'Queensland',
    'au-sa': 'South Australia', 'au-wa': 'Western Australia', 'au-nt': 'Northern Territory', 'au-ta': 'Tasmania' } },
  za: { a3: 'ZAF', fit: [16, -35.2, 33.2, -22], regions: {
    'za-ga': 'Gauteng', 'za-wc': 'Western Cape', 'za-kz': 'KwaZulu-Natal', 'za-nc': 'Northern Cape', 'za-ec': 'Eastern Cape',
    'za-mp': 'Mpumalanga|Limpopo', 'za-fs': 'Free State|North West' } },
  ke: { a3: 'KEN', regions: {
    'ke-na': 'Nairobi|Central', 'ke-rv': 'Rift Valley', 'ke-co': 'Coast', 'ke-ny': 'Nyanza|Western', 'ke-ea': 'Eastern|North-Eastern' } },
  ua: { a3: 'UKR', take: { RUS: 'Crimea|Sevastopol' },
    closed: "Crimea|Sevastopol|Luhans'k|Donets'k|Zaporizhzhya|Kherson|Kharkiv|Sumy|Dnipropetrovs'k|Chernihiv", regions: {
    'ua-ky': 'Kiev City|Kiev', 'ua-gl': "L'viv|Ternopil'|Ivano-Frankivs'k", 'ua-vo': 'Volyn|Rivne|Zhytomyr', 'ua-zk': 'Transcarpathia',
    'ua-dn': "Chernivtsi|Khmel'nyts'kyy|Vinnytsya", 'ua-ce': 'Cherkasy|Kirovohrad|Poltava', 'ua-od': 'Odessa|Mykolayiv' } },
};
const SHUT = '~closed';                                   // working name of the closed area

// ---------------------------------------------------------------- helpers
const rad = Math.PI / 180;
const read = f => JSON.parse(fs.readFileSync(path.join(NE, f + '.geojson'), 'utf8')).features;
const polys = g => !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
const inRing = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; };
const inside = (g, pt) => polys(g).some(p => inRing(p[0], pt) && !p.slice(1).some(h => inRing(h, pt)));
const middle = r => r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);
const takenBy = c => Object.entries(c.take || {}).flatMap(([a3, names]) => names.split('|').map(name => ({ a3, name })));
const isTaken = (c, f) => takenBy(c).some(t => t.a3 === f.properties.adm0_a3 && t.name === f.properties.name);

// Lambert azimuthal equal-area: looks right for a country of any size
export function laea(lon0, lat0) {
  const s0 = Math.sin(lat0 * rad), c0 = Math.cos(lat0 * rad);
  return (lon, lat) => {
    const dl = (lon - lon0) * rad, s = Math.sin(lat * rad), c = Math.cos(lat * rad);
    const d = 1 + s0 * s + c0 * c * Math.cos(dl);
    if (d < 0.35) return null;                       // other side of the planet
    const k = Math.sqrt(2 / d);
    return [k * c * Math.sin(dl), -k * (c0 * s - s0 * c * Math.cos(dl))];
  };
}
// Equal Earth projection for the world map
function equalEarth(lon, lat) {
  const t = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * rad)), t2 = t * t, t6 = t2 * t2 * t2;
  const x = 2 * Math.sqrt(3) * lon * rad * Math.cos(t) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 + 3 * -0.081106 * t2 + 1.340264));
  const y = t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264);
  return [x, -y];
}
// cut a ring at the edges of the map
function clipRing(ring, W, H) {
  const edges = [[0, 1, 0], [0, -1, W], [1, 1, 0], [1, -1, H]];
  for (const [ax, dir, lim] of edges) {
    const inside = p => dir > 0 ? p[ax] >= lim : p[ax] <= lim, out = [];
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + ring.length - 1) % ring.length], b = ring[i], ia = inside(a), ib = inside(b);
      if (ia !== ib) { const t = (lim - a[ax]) / (b[ax] - a[ax]); out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
      if (ib) out.push(b);
    }
    ring = out; if (!ring.length) return ring;
  }
  return ring;
}
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(s / 2); };
// rings -> compact relative path made of whole map units
function toPath(rings, minArea) {
  let d = '';
  for (const ring of rings) {
    const q = [];
    for (const p of ring) { const x = Math.round(p[0]), y = Math.round(p[1]), l = q[q.length - 1]; if (!l || l[0] !== x || l[1] !== y) q.push([x, y]); }
    if (q.length > 1 && q[0][0] === q[q.length - 1][0] && q[0][1] === q[q.length - 1][1]) q.pop();
    if (q.length < 3 || area(q) < minArea) continue;
    d += `M${q[0][0]} ${q[0][1]}l`;
    d += q.slice(1).map((p, i) => `${p[0] - q[i][0]} ${p[1] - q[i][1]}`).join(' ').replace(/ -/g, '-') + 'z';
  }
  return d;
}
const run = (bin, args) => new Promise((ok, no) => execFile(process.execPath, [bin, ...args], { maxBuffer: 1 << 26 }, (e, so, se) => e ? no(new Error(se || e.message)) : ok(se)));

// ---------------------------------------------------------------- main
const t0 = Date.now();
fs.mkdirSync(WORK, { recursive: true });
const admin1 = read('ne_10m_admin_1_states_provinces_lakes');
const admin0 = read('ne_50m_admin_0_countries');

async function country(id) {
  const c = G[id], rows = admin1.filter(f => f.properties.adm0_a3 === c.a3 || isTaken(c, f)), used = new Set(), tagged = [];
  for (const t of takenBy(c)) if (!rows.some(f => f.properties.adm0_a3 === t.a3 && f.properties.name === t.name)) throw new Error(`${id}: no unit called "${t.name}" in ${t.a3}`);
  for (const [rid, spec] of Object.entries({ ...c.regions, ...(c.closed ? { [SHUT]: c.closed } : {}) })) {
    const names = new Set((typeof spec === 'string' ? spec : spec.also || '').split('|').filter(Boolean));
    const by = new Set((spec.by || '').split('|').filter(Boolean));
    for (const n of names) if (!rows.some(f => f.properties.name === n)) throw new Error(`${id}: no unit called "${n}"`);
    rows.forEach((f, i) => {
      if (used.has(i) || !(names.has(f.properties.name) || by.has(f.properties.region))) return;
      used.add(i); tagged.push({ type: 'Feature', properties: { r: rid }, geometry: f.geometry });
    });
  }
  const skipped = rows.filter((f, i) => !used.has(i)).map(f => f.properties.name);

  // fit the projection to the country
  let box = c.fit;
  if (!box) {
    box = [180, 90, -180, -90];
    for (const f of tagged) for (const p of polys(f.geometry)) for (const [x, y] of p[0]) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  }
  const lon0 = +((box[0] + box[2]) / 2).toFixed(3), lat0 = +((box[1] + box[3]) / 2).toFixed(3), P = laea(lon0, lat0);
  let x0 = 9, y0 = 9, x1 = -9, y1 = -9;
  const grow = (lon, lat) => { const p = P(lon, lat); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); };
  if (c.fit) for (let i = 0; i <= 20; i++) { const a = box[0] + (box[2] - box[0]) * i / 20, b = box[1] + (box[3] - box[1]) * i / 20; grow(a, box[1]); grow(a, box[3]); grow(box[0], b); grow(box[2], b); }
  else for (const f of tagged) for (const p of polys(f.geometry)) for (const [x, y] of p[0]) grow(x, y);
  const k = (SIZE - 2 * PAD) / Math.max(x1 - x0, y1 - y0), tx = PAD - x0 * k, ty = PAD - y0 * k;
  const W = Math.round((x1 - x0) * k + 2 * PAD), H = Math.round((y1 - y0) * k + 2 * PAD);
  const proj = (lon, lat) => { const p = P(lon, lat); return p && [p[0] * k + tx, p[1] * k + ty]; };
  const kmPerUnit = 6371 / k;

  // dissolve + simplify with shared borders kept together
  const src = path.join(WORK, id + '.json'), dst = path.join(WORK, id + '-out.json');
  fs.writeFileSync(src, JSON.stringify({ type: 'FeatureCollection', features: tagged }));
  await run(MAPSHAPER, ['-i', src, 'snap', '-dissolve', 'r', '-simplify', `interval=${Math.max(20, kmPerUnit * 1000 * 1.7).toFixed(0)}`, 'keep-shapes', '-clean', '-o', dst, 'format=geojson', 'force']);

  const ringsOf = g => polys(g).flatMap(p => p.map(r => { const q = r.map(([x, y]) => proj(x, y)).filter(Boolean); return clipRing(q, W, H); })).filter(r => r.length > 2);
  const regions = {}; let closed = '';
  for (const f of JSON.parse(fs.readFileSync(dst, 'utf8')).features) { const d = toPath(ringsOf(f.geometry), 14); if (f.properties.r === SHUT) closed = d; else regions[f.properties.r] = d; }
  for (const rid of Object.keys(c.regions)) if (!regions[rid]) throw new Error(`${id}: region ${rid} came out empty`);
  if (c.closed && !closed) throw new Error(`${id}: the closed area came out empty`);

  // neighbouring land, drawn faintly. Land that belongs to this country is left out of its neighbours
  const taken = rows.filter(f => isTaken(c, f)), ours = p => taken.some(f => inside(f.geometry, middle(p[0])));
  const ctx = c.context10m ? admin1.filter(f => c.context10m.includes(f.properties.adm0_a3)) : admin0.filter(f => f.properties.ADM0_A3 !== c.a3);
  const near = ctx.flatMap(f => ringsOf({ type: 'MultiPolygon', coordinates: polys(f.geometry).filter(p => !ours(p)) })), context = toPath(near, 30);
  return [id, { w: W, h: H, p: [lon0, lat0, +k.toFixed(3), +tx.toFixed(2), +ty.toFixed(2)], km: +kmPerUnit.toFixed(3), context, closed, regions }, skipped];
}

// run countries side by side, but leave half of the processor free
const ids = Object.keys(G), results = [], lanes = Math.max(2, Math.min(6, os.cpus().length >> 1));
await Promise.all(Array.from({ length: lanes }, async () => { while (ids.length) results.push(await country(ids.shift())); }));
results.sort((a, b) => Object.keys(G).indexOf(a[0]) - Object.keys(G).indexOf(b[0]));

// world map
const W = 2000, kx = W / (2 * 2.7066), wy = 1.1, H = Math.round((1.3173 + wy) * kx);
const world = [], feats = read('ne_110m_admin_0_countries').filter(f => f.properties.ADM0_A3 !== 'ATA'), moved = {};
// land that Natural Earth gives to another country moves to the country it belongs to (Crimea to Ukraine)
for (const g of Object.keys(G).filter(g => G[g].take)) {
  const shapes = admin1.filter(f => isTaken(G[g], f));
  for (const f of feats) {
    if (f.properties.ADM0_A3 === G[g].a3) continue;
    const ps = polys(f.geometry), go = ps.filter(p => shapes.some(s => inside(s.geometry, middle(p[0]))));
    if (go.length) { f.geometry = { type: 'MultiPolygon', coordinates: ps.filter(p => !go.includes(p)) }; (moved[G[g].a3] ||= []).push(...go); }
  }
}
for (const f of feats) if (moved[f.properties.ADM0_A3]) {                // join the pieces, so that no border line is left between them
  const src = path.join(WORK, 'world-' + f.properties.ADM0_A3 + '.json'), dst = src.replace('.json', '-out.json');
  fs.writeFileSync(src, JSON.stringify({ type: 'FeatureCollection', features: [f.geometry, { type: 'MultiPolygon', coordinates: moved[f.properties.ADM0_A3] }].map(geometry => ({ type: 'Feature', properties: { k: 1 }, geometry })) }));
  await run(MAPSHAPER, ['-i', src, 'snap', '-dissolve', 'k', '-o', dst, 'format=geojson', 'force']);
  f.geometry = JSON.parse(fs.readFileSync(dst, 'utf8')).features[0].geometry;
}
for (const f of feats) {
  const d = toPath(polys(f.geometry).flatMap(p => p.map(r => r.map(([x, y]) => { const q = equalEarth(x, y); return [(q[0] + 2.7066) * kx, (q[1] + 1.3173) * kx]; }))), 2);
  const id = Object.keys(G).find(g => G[g].a3 === f.properties.ADM0_A3);
  if (d) world.push(id ? [id, d] : ['', d]);
}
const others = world.filter(w => !w[0]).map(w => w[1]).join('');
const playable = Object.fromEntries(world.filter(w => w[0]));

const body = [
  '// Generated by tools/build-maps.mjs from Natural Earth data (public domain, naturalearthdata.com). Do not edit by hand.',
  '// Borders are simplified for a game. Where Natural Earth draws a line of control, the internationally recognised border is used: Crimea is part of Ukraine.',
  '(function (DC) {', 'DC.maps = {',
  `world: { w: ${W}, h: ${H}, others: ${JSON.stringify(others)}, playable: {`,
  ...Object.entries(playable).map(([id, d]) => `  ${JSON.stringify(id)}: ${JSON.stringify(d)},`), '} },',
  ...results.map(([id, m]) => [`${JSON.stringify(id)}: { w: ${m.w}, h: ${m.h}, p: ${JSON.stringify(m.p)}, km: ${m.km},`, `  context: ${JSON.stringify(m.context)},`, ...(m.closed ? [`  closed: ${JSON.stringify(m.closed)},`] : []), '  regions: {',
    ...Object.keys(G[id].regions).map(r => `    ${JSON.stringify(r)}: ${JSON.stringify(m.regions[r])},`), '  } },'].join('\n')),
  '};', '})(globalThis.DC = globalThis.DC || {});', ''].join('\n');
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, body);
for (const [id, m, skipped] of results) console.log(id, `${m.w}x${m.h}`, `${m.km} km/unit`, `${Object.keys(m.regions).length} regions`, `${((JSON.stringify(m).length) / 1024).toFixed(0)} KB`, skipped.length ? `not shown: ${skipped.join(', ')}` : '');
console.log('world', `${W}x${H}`, 'playable on world map:', Object.keys(playable).join(' '));
console.log('wrote', OUT, (body.length / 1024).toFixed(0) + ' KB in', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
