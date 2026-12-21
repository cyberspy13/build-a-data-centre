// Every place in countries.js must sit where the map says it does.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../js/data/maps.js'); require('../js/data/countries.js'); require('../js/engine/geo.js');
const DC = globalThis.DC;

const regionAt = (map, x, y) => Object.keys(map.regions).find(r => DC.inPath(map.regions[r], x, y));
const closedAt = (map, x, y) => !!map.closed && DC.inPath(map.closed, x, y);

test('countries and maps list the same regions', () => {
  assert.equal(DC.countries.length, 17);
  for (const c of DC.countries) {
    assert.ok(DC.maps[c.id], c.id + ' has a map');
    assert.deepEqual(c.regions.map(r => r.id).sort(), Object.keys(DC.maps[c.id].regions).sort(), c.id);
  }
});

test('hubs, mines and old plants are inside their own region', () => {
  const wrong = [];
  for (const c of DC.countries) for (const r of c.regions) {
    const map = DC.maps[c.id];
    for (const key of ['at', 'mine', 'plant']) {
      if (!r[key]) continue;
      const [x, y] = DC.project(map, r[key][0], r[key][1]), got = regionAt(map, x, y);
      if (got !== r.id) wrong.push(`${r.id} ${key} ${r[key].slice(0, 3).join(' ')} -> ${got}, ${(DC.pathDistance(map.regions[r.id], x, y) * map.km).toFixed(1)} km away`);
    }
  }
  assert.deepEqual(wrong, []);
});

test('sea sites are in open water, on the map, and near their region', () => {
  const wrong = [];
  for (const c of DC.countries) for (const r of c.regions) {
    if (!r.sea) continue;
    const map = DC.maps[c.id], [x, y] = DC.project(map, r.sea[0], r.sea[1]);
    const km = DC.pathDistance(map.regions[r.id], x, y) * map.km;
    if (regionAt(map, x, y) || closedAt(map, x, y) || DC.inPath(map.context, x, y)) wrong.push(`${r.id} sea is on land`);
    if (x < 10 || y < 10 || x > map.w - 10 || y > map.h - 10) wrong.push(`${r.id} sea is off the map (${x.toFixed(0)}, ${y.toFixed(0)} of ${map.w}x${map.h})`);
    if (km > Math.max(160, map.km * 110)) wrong.push(`${r.id} sea is ${km.toFixed(0)} km from the coast`);
    if (r.sea.length !== 5 || r.sea[3] > r.sea[4]) wrong.push(`${r.id} sea temperatures`);
  }
  assert.deepEqual(wrong, []);
});

test('cities are on land and inside the country', () => {
  const wrong = [];
  for (const c of DC.countries) for (const [name, lon, lat] of c.cities) {
    const map = DC.maps[c.id], [x, y] = DC.project(map, lon, lat);
    if (!regionAt(map, x, y) && !closedAt(map, x, y)) wrong.push(`${c.id} ${name} is outside the regions, ${(Math.min(...Object.values(map.regions).map(d => DC.pathDistance(d, x, y))) * map.km).toFixed(1)} km`);
  }
  assert.deepEqual(wrong, []);
});

test('region numbers are inside sensible limits', () => {
  for (const c of DC.countries) {
    assert.ok(c.wpw > 5 && c.wpw < 20 && c.co2 >= 10 && c.co2 < 900 && c.permit >= 12 && c.permit <= 52, c.id);
    for (const r of c.regions) {
      assert.ok(r.land > 0 && r.land <= 10000, r.id + ' land');
      assert.ok(r.kwh >= .03 && r.kwh <= .3, r.id + ' kwh');
      assert.ok(r.out > 0 && r.out <= 15 && r.wait >= 20 && r.wait <= 110, r.id + ' grid');
      for (const k of ['water', 'fibre']) assert.ok(r[k] >= 1 && r[k] <= 5, r.id + ' ' + k);
      assert.ok(r.ms >= 1 && r.ms <= 60 && r.b >= .8 && r.b <= 1.6, r.id + ' ms/b');
      assert.ok(r.t.length === 3 && r.rh >= 30 && r.rh <= 90, r.id + ' climate');
      assert.ok(r.haz.length >= 3 && r.haz.every(h => h >= 0 && h <= 3), r.id + ' hazards');
      assert.ok(['green', 'forest', 'savanna', 'desert', 'tropic', 'lava'].includes(r.biome), r.id + ' biome');
      assert.ok(r.note.length > 30 && r.note.length < 200, r.id + ' note length ' + r.note.length);
    }
  }
});

test('land that is not for sale is drawn as part of the country', () => {
  const ua = DC.maps.ua, at = (lon, lat) => DC.project(ua, lon, lat), c = DC.countryById.ua;
  assert.ok(closedAt(ua, ...at(...c.shut.at)), 'the label sits on the closed area');
  for (const [name, lon, lat] of [['Simferopol', 34.1, 44.95], ['Sevastopol', 33.52, 44.6], ['Donetsk', 37.8, 48.0], ['Kharkiv', 36.25, 50.0]]) {
    const [x, y] = at(lon, lat);
    assert.ok(closedAt(ua, x, y), name + ' is closed'); assert.ok(!regionAt(ua, x, y), name + ' is not for sale'); assert.ok(!DC.inPath(ua.context, x, y), name + ' is not a neighbour');
  }
  for (const r of c.regions) assert.ok(!closedAt(ua, ...at(...r.at)), r.id + ' hub is for sale');
  for (const other of DC.countries) if (other.id !== 'ua') assert.ok(!DC.maps[other.id].closed && !other.shut, other.id);
});
test('the world map shows Crimea as part of Ukraine', () => {
  const W = DC.maps.world, x = 2000 / (2 * 2.7066), rad = Math.PI / 180;
  const ee = (lon, lat) => { const t = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * rad)), t2 = t * t, t6 = t2 * t2 * t2; return [(2 * Math.sqrt(3) * lon * rad * Math.cos(t) / (3 * (9 * 0.003796 * t6 * t2 + 7 * 0.000893 * t6 + 3 * -0.081106 * t2 + 1.340264)) + 2.7066) * x, (-t * (0.003796 * t6 * t2 + 0.000893 * t6 - 0.081106 * t2 + 1.340264) + 1.3173) * x]; };
  const crimea = ee(34.1, 45.2), kyiv = ee(30.5, 50.45), moscow = ee(37.6, 55.75);
  assert.ok(DC.inPath(W.playable.ua, ...crimea) && !DC.inPath(W.others, ...crimea), 'Crimea');
  assert.ok(DC.inPath(W.playable.ua, ...kyiv), 'Kyiv'); assert.ok(DC.inPath(W.others, ...moscow) && !DC.inPath(W.playable.ua, ...moscow), 'Moscow');
});
