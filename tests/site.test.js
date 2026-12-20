// Every plot for sale must be a place where the game can be finished.
const test = require('node:test');
const assert = require('node:assert/strict');
const DC = require('./load.js');

const all = [];
for (const seed of ['a', 'b0', 'b1', 'b2']) for (const c of DC.countries) for (const r of c.regions) for (const p of DC.makePlots(r, seed)) all.push({ client: 'cloud', country: c.id, region: r.id, plot: p });

test('every region sells at least three plots, and special places are on offer', () => {
  for (const c of DC.countries) for (const r of c.regions) {
    const kinds = DC.makePlots(r, 'x').map(p => p.kind);
    assert.ok(kinds.length >= 3, r.id);
    for (const k of ['mine', 'sea']) assert.equal(kinds.includes(k), !!r[k], r.id + ' ' + k);
    if (r.plant) assert.ok(kinds.includes('brown'), r.id);
  }
});

test('plots are inside their region, sea plots are in the water', () => {
  for (const S of all) {
    const shape = DC.maps[S.country].regions[S.region];
    assert.equal(DC.inPath(shape, S.plot.x, S.plot.y), S.plot.kind !== 'sea', S.plot.id + ' ' + S.plot.kind);
    assert.ok(S.plot.cost > 0 && S.plot.tiles.every(v => v >= 6 && v <= 12), S.plot.id);
  }
});

test('the same seed gives the same plots', () => {
  const r = DC.regionById['us-va'];
  const first = DC.makePlots(r, 's1'); DC.plotCache.clear();
  assert.deepEqual(first, DC.makePlots(r, 's1'));
  assert.notDeepEqual(DC.makePlots(r, 's1'), DC.makePlots(r, 's2'));
});

test('every service can reach every plot', () => {
  const bad = [];
  for (const S of all) {
    const site = DC.makeSite(S), taken = new Set();
    for (const u of Object.keys(site.nodes)) {
      const path = DC.findRoute(site, u, []), key = site.entry[u].x + ',' + site.entry[u].y;
      if (!path || path.length < 2) { bad.push([S.plot.id, S.plot.kind, u, path && path.length]); continue; }
      if (taken.has(key)) bad.push([S.plot.id, S.plot.kind, u, 'two services use the same door']);
      taken.add(key);
      for (let i = 1; i < path.length; i++) if (Math.abs(path[i][0] - path[i - 1][0]) + Math.abs(path[i][1] - path[i - 1][1]) !== 1) bad.push([S.plot.id, u, 'jump']);
      for (const how of Object.keys(DC.services[u].how)) {
        const i = DC.routeInfo(S, u, how, path);
        if (!(i.cost > 0 && i.cost < (how === 'under' ? 75 : 25) && i.weeks >= 2 && i.weeks < 52)) bad.push([S.plot.id, u, how, i.cost.toFixed(1), i.weeks]);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 15), []);
});

test('a second fibre route can be kept apart from the first one', () => {
  let apart = 0;
  for (const S of all) { const site = DC.makeSite(S); if (DC.sharedPart(DC.findRoute(site, 'fibreA', []), DC.findRoute(site, 'fibreB', [])) < .15) apart++; }
  assert.ok(apart / all.length > .5, 'only ' + (apart / all.length * 100).toFixed(0) + '% are apart without help');
});
