// The game itself: one plain object S holds everything, DC.act.* are the things a player can do,
// DC.tick(S) moves the clock by one week. No screen code here, so tests can play whole games.
//
// Money is in US$ million. A task is { st: 'todo' | 'run' | 'done', left, total } with weeks.
(function (DC) {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const MAX_LOAN = 30, LOAN_FEE = .06, LATE_FEE = .12;               // $M, share, $M per week
DC.MAX_LOAN = MAX_LOAN;

DC.newGame = (client, seed) => {
  const c = DC.clientById[client];
  return { v: 1, seed: String(seed), rng: DC.hash(String(seed)), client, country: null, region: null, plot: null, phase: 'country', week: 0, money: c.budget, budget: c.budget, loan: 0,
    spent: { land: 0, site: 0, building: 0, team: 0, extra: 0 }, log: [], design: null, picked: {}, signed: false, layout: null, net: { feeds: 1, fibres: 1, shared: 0, buried: false },
    prep: {}, build: null, quality: .7, flaws: 0, calm: 0, seen: [], nextEvent: 5, ask: null, quiz: { asked: [], right: 0, total: 0 }, marks: [], delay: 0, test: null, deadline: c.weeks };
};
// random numbers that are part of the saved game
const roll = S => { const r = DC.rng(S.rng), x = r.next(); S.rng = r.state; return x; };
DC.roll = roll;
const note = (S, text, kind) => { S.log.unshift({ w: S.week, text, kind: kind || '' }); if (S.log.length > 80) S.log.pop(); };
DC.note = note;
const pay = (S, amount, pot) => {
  S.money -= amount; S.spent[pot] = (S.spent[pot] || 0) + amount;
  const debt = Math.max(0, -S.money);
  if (debt > S.loan) { const more = debt - S.loan, fee = more * LOAN_FEE; S.loan = debt + fee; S.money -= fee; S.spent.extra += fee; if (!S.marks.includes('loan')) { S.marks.push('loan'); note(S, 'The budget is empty. The bank lends you money, but it takes a fee.', 'bad'); } }
};
DC.pay = pay;

// --------------------------------------------------------------- prices and times of the preparation work
DC.prices = function (S) {
  const { client, country, region, plot } = DC.ctx(S), lv = DC.priceLevel(S), k = Math.pow(plot.tiles[0] * plot.tiles[1] / 80, .7);
  return {
    survey: { cost: .16 * lv, weeks: 2 }, station: (3.1 + .34 * client.mw) * lv, station2: 2.3 * lv, grid: { cost: .15 * lv, weeks: Math.max(8, Math.round(region.wait * plot.waitK)) },
    bridge: { cost: .62 * client.mw * lv, weeks: 8, perWeek: .012 * client.mw }, plant: { cost: .7 * client.mw * lv, weeks: 22 },
    permit: { cost: .35 * lv, talk: .28 * lv }, ground: f => ({ cost: f[2] * k * lv, weeks: f[3] }), team: .052 * lv, crew: .08 * lv,
  };
};
DC.permitWeeks = function (S, talk) {
  const { country, region, plot, kind } = DC.ctx(S); let f = 1; const why = [], add = (v, t) => { f += v; why.push([v, t]); };
  const nature = Object.values(S.prep).reduce((n, p) => n + (p && p.nature || 0), 0);
  if (plot.near >= 2) add(.12, 'many neighbours');
  if (kind === 'mine') add(-.2, 'nobody can see it');
  if (kind === 'sea') add(.1, 'sea permits are slow');
  if (S.design.structure === 'tower' && kind !== 'mine' && kind !== 'sea') add(.08, 'a tall building');
  if (DC.option(S.design, 'cooling').water === 1 && region.water >= 4) add(.25, 'you want a lot of water in a dry place');
  if (nature > 4) add(Math.min(.2, nature * .012), 'forest or marsh on your routes');
  if (plot.flood === 2) add(.06, 'flood area');
  return { weeks: Math.round(country.permit * f) + (talk ? 2 : 0) + (S.prep.ground && S.prep.ground.effect === 'sealed' ? 5 : 0), why };
};
DC.orderInfo = function (S) { const o = DC.option(S.design, 'orders'); return { weeks: o.lead, deposit: DC.buildCost(S).total * .12 }; };

// --------------------------------------------------------------- what must be ready before construction
const st = (S, id) => (S.prep[id] || {}).st || 'todo';
DC.state = st;
DC.checklist = function (S) {
  const onsite = S.country && DC.countryById[S.country].rule && DC.countryById[S.country].rule.id === 'onsite';
  const grid = st(S, 'grid') === 'done' || st(S, 'bridge') === 'done' || (onsite && st(S, 'plant') === 'done'), line = st(S, 'powerA');
  const list = [
    { id: 'design', name: 'Design', done: S.signed && !DC.undecided(S).length, run: false },
    { id: 'ground', name: 'Ground', done: st(S, 'ground') === 'done', run: st(S, 'ground') === 'run' || st(S, 'survey') === 'run' },
    { id: 'permit', name: 'Planning permission', done: st(S, 'permit') === 'done', run: st(S, 'permit') === 'run' },
    { id: 'road', name: 'Road', done: st(S, 'road') === 'done', run: st(S, 'road') === 'run' },
    { id: 'power', name: 'Power supply', done: line === 'done' && grid && (!onsite || st(S, 'plant') === 'done'), run: line === 'run' || st(S, 'grid') === 'run' || st(S, 'bridge') === 'run' || st(S, 'plant') === 'run' },
    { id: 'water', name: 'Water', done: st(S, 'water') === 'done', run: st(S, 'water') === 'run' },
    { id: 'fibre', name: 'Fibre', done: st(S, 'fibreA') === 'done', run: st(S, 'fibreA') === 'run' || st(S, 'fibreB') === 'run' },
    { id: 'orders', name: 'Long orders', done: st(S, 'orders') !== 'todo', run: st(S, 'orders') === 'run' },
  ];
  return { list, ready: list.every(x => x.done), done: list.filter(x => x.done).length };
};

// --------------------------------------------------------------- forecasts
const routes = new Map();                                          // the cheapest route never changes, and the design room asks for it all the time
DC.autoRoute = function (S, u) {
  const key = [S.plot.seed, S.plot.id, S.client, u].join(); if (routes.has(key)) return routes.get(key);
  const site = DC.makeSite(S), how = Object.keys(DC.services[u].how)[0], path = DC.findRoute(site, u, [], how), r = { how, path, ...DC.routeInfo(S, u, how, path) };
  if (routes.size > 400) routes.clear(); routes.set(key, r); return r;
};
// money left at the end if nothing goes wrong, and the week we expect to finish. parts lists what is still to pay, in this order
const PARTS = ['building', 'cables', 'road', 'power', 'water', 'fibre', 'grid', 'plant', 'permit', 'ground', 'team', 'gas', 'late', 'loan'];
DC.forecast = function (S) {
  if (!S.plot) return null;
  const P = DC.prices(S), design = S.design || DC.basicDesign(S), T = S.design ? S : { ...S, design }, parts = [];   // parts: [what, $M] still to pay
  let cost = 0, ready = S.week; const wait = (id, weeks, after = 0) => { const p = S.prep[id], s = st(S, id); const w = s === 'done' ? 0 : s === 'run' ? p.left : weeks + after; ready = Math.max(ready, S.week + w); return w; };
  const owe = (id, v) => { cost += v; if (v) parts.push([id, v]); };
  if (S.phase === 'prep') {
    for (const u of ['road', 'powerA', 'fibreA', 'water']) { const r = st(S, u) === 'todo' ? DC.autoRoute(S, u) : { cost: 0, weeks: 0 }; owe(u === 'powerA' ? 'power' : u === 'fibreA' ? 'fibre' : u, r.cost + (u === 'powerA' && st(S, u) === 'todo' ? P.station : 0)); wait(u, r.weeks); }
    const onsite = DC.countryById[S.country].rule && DC.countryById[S.country].rule.id === 'onsite';
    if (onsite) { if (st(S, 'plant') === 'todo') owe('plant', P.plant.cost); wait('plant', P.plant.weeks); }
    else if (st(S, 'bridge') !== 'todo') wait('bridge', 0); else { if (st(S, 'grid') === 'todo') owe('grid', P.grid.cost); wait('grid', P.grid.weeks); }
    if (st(S, 'permit') === 'todo') owe('permit', P.permit.cost); wait('permit', DC.permitWeeks(T).weeks);
    const known = st(S, 'survey') === 'done' || ['mine', 'sea'].includes(S.plot.kind) ? S.plot.ground : 'good', fix = P.ground(DC.ground[known].fix[0]);
    if (st(S, 'ground') === 'todo') owe('ground', fix.cost); wait('ground', fix.weeks);
  }
  const total = S.build ? S.build.total : DC.buildCost(T).total, weeks = DC.buildWeeks(T), paid = S.build ? S.build.paid : (S.prep.orders && S.prep.orders.deposit) || 0;   // once building, the price that was agreed
  let end;
  if (S.build) end = S.week + S.build.stages.reduce((a, s) => a + s.left, 0) + (S.phase === 'build' ? Math.max(0, powerWait(S)) : 0);
  else { const lead = st(S, 'orders') === 'done' ? 0 : st(S, 'orders') === 'run' ? S.prep.orders.left : DC.option(design, 'orders').lead, start = ready + weeks * .58; end = ready + weeks + Math.max(0, S.week + lead - start); }
  const live = S.phase === 'prep' || S.phase === 'build', building = live ? Math.max(0, total - paid) : 0, team = S.phase === 'prep' ? (ready - S.week) * P.team + (end - ready) * P.crew : S.phase === 'build' ? (end - S.week) * P.crew : 0;
  cost += building + team; if (team) parts.push(['team', team]); if (building) parts.push(['building', building]);
  if (live) {
    if (!S.build && S.layout) owe('cables', DC.checkLayout(T).cost || 0);                         // long cables and pipes between the buildings. Construction adds them to the price
    const bridge = st(S, 'bridge'), grid = st(S, 'grid');                                        // fuel for the gas engines, every week until the grid comes
    if ((bridge === 'run' || bridge === 'done') && grid !== 'done') owe('gas', Math.max(0, (grid === 'run' ? S.prep.grid.left : P.grid.weeks) - (bridge === 'run' ? S.prep.bridge.left : 0)) * P.bridge.perWeek);
    owe('late', Math.max(0, Math.ceil(end) - Math.max(S.week, S.deadline)) * LATE_FEE);          // the client's fine for every week after the date in the contract
    owe('loan', Math.max(0, cost - Math.max(0, S.money)) * LOAN_FEE);                            // the bank's fee on every dollar it lends
  }
  parts.sort((a, b) => PARTS.indexOf(a[0]) - PARTS.indexOf(b[0]));
  return { left: S.money - cost, end: Math.ceil(end), ready: Math.ceil(ready), building, total, weeks, still: cost, parts };
};
function powerWait(S) {                                             // weeks that the crew will stand still because the transformers are late
  const o = S.prep.orders; if (!o || o.st === 'done') return 0;
  let before = 0; for (const s of S.build.stages) { if (s.id === 'power') return s.left < s.total ? 0 : o.left - before - S.build.stages.find(x => x.id === 'cooling').left; before += s.left; }
  return 0;
}

// --------------------------------------------------------------- actions. Each returns '' or the reason why it is not possible
const start = (S, id, weeks, cost, extra) => { S.prep[id] = { st: 'run', left: weeks, total: weeks, cost, ...extra }; pay(S, cost, 'site'); };
DC.act = {
  country(S, id) { S.country = id; S.phase = 'region'; return ''; },
  buy(S, regionId, plot) {
    S.region = regionId; S.country = DC.regionById[regionId].country; S.plot = { ...plot }; S.phase = 'prep';
    pay(S, plot.cost, 'land'); S.net.feeds = 1;
    S.design = DC.basicDesign(S); S.picked = {};                  // the player makes every decision. Until then the plain options only feed the forecasts
    note(S, `You bought “${plot.name}” for $${plot.cost.toFixed(1)}M.`, 'good');
    return '';
  },
  // changing a signed design is possible, but architects send invoices
  reopen(S) {
    if (!S.signed) return ''; if (S.phase !== 'prep') return 'The building is already under construction.';
    pay(S, .25, 'extra'); S.signed = false; note(S, 'You opened the signed design again. The architects charge $0.25M.', 'bad');
    if (st(S, 'permit') === 'run') { S.prep.permit.left += 4; S.prep.permit.total += 4; note(S, 'The planning office must read the new drawings: 4 more weeks.', 'bad'); }
    if (st(S, 'permit') === 'done') { S.prep.permit = { ...S.prep.permit, st: 'run', left: 6, total: 6 }; note(S, 'The design changed, so the permission must be updated: 6 weeks.', 'bad'); }
    return '';
  },
  choose(S, id, option) {
    const o = DC.choiceById[id].options.find(x => x.id === option), no = DC.blocked(S, id, o); if (no) return no;
    if (S.design[id] === option) { if (S.picked && S.phase === 'prep') S.picked[id] = 1; return ''; }
    if (S.phase !== 'prep') return 'The building is already under construction.';
    if (S.signed) DC.act.reopen(S);
    if (id === 'orders' && st(S, 'orders') !== 'todo') { const d = S.prep.orders.deposit; S.money += d; S.spent.building -= d; pay(S, d * .15, 'extra'); S.prep.orders = null; note(S, 'You cancelled the transformer order and lost part of the deposit.', 'bad'); }
    S.design[id] = option; if (S.picked) S.picked[id] = 1;
    if (S.layout) { const c = DC.checkLayout(S); if (!c.ready) S.layout = keepFitting(S); }
    return '';
  },
  layout(S, layout) { S.layout = layout; return ''; },
  sign(S) {
    if (DC.undecided(S).length) return `Make all decisions in the design room first. Still open: ${DC.undecidedText(S)}.`;
    for (const c of DC.choices) { if (c.id === 'structure' && ['mine', 'sea'].includes(S.plot.kind)) continue; const no = DC.blocked(S, c.id, DC.option(S.design, c.id)); if (no) return `${c.name}: ${no}`; }
    if (!S.layout || !DC.checkLayout(S).ready) return 'Place all the buildings on the plot first.';
    S.signed = true; const c = DC.checkLayout(S); S.flaws = c.minutes; note(S, 'The design is signed.', 'good');
    if (!S.marks.includes('signed')) { S.marks.push('signed'); DC.askQuiz(S, 'design'); }
    return '';
  },
  survey(S) { if (st(S, 'survey') !== 'todo') return 'Already done.'; const p = DC.prices(S).survey; start(S, 'survey', p.weeks, p.cost); return ''; },
  ground(S, n) {
    if (st(S, 'ground') !== 'todo') return 'Already started.';
    const known = st(S, 'survey') === 'done' || ['good', 'mine', 'sea'].includes(S.plot.ground), g = DC.ground[known ? S.plot.ground : 'good'], f = g.fix[n] || g.fix[0], p = DC.prices(S).ground(f);
    start(S, 'ground', p.weeks, p.cost, { method: f[0], effect: f[4] || '', blind: !known });
    note(S, `Ground work started: ${f[0].toLowerCase()}.`);
    return '';
  },
  permit(S, talk) {
    if (!S.signed) return 'The planning office wants to see a signed design first.';
    if (st(S, 'permit') !== 'todo') return 'Already sent.';
    const p = DC.prices(S).permit; start(S, 'permit', DC.permitWeeks(S, talk).weeks, p.cost + (talk ? p.talk : 0), { talk: !!talk }); if (talk) S.calm++;
    note(S, talk ? 'You invited the neighbours for coffee, then sent the papers to the planning office.' : 'The papers are at the planning office.');
    return '';
  },
  route(S, u, how, path) {
    if (st(S, u) === 'run') return 'The crew is already working on it.';
    if (st(S, u) === 'done' && !(u === 'road' && S.prep.road.how === 'gravel' && how === 'asphalt')) return 'Already built.';
    if (!path || path.length < 2) return 'There is no way through.';
    const P = DC.prices(S), i = DC.routeInfo(S, u, how, path), extra = u === 'powerA' ? P.station : u === 'powerB' ? P.station2 : 0;
    start(S, u, i.weeks + (u === 'powerA' ? 6 : 0), i.cost + extra, { how, path, nature: i.nature, homes: i.homes, bridges: i.bridges, km: i.km });
    if (u === 'fibreB' || u === 'fibreA') S.net.shared = DC.sharedPart((S.prep.fibreA || {}).path, (S.prep.fibreB || {}).path);
    note(S, `${DC.services[u].name}: work started.`);
    return '';
  },
  grid(S) { if (st(S, 'grid') !== 'todo') return 'Already in the queue.'; const p = DC.prices(S).grid; start(S, 'grid', p.weeks, p.cost); note(S, `You are in the queue of the grid company: ${p.weeks} weeks.`); return ''; },
  bridge(S) { if (st(S, 'bridge') !== 'todo') return 'Already ordered.'; const p = DC.prices(S).bridge; start(S, 'bridge', p.weeks, p.cost); note(S, 'Gas engines are on their way.'); return ''; },
  plant(S) { if (st(S, 'plant') !== 'todo') return 'Already started.'; const p = DC.prices(S).plant; start(S, 'plant', p.weeks, p.cost); note(S, 'Work on the on-site power plant started.'); return ''; },
  orders(S) {
    if (!S.signed) return 'Sign the design first, so the factory knows what to build.';
    if (st(S, 'orders') !== 'todo') return 'Already ordered.';
    const o = DC.orderInfo(S); S.prep.orders = { st: 'run', left: o.weeks, total: o.weeks, deposit: o.deposit }; pay(S, o.deposit, 'building');
    note(S, `Transformers and switchgear ordered. Delivery in ${o.weeks} weeks.`, 'good');
    return '';
  },
  breakGround(S) {
    if (S.phase !== 'prep') return 'Too late.';
    if (!DC.checklist(S).ready) return 'The site is not ready yet.';
    const weeks = DC.buildWeeks(S), total = DC.buildCost(S).total, lay = DC.checkLayout(S);
    let given = 0; const stages = DC.STAGES.map((s, i) => { const w = i === DC.STAGES.length - 1 ? Math.max(2, weeks - given) : Math.max(2, Math.round(weeks * s.share)); given += w; return { id: s.id, left: w, total: w }; });
    S.phase = 'build'; S.build = { stages, at: 0, total: total + lay.cost, paid: (S.prep.orders.deposit || 0), start: S.week }; S.quality = clamp(S.quality + (DC.option(S.design, 'builder').quality || 0), 0, 1); S.nextEvent = S.week + 4;
    note(S, 'The first excavator bites into the ground. Construction has started!', 'good');
    return '';
  },
  // Answer to an event. Returns the text that tells what happened.
  answer(S, n) {
    const e = DC.eventById[S.ask.id], o = e.opts(S)[n]; S.ask.picked = n;
    if (o.cost) pay(S, o.cost * DC.priceLevel(S), 'extra');
    if (o.gain) { S.money += o.gain; S.spent.extra -= o.gain; }
    if (o.weeks) DC.addDelay(S, o.weeks, e.where);
    if (o.q) S.quality = clamp(S.quality + o.q, 0, 1);
    const more = o.run && o.run(S); S.ask.result = (typeof more === 'string' && more) || o.res;
    note(S, `${e.title}: ${o.t}.`, o.bad ? 'bad' : '');
    return S.ask.result;
  },
  quiz(S, n) {
    const q = DC.quizById[S.ask.id], ok = n === q.a; S.ask.picked = n; S.ask.ok = ok; S.quiz.total++; S.quiz.asked.push({ id: q.id, ok, n });
    if (ok) { S.quiz.right++; S.quality = clamp(S.quality + .025, 0, 1); S.money += .1; S.spent.extra -= .1; } else S.quality = clamp(S.quality - .01, 0, 1);
    return ok;
  },
  close(S) { S.ask = null; return ''; },
  // "Pull the plug": full = really switch the grid off. The result is calculated in engine/test.js
  test(S, full) { S.test = full ? DC.runTest(S) : { skipped: true, faults: DC.testFaults(S), runs: 0 }; if (!full) { S.marks.push('skipped'); note(S, 'You skipped the big test. Fingers crossed.', 'bad'); DC.finish(S); } return ''; },
  fix(S) { const f = S.test.faults.filter(x => !x.fixed); for (const x of f) { x.fixed = true; pay(S, x.cost * DC.priceLevel(S), 'extra'); if (DC.testFixes[x.id]) DC.testFixes[x.id](S); } const w = Math.max(0, ...f.map(x => x.weeks)); S.week += w; pay(S, w * DC.prices(S).crew, 'team'); late(S, w); note(S, `You repaired what the test found: ${w} week${w === 1 ? '' : 's'}.`); S.test = DC.runTest(S, S.test); return ''; },
  open(S) { DC.finish(S); return ''; },
};

// after a design change, keep the buildings that still fit where they were
DC.keepFitting = keepFitting;
function keepFitting(S) { const keep = {}, units = DC.units(S); for (const u of units) { const p = S.layout[u.id]; if (p && DC.canPlace(S, units, keep, u, p)) keep[u.id] = p; } return keep; }
DC.canPlace = function (S, units, lay, u, p) {
  const [W, H] = S.plot.tiles, [w, h] = DC.size(u, p); if (p.x < 0 || p.y < 0 || p.x + w > W || p.y + h > H) return false;
  for (const v of units) { const q = lay[v.id]; if (v.id === u.id || !q) continue; const [a, b] = DC.size(v, q); if (p.x < q.x + a && q.x < p.x + w && p.y < q.y + b && q.y < p.y + h) return false; }
  return true;
};

// Delays go to the job that holds everybody up
DC.addDelay = function (S, weeks, where) {
  if (S.phase === 'build') { const s = S.build.stages.find(x => x.left > 0) || S.build.stages[S.build.stages.length - 1]; s.left = Math.max(1, s.left + weeks); s.total = Math.max(s.total, s.left); if (weeks > 0) S.delay += weeks; return; }
  const run = id => st(S, id) === 'run', want = where && run(where) ? where : ['permit', 'ground', 'powerA', 'road', 'grid', 'water', 'fibreA'].find(run);
  if (want) { const t = S.prep[want]; t.left = Math.max(1, t.left + weeks); t.total = Math.max(t.total, t.left); } else if (weeks > 0) { S.hold = (S.hold || 0) + weeks; }
  if (weeks > 0) S.delay += weeks;
};
const late = (S, weeks) => { for (let i = 0; i < weeks; i++) if (S.week - i > S.deadline) { pay(S, LATE_FEE, 'extra'); } };

const DONE = { survey: 'The drill crew is finished. Look at the ground report.', ground: 'The ground is flat and firm.', permit: 'Planning permission granted!', road: 'The road is open.', powerA: 'Power line A and the transformer station are ready.', powerB: 'Power line B is ready.', fibreA: 'Fibre route A is connected.', fibreB: 'Fibre route B is connected.', water: 'Water is flowing.', grid: 'The grid company switched you on!', bridge: 'The gas engines are running. You have power before the grid arrives.', plant: 'The on-site power plant is ready.', orders: 'Two very heavy trucks arrive: your transformers are here!' };

// --------------------------------------------------------------- one week passes
DC.tick = function (S) {
  if (S.ask || (S.phase !== 'prep' && S.phase !== 'build')) return;
  const P = DC.prices(S); S.week++;
  pay(S, S.phase === 'build' ? P.crew : P.team, 'team'); late(S, 1);
  if (st(S, 'bridge') === 'done' && st(S, 'grid') !== 'done') pay(S, P.bridge.perWeek, 'extra');
  if (S.hold) S.hold--;
  for (const id of Object.keys(S.prep)) {
    const t = S.prep[id]; if (!t || t.st !== 'run') continue;
    if (--t.left > 0) continue;
    if (id === 'ground' && t.blind && S.plot.ground !== 'good') { surprise(S, t); continue; }
    t.left = 0; t.st = 'done'; note(S, DONE[id], 'good'); finished(S, id);
  }
  if (S.phase === 'build' && !S.ask) buildWeek(S);
  if (S.money < -MAX_LOAN) { S.phase = 'report'; S.broke = true; S.ask = null; note(S, 'The bank stopped the project. The money is gone.', 'bad'); return; }
  if (!S.ask && S.week >= S.nextEvent) DC.askEvent(S);
};
// digging without a survey
function surprise(S, t) {
  const g = DC.ground[S.plot.ground]; t.st = 'todo'; S.prep.survey = { st: 'done', left: 0, total: 1 }; pay(S, .45 * DC.priceLevel(S), 'extra'); S.prep.ground = null; S.marks.push('surprise');
  note(S, `Surprise under the ground: ${g.name.toLowerCase()}! The machines stand still.`, 'bad');
  S.ask = { type: 'info', title: 'Surprise under the ground', text: `${g.found} Without a survey, the excavator found it first. The work so far was useless, and you must start again with the right method.`, mood: 'bad' };
}
function finished(S, id) {
  if (id === 'powerB') S.net.feeds = 2;
  if (id === 'fibreB') S.net.fibres = 2;
  if (id.startsWith('power')) S.net.buried = S.prep.powerA && S.prep.powerA.how === 'under' && (!S.prep.powerB || S.prep.powerB.how === 'under');
  if (id === 'permit' || id === 'road') DC.askQuiz(S, id === 'permit' ? 'site' : 'place');
  if (id === 'orders') heavy(S);
}
// 60-tonne transformers and a gravel road do not mix
function heavy(S) {
  if (!S.prep.road || S.prep.road.how !== 'gravel') return;
  const r = S.prep.road, i = DC.routeInfo(S, 'road', 'asphalt', r.path); pay(S, i.cost * 1.15, 'site'); r.how = 'asphalt'; r.forced = true; DC.addDelay(S, 5); S.marks.push('gravel');
  S.ask = { type: 'info', title: 'The transformer is stuck', text: `Each transformer weighs about 60 tonnes, and your gravel track gives up after 50 metres. You must build a proper road now, in a hurry. It costs $${(i.cost * 1.15).toFixed(1)}M and 5 weeks.`, mood: 'bad' };
  note(S, 'The gravel track was too weak for the transformers.', 'bad');
}
function buildWeek(S) {
  const B = S.build; let s = B.stages.find(x => x.left > 0);
  if (S.hold) return;
  if (s && s.id === 'power' && s.left === s.total && st(S, 'orders') !== 'done') {              // no transformers yet: do the cooling first, then wait
    const c = B.stages.find(x => x.id === 'cooling');
    if (c.left > 0) s = c; else { B.waiting = (B.waiting || 0) + 1; if (B.waiting === 1) note(S, 'The crew has nothing to do: the transformers are not here yet.', 'bad'); return; }
  }
  const all = B.stages.reduce((a, x) => a + x.left, 0), due = Math.max(0, B.total - B.paid) / Math.max(1, all);
  pay(S, due, 'building'); B.paid += due; s.left--; B.now = s.id;
  if (s.left > 0) return;
  const name = DC.STAGES.find(x => x.id === s.id).name; note(S, `${name}: finished.`, 'good');
  if (B.stages.some(x => x.left > 0)) DC.askQuiz(S, s.id);
  else { if (B.total - B.paid > 0) { pay(S, B.total - B.paid, 'building'); B.paid = B.total; } S.phase = 'test'; note(S, 'The building is finished. Now we must prove that it works.', 'good'); }
}
DC.buildProgress = S => !S.build ? 0 : 1 - S.build.stages.reduce((a, s) => a + s.left, 0) / S.build.stages.reduce((a, s) => a + s.total, 0);
DC.stageDone = (S, id) => { const s = S.build && S.build.stages.find(x => x.id === id); return s ? 1 - s.left / s.total : 0; };

// --------------------------------------------------------------- events and questions
DC.askEvent = function (S) {
  const list = DC.events.filter(e => e.phase.includes(S.phase) && !S.seen.includes(e.id) && (!e.when || e.when(S)));
  S.nextEvent = S.week + (S.phase === 'prep' ? 7 : 5) + Math.floor(roll(S) * 5);
  if (!list.length) return;
  let x = roll(S) * list.reduce((a, e) => a + (e.w || 1), 0), e = list[0]; for (const c of list) { x -= c.w || 1; if (x <= 0) { e = c; break; } }
  S.seen.push(e.id); S.ask = { type: 'event', id: e.id };
};
DC.askQuiz = function (S, topic) {
  const done = S.quiz.asked.map(x => x.id), fits = q => !done.includes(q.id) && (!q.when || q.when(S));
  const list = DC.quiz.filter(q => q.on.includes(topic) && fits(q)), from = list.length ? list : DC.quiz.filter(fits); if (!from.length) return;
  const q = from[Math.floor(roll(S) * from.length)]; S.ask = { type: 'quiz', id: q.id, topic };
};
})(globalThis.DC = globalThis.DC || {});
