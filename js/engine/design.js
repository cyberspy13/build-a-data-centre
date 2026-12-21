// What does this design cost, how often does it fail, and how long does it take to build?
// Every function takes the game state S and changes nothing, so the screens can ask "what if?" at any time.
(function (DC) {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const YEAR = 525600;                                                 // minutes in a year
DC.SHARE = { shell: .15, elec: .48, cool: .20, safe: .07, fees: .10 };   // close to the split in the Turner & Townsend index 2025
DC.PART_NAMES = { shell: 'Building', elec: 'Power systems', cool: 'Cooling', safe: 'Fire, security, controls', fees: 'Design and fees' };

DC.ctx = S => ({ client: DC.clientById[S.client], country: DC.countryById[S.country], region: DC.regionById[S.region], plot: S.plot, kind: S.plot ? S.plot.kind : 'park' });
const local = (country, region) => country.wpw * region.b / 12;      // 1.0 = average US prices
DC.priceLevel = S => { const { country, region } = DC.ctx(S); return .5 + .5 * local(country, region); };

// Is this option possible here? Returns '' or the reason why not.
DC.blocked = function (S, choiceId, o) {
  const { client, plot, kind, region } = DC.ctx(S);
  if (choiceId === 'structure' && (kind === 'mine' || kind === 'sea')) return kind === 'mine' ? 'The rock is your building.' : 'Steel capsules on the seabed are your building.';
  if (choiceId === 'cooling') {
    if (kind === 'sea') return o.id === 'sea' ? '' : 'The capsules are cooled by the sea around them.';
    if (client.kw > o.maxKw) return `Your client has ${client.kw} kW per rack. This system stops at about ${o.maxKw} kW.`;
    if (o.coast && !(plot && plot.cold != null)) return 'There is no cold water next to this plot.';
    if (kind === 'mine' && o.weather) return 'Not enough fresh air reaches the tunnels.';
  }
  if (choiceId === 'energy' && o.solar && plot && plot.tiles[0] * plot.tiles[1] < 80) return 'This plot is too small for a solar field.';
  if (choiceId === 'energy' && o.solar && (kind === 'mine' || kind === 'sea')) return 'No flat land for a solar field here.';
  if (choiceId === 'heat' && o.reuse && (kind === 'sea' || (region.t[0] > 19 && region.biome !== 'forest'))) return kind === 'sea' ? 'Too far from the shore.' : 'It is so warm here that nobody wants more heat.';
  return '';
};

// --------------------------------------------------------------- cost of the building, US$ million
DC.buildCost = function (S) {
  const { client, country, region, kind } = DC.ctx(S), d = S.design, lv = local(country, region);
  const base = country.wpw * region.b * client.mw, p = {};
  for (const k in DC.SHARE) p[k] = base * DC.SHARE[k];
  let flat = 0, all = 1;
  for (const c of DC.choices) {
    if (c.id === 'structure' && (kind === 'mine' || kind === 'sea')) continue;
    const o = DC.option(d, c.id); if (!o) continue;
    for (const k of ['shell', 'elec', 'cool', 'safe']) if (o[k]) p[k] *= o[k];
    flat += (o.flat || 0) * lv; all *= o.all || 1;
  }
  if (client.kw >= 50) { p.shell *= .8; p.elec *= 1.03; } else if (client.kw <= 6) p.shell *= 1.04;
  if (kind === 'mine') { p.shell *= .62; p.elec *= 1.05; flat += 5.5 * lv; }          // the cave is free, making it safe and dry is not
  if (kind === 'sea') { p.shell *= 1.5; p.elec *= 1.04; p.cool *= .7; p.safe *= .75; flat += 6 * lv; }   // capsules, crane ship, sea cable
  let total = flat;
  for (const k in p) total += p[k];
  return { parts: p, flat, total: total * all, base };
};

// --------------------------------------------------------------- downtime budget, minutes per year
const HAZ = [0, 5, 18, 55];
DC.qualityK = q => 1.45 - .65 * clamp(q, 0, 1);                     // sloppy work fails more often
DC.downtime = function (S) {
  const { client, region, kind, plot } = DC.ctx(S), d = S.design, O = id => DC.option(d, id), r = S.net || {}, qk = DC.qualityK(S.quality == null ? .7 : S.quality);
  const P = O('power'), gens = O('gens'), fuel = O('fuel'), C = O('cooling'), stormy = region.haz[2];
  // power
  const feeds = r.feeds || 1, lineK = r.buried ? .75 : 1 + .08 * stormy;
  const outs = region.out * (feeds === 2 ? .35 : 1) * lineK;
  const longK = gens.id === 'diesel' || gens.id === 'hvo' ? fuel.long : 1;
  const power = P.min * O('battery').k * (O('orders').k || 1) * qk + P.perOut * outs * gens.gk * longK;
  // cooling
  const hottest = DC.climate(region).hottest, dense = client.kw >= 50;
  const heat = C.coast || kind === 'mine' ? 1 : 1 + clamp((hottest - 38) / 22, 0, .6);
  const buffer = O('buffer').mins, ride = buffer >= 15 ? .85 : buffer ? 1 : dense ? 1.8 : 1.2;
  let cooling = O('spare').min * C.ck * heat * ride * qk;
  if (C.weather) cooling += { desert: 28, tropic: 20, savanna: 12, lava: 10 }[region.biome] || 3;
  if (C.water === 1) cooling += (region.water - 1) * 2.5;           // no water, no cooling
  if (plot && plot.hot) cooling *= 2;
  // network
  const one = [420, 300, 220, 160, 110][region.fibre - 1];
  let network = (r.fibres || 1) >= 2 ? Math.max(2, one * (.03 + .9 * (r.shared || 0))) : one;
  if (kind === 'sea') network += 12;
  // people and intruders
  const people = O('staff').min * qk * (kind === 'sea' ? .8 : 1) + O('security').min * (kind === 'mine' ? .5 : 1);
  // disasters and fire
  const g = id => O(id).guard ? .12 : 1, wet = plot ? [.3, 1, 2.2][plot.flood] : .5;
  const st = kind === 'mine' || kind === 'sea' ? '' : d.structure;
  let disaster = HAZ[region.haz[0]] * g('quake') * (kind === 'mine' ? .6 : st === 'tower' ? 1.3 : 1);
  disaster += HAZ[region.haz[1]] * g('flood') * wet * (kind === 'sea' ? 0 : 1);
  disaster += HAZ[stormy] * g('storm') * (kind === 'mine' ? .2 : st === 'modules' ? 1.2 : 1);
  disaster += HAZ[region.haz[3] || 0];
  disaster += HAZ[region.haz[4] || 0] * (kind === 'mine' ? .15 : kind === 'sea' ? .5 : st === 'concrete' || st === 'tower' ? .8 : 1);   // air attacks: rock and concrete protect
  disaster *= .6 + .4 * longK;
  disaster += O('fire').min * (O('battery').fireRisk && !O('fire').coolsBattery ? 2.8 : 1);
  disaster += S.flaws || 0;                                          // mistakes in the site layout
  const total = power + cooling + network + people + disaster;
  return { parts: { power, cooling, network, people, disaster }, total, uptime: 1 - total / YEAR, limit: (1 - client.target) * YEAR };
};
DC.DOWN_NAMES = { power: 'Power', cooling: 'Cooling', network: 'Network', people: 'People and security', disaster: 'Fire and disasters' };

// --------------------------------------------------------------- time to build, weeks
DC.STAGES = [
  { id: 'ground', name: 'Foundations', share: .13 }, { id: 'frame', name: 'Frame', share: .17 }, { id: 'shell', name: 'Roof and walls', share: .13 },
  { id: 'power', name: 'Power systems', share: .2 }, { id: 'cooling', name: 'Cooling systems', share: .15 }, { id: 'fitout', name: 'Data halls', share: .14 }, { id: 'check', name: 'Checks', share: .08 },
];
DC.buildWeeks = function (S) {
  const { client, kind } = DC.ctx(S);
  let w = 58 * Math.pow(client.mw / 9, .3);
  for (const c of DC.choices) { if (c.id === 'structure' && (kind === 'mine' || kind === 'sea')) continue; const o = DC.option(S.design, c.id); if (o) w += o.weeks || 0; }
  if (kind === 'mine') w += 3;
  if (kind === 'sea') w -= 10;
  return Math.max(30, Math.round(w));
};

// --------------------------------------------------------------- energy, water and carbon
DC.operation = function (S) {
  const { client, region, country, plot } = DC.ctx(S), e = DC.efficiency(S.design, region, plot), en = DC.option(S.design, 'energy');
  let co2 = region.co2 * en.carbon + DC.option(S.design, 'gens').co2, price = region.kwh * en.price;
  if (country.rule && country.rule.id === 'onsite') co2 += 25;       // the power plant on site runs when the grid is tight
  const reuse = !!DC.option(S.design, 'heat').reuse;
  const kwhIT = client.mw * 1000 * 8760, perKwh = price * e.pue - (reuse ? .0015 : 0);
  return { ...e, co2: co2 * e.pue * (reuse ? .94 : 1), bill: perKwh, yearBill: perKwh * kwhIT / 1e6, reuse, green: en.id === 'grid' ? 0 : 1,
    litres: e.wue * kwhIT, tonnes: co2 * e.pue * kwhIT / 1e6, staff: DC.option(S.design, 'staff').run * (.4 + .6 * local(country, region)) };
};
// Local law. Returns null or { ok, text }.
DC.lawCheck = function (S) {
  const { country } = DC.ctx(S), r = country.rule; if (!r) return null;
  if (r.id === 'onsite') return { ok: !!(S.prep && S.prep.plant), title: r.title, text: r.text };
  const o = DC.operation(S), bad = [];
  if (r.pue && o.pue > r.pue + .0005) bad.push(`your PUE is ${o.pue.toFixed(2)}, the limit is ${r.pue.toFixed(2)}`);
  if (r.heat && !o.reuse) bad.push('no waste heat is reused');
  if (r.green && !o.green) bad.push('not enough green energy');
  return { ok: !bad.length, title: r.title, text: r.text, bad };
};

// The design Rivet would draw on a napkin: safe, normal, nothing clever.
// Decisions that the player has not made yet. Games saved before this rule have no list: there, everything counts as decided
DC.decided = (S, id) => !S.picked || !!S.picked[id];
DC.undecided = S => !S.plot || !S.design ? [] : DC.choices.filter(c => !DC.decided(S, c.id) && !(c.id === 'structure' && ['mine', 'sea'].includes(S.plot.kind)));
DC.undecidedText = S => { const open = DC.undecided(S); return DC.tabs.map(t => [t.name, open.filter(c => c.tab === t.id).length]).filter(x => x[1]).map(([n, k]) => `${n} (${k})`).join(', '); };
DC.decisions = S => DC.choices.length - (S.plot && ['mine', 'sea'].includes(S.plot.kind) ? 1 : 0);

DC.basicDesign = function (S) {
  const { client, region, kind, plot } = DC.ctx(S), small = plot && plot.tiles[0] * plot.tiles[1] < 60;
  const d = { structure: small ? (plot.tiles[0] * plot.tiles[1] < 40 ? 'tower' : 'concrete') : 'steel', air: 'cold', temp: 't24', power: 'n1', battery: 'vrla', gens: 'diesel', fuel: 'f24',
    cooling: kind === 'sea' ? 'sea' : client.kw >= 50 ? 'liquid' : 'chiller', spare: 'c1', buffer: client.kw >= 50 ? 'b5' : 'b0', fire: 'pre', security: 's2', quake: 'no', flood: 'no', storm: 'no',
    energy: 'grid', heat: 'no', staff: 'shift', builder: 'solid', orders: 'factory' };
  if (region.haz[0] >= 2) d.quake = 'yes';
  return d;
};
})(globalThis.DC = globalThis.DC || {});
