// Plots for sale. Every region offers a few, each with its own price, distances and secrets under the grass.
(function (DC) {
DC.TILE = 20;                                            // one map tile = 20 x 20 m
DC.kinds = {
  park: { name: 'Business park', short: 'Flat, serviced, expensive', text: 'Roads, water and fibre are close. So are the neighbours.' },
  ready: { name: 'Powered land', short: 'The grid connection is already agreed', text: 'Somebody else waited in the queue for you. You pay for their patience.' },
  farm: { name: 'Open field', short: 'Cheap and empty', text: 'Cheap, quiet and large. But everything has to be built: road, power, water and fibre.' },
  brown: { name: 'Old industry', short: 'Strong power lines, dirty ground', text: 'Old power stations and factories have strong grid connections. And decades of pollution in the ground.' },
  mine: { name: 'Underground', short: 'Deep in solid rock', text: 'Bombproof and hidden. Check the temperature of the rock before you fall in love with it.' },
  sea: { name: 'Under the sea', short: 'Capsules on the seabed', text: 'Sealed steel capsules, cooled by the sea. No people inside, no repairs. You also rent a small plot on the coast.' },
};
// What can be under the ground.  fix = the ways to solve it: [name, text, cost $M, weeks, later effect]
DC.ground = {
  good: { name: 'Firm ground', found: 'Dense gravel and stiff clay. The drill crew is almost bored.', fix: [['Level the ground', 'Cut, fill and roll it flat.', .7, 3]] },
  soft: { name: 'Soft clay', found: 'The drill sinks like a spoon in yoghurt. A hall full of batteries would slowly tilt.', fix: [['Drive piles', 'Long concrete legs that stand on firm ground 18 m down.', 3.4, 6], ['Thick concrete raft', 'The building floats on one big slab. Cheaper, but it can sink a little.', 2.1, 5, 'settle']] },
  wet: { name: 'High ground water', found: 'One metre down, the hole fills with water. It will come back every spring.', fix: [['Drains and pumps', 'Keep the water away for the next 30 years.', 1.7, 5], ['Lift the whole site', 'Bring in 40,000 tonnes of gravel.', 3, 7, 'dry']] },
  rock: { name: 'Hard rock', found: 'Solid rock just under the grass. Perfect to stand on, terrible to dig in.', fix: [['Blast it', 'Controlled explosions. The neighbours get a letter first.', 1.9, 5], ['Rock breakers', 'Slower and very loud, but no explosives.', 1.6, 8, 'noise']] },
  dirty: { name: 'Polluted soil', found: 'Oil, ash and heavy metals. You bought the mess together with the land.', fix: [['Dig it out', 'Hundreds of trucks take it to a special landfill.', 5.2, 8], ['Seal it under concrete', 'Cheaper and legal, but the planners want more tests first.', 2.3, 5, 'sealed']] },
  old: { name: 'Old walls', found: 'Straight lines in the soil. Somebody built here a very long time ago.', fix: [['Invite the archaeologists', 'They dig with small brushes. Careful, famous and slow.', .9, 11, 'proud'], ['Build around it', 'Move the foundations and leave the walls safely under the ground.', 2, 5]] },
  bomb: { name: 'An old bomb', found: 'The metal detector screams. Something from 1944 is lying 4 m down.', fix: [['Call the bomb squad', 'The police close the roads for a day. Then every square metre is checked.', .9, 5]] },
  hole: { name: 'Hollow ground', found: 'The drill suddenly falls 3 m. There are caves under our feet.', fix: [['Fill the holes', 'Pump concrete down until it comes back up.', 2.6, 5]] },
  mine: { name: 'Old tunnels', found: 'Dry rooms between thick pillars. They need lights, air and steel bolts in the roof.', fix: [['Make the tunnels safe', 'Rock bolts, drainage, fans and a truck road into the hill.', 3.2, 8]] },
  sea: { name: 'Seabed', found: 'Divers report sand and small stones. Good news, no shipwrecks.', fix: [['Prepare the seabed', 'Level it, and lay steel frames for the capsules.', 2.6, 6]] },
};
const NAMES = {
  park: ['Business park, last free plot', 'Logistics park by the motorway', 'Technology park, plot 7', 'Industrial estate, corner plot', 'Airport business park'],
  ready: ['Powered plot of a developer', 'Plot with a signed grid offer', 'Cancelled project, power included'],
  farm: { green: ['Potato field', 'Sheep meadow', 'Wheat field by the old road'], forest: ['Forest clearing', 'Meadow at the edge of the forest'], savanna: ['Open grassland', 'Dry pasture'], desert: ['Empty desert plot', 'Stony desert plain'], tropic: ['Old sugar cane field', 'Banana plantation'], lava: ['Old lava field', 'Windy moss field'] },
  brown: ['Old textile factory', 'Closed cement works', 'Abandoned rail yard', 'Former paper mill'],
};
const SIGNS = {                                          // small hints that a careful buyer can read
  good: ['Old farm tracks are still level and dry.', 'The neighbours never had a crack in a wall.', 'A road crew once parked heavy rollers here.'],
  soft: ['The fence posts lean in all directions.', 'A neighbour’s garage has a long crack.', 'Your boots sink in a little.'],
  wet: ['Reeds grow in one corner.', 'The ground is dark and damp, even in a dry month.', 'There are frogs. Many frogs.'],
  rock: ['Grey stone looks through the soil.', 'Nobody ever ploughed this part.', 'There was a small quarry next door.'],
  dirty: ['In one corner, nothing grows at all.', 'There is a rainbow film on the puddles.', 'Old maps show a tank farm here.'],
  old: ['On air photos you can see straight lines in the ground.', 'A street close by is called “Castle Road”.', 'Children found an old coin here once.'],
  bomb: ['There was a railway junction here in 1944.', 'Round ponds in a row. Strange.', 'Air photos from 1945 show many craters.'],
  hole: ['The map calls this place “Hollow Hill”.', 'Rain water disappears very quickly here.', 'A sheep once vanished on this field.'],
  mine: ['The entrance is wide enough for trucks.'], sea: ['The water is calm, and fishing boats rarely stop here.'],
};
const CHANCE = {                                          // what is usual under each kind of land
  park: { good: 5, soft: 2, wet: 1, rock: 1, dirty: 1 }, ready: { good: 5, soft: 2, wet: 1, dirty: 1 },
  farm: { good: 3.5, soft: 2, wet: 1.5, rock: 1.5, old: 1.5 }, brown: { dirty: 7, soft: 1, good: 1 },
};

const made = DC.plotCache = new Map();
DC.makePlots = function (region, seed) {
  const key = seed + ':' + region.id;
  if (!made.has(key)) made.set(key, build(region, seed));
  return made.get(key);
};
function build(region, seed) {
  const rng = DC.rng(seed + ':' + region.id), country = DC.countryById[region.country], map = DC.maps[country.id], dear = region.land;
  const list = [], [hx, hy] = DC.project(map, region.at[0], region.at[1]), shape = map.regions[region.id], box = DC.pathBox(shape);
  const spot = reach => {                                 // a free place for the flag, inside the region
    let best = [hx, hy], score = -1;
    for (let i = 0; i < 60; i++) {
      const a = rng.range(0, 6.283), r = Math.sqrt(rng.next()) * reach, x = hx + Math.cos(a) * r, y = hy + Math.sin(a) * r;
      if (!DC.inPath(shape, x, y)) continue;
      const d = Math.min(reach * .6, DC.pathDistance(shape, x, y) * 2, ...list.map(p => Math.hypot(p.x - x, p.y - y)));
      if (d > score) { score = d; best = [x, y]; }
    }
    return best;
  };
  const reach = Math.max(box.w, box.h) * .32;
  const fk = [2.6, 1.9, 1.4, 1.1, .8][region.fibre - 1], remote = 1 + (5 - region.fibre) * .12;

  const add = (kind, name, o) => {
    const t = CHANCE[kind] && { ...CHANCE[kind] }; let ground = kind;
    if (t) {
      if (kind === 'farm' && ['de', 'gb', 'jp', 'sg', 'ua'].includes(country.id)) t.bomb = 2;
      if (region.biome === 'lava') { t.hole = 3; t.rock = 3; t.soft = .5; t.old = .4; }
      if (region.biome === 'desert') { t.rock = 3; t.wet = .1; t.soft = .6; }
      if (region.haz[1] >= 2) { t.wet = (t.wet || 0) + 1.5; t.soft = (t.soft || 0) + 1.5; }
      if (['us', 'au', 'ca'].includes(country.id) && t.old) t.old = .5;
      let pick = rng.next() * Object.values(t).reduce((a, b) => a + b, 0);
      for (const k in t) { pick -= t[k]; ground = k; if (pick <= 0) break; }
    }
    const h = region.haz[1], dry = kind === 'sea' || kind === 'mine' || h === 0;
    const flood = dry ? 0 : rng.chance([0, .25, .45, .6][h]) ? 2 : rng.chance([0, .3, .5, .7][h]) ? 1 : 0;
    const [x, y] = o.at ? DC.project(map, o.at[0], o.at[1]) : spot(reach), area = o.tiles[0] * o.tiles[1] * DC.TILE * DC.TILE;
    const p = { id: region.id + '-' + list.length, kind, name, x, y, tiles: o.tiles, area, flood, ground, sign: rng.pick(SIGNS[ground]), feeds: rng.chance(o.feeds) ? 2 : 1, waitK: o.waitK, near: o.near, km: o.km, text: DC.kinds[kind].text, seed: Math.floor(rng.next() * 1e9) };
    p.price = Math.max(3, Math.round(dear * o.price * (flood === 2 ? .72 : flood ? .9 : 1) * 10) / 10);
    p.cost = o.lease || Math.max(.1, p.price * area / 1e6);
    for (const k in p.km) p.km[k] = Math.round(p.km[k] * 10) / 10 || .1;
    for (const k of ['cold', 'hot']) if (o[k] != null) p[k] = o[k];
    list.push(p);
  };
  // the more expensive the land, the smaller the plots
  const size = (a, b) => { const s = dear > 5000 ? -4 : dear > 2000 ? -3 : dear > 900 ? -2 : dear > 400 ? -1 : 0, f = v => Math.max(6, Math.min(12, v + s)); return [f(rng.int(a, b)), f(rng.int(a, b))]; };
  const km = (road, power, fibre, water) => ({ road: rng.range(...road), power: rng.range(...power) * remote, fibre: rng.range(...fibre) * fk, water: rng.range(...water) });
  const title = s => s[0].toUpperCase() + s.slice(1);

  add('park', rng.pick(NAMES.park), { tiles: size(9, 10), price: rng.range(1, 1.2), feeds: .75, waitK: 1, near: 2, km: km([.2, .6], [1, 2.6], [.3, 1], [.2, .8]) });
  add('farm', rng.pick(NAMES.farm[region.biome]), { tiles: size(10, 12), price: rng.range(.16, .32), feeds: .35, waitK: rng.range(1, 1.12), near: rng.int(0, 1), km: km([1.2, 4], [3, 8], [2, 6], [1, 4]) });
  add('ready', rng.pick(NAMES.ready), { tiles: size(9, 11), price: rng.range(1.7, 2), feeds: .85, waitK: .3, near: 1, km: km([.3, 1], [.5, 1.6], [.4, 1.4], [.3, 1]) });
  if (region.plant) add('brown', title(region.plant[2]), { at: region.plant, tiles: size(10, 12), price: rng.range(.36, .5), feeds: .85, waitK: .4, near: 1, km: km([.4, 1.2], [.3, .9], [1.5, 5], [.5, 2]) });
  else if (rng.chance(.45)) add('brown', rng.pick(NAMES.brown), { tiles: size(9, 11), price: rng.range(.42, .55), feeds: .6, waitK: .6, near: 2, km: km([.3, .9], [.6, 1.8], [.8, 3], [.4, 1.4]) });
  if (region.mine) {
    const type = region.mine[3];                          // 'hot' and 'warm' mines are traps for the careless
    add('mine', title(region.mine[2]), { at: region.mine, tiles: [8, 8], price: rng.range(.2, .35), feeds: .4, waitK: .85, near: 0, km: km([1, 3], [2, 5], [2, 6], [.4, 1.5]), hot: type === 'hot', cold: type ? null : Math.max(8, Math.min(13, region.t[0])) });
  }
  if (region.sea) add('sea', 'Seabed ' + region.sea[2], { at: region.sea, tiles: [7, 6], lease: Math.min(6, 1.2 + dear * 16800 / 1e6 * .6), price: .5, feeds: .6, waitK: .9, near: 1, km: { ...km([.5, 1.6], [1.5, 5], [.4, 1.4], [.4, 1]), sea: rng.range(2, 6) }, cold: (region.sea[3] + region.sea[4]) / 2 + 1 });
  return list;
}
})(globalThis.DC = globalThis.DC || {});
