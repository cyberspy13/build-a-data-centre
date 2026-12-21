// Choosing a country on the world map, then a region and a plot on the map of that country.
(function (DC) {
const { h, app, screens } = DC, WORD = { cost: ['very cheap', 'cheap', 'average', 'expensive', 'very expensive'] };
const step = (v, s) => s.findIndex(x => v < x) < 0 ? s.length : s.findIndex(x => v < x);

// --------------------------------------------------------------- the world
// which side of its pin each name goes, chosen so names cover no other pin or name at most zooms (Europe is crowded)
const SIDE = { us: 'r', ca: 'r', br: 'r', ie: 'l', gb: 'ur', de: 'dl', no: 'ur', is: 'l', ro: 'b', ae: 'l', in: 'r', sg: 'r', jp: 'r', au: 'r', za: 'r', ke: 'r', ua: 'r' };
const LANDS = { x: 130, y: 10, w: 1760, h: 815 };            // the part of the world map that matters
screens.world = function (main) {
  const S = app.S, client = DC.clientById[S.client], W = DC.maps.world, stage = h('div.stage'), panel = h('div.panel', h('div.pad')), body = panel.firstChild; let on = null;
  main.append(h('div.duo', stage, panel));
  const map = new DC.MapView(stage, W, { max: 9, pad: [40, 16, 30, 16], onview: m => m.el.classList.toggle('tight', m.k * m.map.w < 760) });
  map.coast(W.others + Object.values(W.playable).join('')); map.path(W.others, 'ctx'); const shapes = {}, pins = {};
  for (const c of DC.countries) {
    if (W.playable[c.id]) { shapes[c.id] = map.path(W.playable[c.id], 'land'); shapes[c.id].addEventListener('click', () => pick(c.id)); }
    pins[c.id] = map.pin(h('button.pin', { 'aria-pressed': 'false', 'aria-label': c.name, onclick: () => pick(c.id) }, h('i'), h('span.' + (SIDE[c.id] || 'r'), c.name)), ...DC.projectWorld(W, ...c.pin));
  }
  stage.append(h('button.box.space', { onclick: space }, DC.draw('<svg viewBox="0 0 46 38" fill="none" stroke="#17191b" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M17 14h12v11H17z" fill="#ffd23b"/><path d="M2 15h11v9H2zM33 15h11v9H33z" fill="#fff"/><path d="M13 19h4M29 19h4M6 15v9M9.500 15v9M37 15v9M40.500 15v9M23 14V8M19 6a5 5 0 0 1 8 0M23 25v4"/></svg>'), h('b', 'What about space?')), DC.zoomer({ zoom: f => map.zoom(f), home: () => map.fly(LANDS) }));
  const top = Math.max(...DC.countries.map(c => c.wpw)), dirty = Math.max(...DC.countries.map(c => c.co2)), slow = Math.max(...DC.countries.map(c => c.permit)), dear = Math.max(...DC.countries.flatMap(c => c.regions.map(r => r.kwh)));
  const range = (c, k) => [Math.min(...c.regions.map(r => r[k])), Math.max(...c.regions.map(r => r[k]))];
  const bar = (name, text, a, b) => h('div.b', h('span', name), h('span', text), h('i', h('u', { style: { width: Math.max(1.5, (b - a) * 100) + '%', 'margin-left': a * 100 + '%' } })));
  function pick(id) { on = id; for (const k in pins) { pins[k].setAttribute('aria-pressed', k === id); if (shapes[k]) shapes[k].classList.toggle('on', k === id); } draw(); panel.scrollTop = 0; DC.sound('tick'); if (id) map.show(...DC.projectWorld(W, ...DC.countryById[id].pin)); }
  function draw() {
    if (!on) return DC.fill(body, h('h2', 'Where in the world?'), h('p', { style: { margin: '8px 0 14px' } }, `${client.name} needs ${client.mw} MW and gives you $${client.budget}M. Each country has its own prices, weather and laws.`),
      h('div.list', DC.countries.map(c => h('button', { onclick: () => pick(c.id) }, h('b', c.name), h('span.v', `$${c.wpw.toFixed(1)}M per MW`)))), h('p.small.soft', { style: { 'margin-top': '12px' } }, 'The number is the usual price for the building and its machines. Land, roads and power lines come on top.'));
    const c = DC.countryById[on], cost = c.wpw * client.mw, p = range(c, 'kwh'), l = range(c, 'land'), w = range(c, 'wait');
    // the whole plain project on every plot for sale, with the same forecast as the plot itself: land, roads, power, wages and the building
    const all = c.regions.flatMap(r => DC.makePlots(r, S.seed).map(x => client.budget - rough(S, r, x).left)).sort((a, b) => a - b), cheap = all[0], mid = all[all.length >> 1], part = mid / client.budget;
    const verdict = cheap > client.budget ? ['bad', 'Even the cheapest plot is over your budget.'] : part > 1 ? ['bad', 'Most plots are over your budget. Look for a cheap one.'] : part > .9 ? ['bad', 'Very tight. Every extra wish will hurt.'] : part > .78 ? ['', 'Possible, if you choose carefully.'] : ['good', 'Comfortable. There is room for better machines.'];
    DC.fill(body, h('button.back', { onclick: () => pick(null) }, DC.icon('back'), 'All countries'), h('h2', c.name), h('p', { style: { margin: '8px 0 16px' } }, c.blurb),
      h('div.bars', bar('Cost to build', `$${c.wpw.toFixed(1)}M per MW`, 0, c.wpw / top), bar('Electricity', `$${p[0].toFixed(3)} to ${p[1].toFixed(3)} per kWh`, p[0] / dear, p[1] / dear), bar('CO₂ from the grid', `${c.co2} g per kWh`, 0, c.co2 / dirty), bar('Planning permission', `about ${c.permit} weeks`, 0, c.permit / slow), bar('Queue for a grid connection', `${w[0]} to ${w[1]} weeks`, w[0] / 110, w[1] / 110)),
      h('dl.facts', { style: { margin: '14px 0' } }, h('div', h('dt', DC.icon('coin'), 'Land'), h('dd', `$${DC.big(l[0])} to ${DC.big(l[1])} per m²`)), h('div', h('dt', DC.icon('layers'), 'Regions to choose from'), h('dd', String(c.regions.length)))),
      c.rule && h('div.box', { style: { 'margin-bottom': '14px' } }, h('h4', 'Local law: ' + c.rule.title), h('p.small', { style: { 'margin-top': '4px' } }, c.rule.text)),
      h('div.box.wash', h('p', 'A plain project here costs about ', h('b', `$${mid.toFixed(0)}M`), ` of your $${client.budget}M, and $${cheap.toFixed(0)}M on the cheapest plot.`),
        h('p.small.soft', { style: { 'margin-top': '4px' } }, `That is the building, about $${cost.toFixed(0)}M for ${client.mw} MW, plus land, roads, power lines, water, fibre and wages.`),
        h('span.flag' + (verdict[0] ? '.' + verdict[0] : ''), { style: { 'margin-top': '8px', 'white-space': 'normal' } }, verdict[1])),
      h('button.btn.main.wide', { style: { 'margin-top': '16px' }, onclick: () => { DC.act.country(S, on); app.go('land'); } }, 'Open the map of ' + DC.the(c)));
  }
  function space() {
    const racks = Math.ceil(client.mw * 1000 / client.kw), lift = 2.7, fit = Math.floor(client.budget / lift);
    const d = app.dialog([h('h2', 'A data centre in orbit?'), h('p', { style: { margin: '10px 0 14px' } }, 'Several companies are testing it. The sun always shines up there, and nobody complains about the noise. Rivet took a pencil:'),
      h('dl.facts', [['One full server rack', 'about 1,000 kg'], ['A rocket ticket for 1 kg', 'about $2,700'], ['Lifting one rack', `about $${lift.toFixed(1)}M`], [`Racks that ${client.name} needs`, DC.big(racks)], [`Racks you can lift with all your money`, String(fit)]].map(([a, b]) => h('div', h('dt', a), h('dd', b)))),
      h('p', { style: { margin: '14px 0' } }, 'That is before the solar panels (about 3,000 m² for each megawatt) and the radiators (about 1,600 m²), because in space there is no air to carry the heat away.'),
      DC.say('Come back when rockets are 50 times cheaper. Until then: have you seen my seabed? Or my nice old mine?', 'worried'), h('button.btn.main', { style: { 'margin-top': '18px' }, onclick: () => d.close() }, 'Back to Earth')]);
  }
  draw(); map.fly(LANDS, 0); return { leave: () => map.leave() };
};

// --------------------------------------------------------------- the map of one country
const DANGER = ['Earthquakes', 'Floods', 'Storms', 'Volcano', 'Air attacks'], haz = r => Math.max(...r.haz), worst = r => haz(r) ? DANGER.filter((_, i) => r.haz[i] === haz(r)).join(', ') : 'None';
const LAYERS = [
  { id: 'land', name: 'Land', icon: 'coin', v: r => r.land, t: r => '$' + DC.big(r.land), steps: [60, 200, 700, 2000], ends: ['cheap', 'expensive'], note: 'US$ per m² of land with services' },
  { id: 'kwh', name: 'Electricity', icon: 'power', v: r => r.kwh, t: r => '$' + r.kwh.toFixed(3), steps: [.06, .08, .105, .14], ends: ['cheap', 'expensive'], note: 'US$ per kWh for a large user' },
  { id: 'wait', name: 'Grid queue', icon: 'clock', v: r => r.wait, t: r => r.wait + ' weeks', steps: [35, 50, 70, 90], ends: ['short', 'long'], note: 'Weeks until a big grid connection' },
  { id: 'temp', name: 'Climate', icon: 'temp', v: r => r.t[0], t: r => Math.round(r.t[0]) + ' °C', steps: [6, 11, 18, 24], ends: ['cold', 'hot'], note: 'Average temperature of the year' },
  { id: 'water', name: 'Water', icon: 'water', v: r => r.water, t: r => ['plenty', 'enough', 'limited', 'scarce', 'very scarce'][r.water - 1], steps: [2, 3, 4, 5], ends: ['plenty', 'very scarce'], note: 'How hard it is to get water' },
  { id: 'risk', name: 'Dangers', icon: 'risk', v: haz, t: worst, steps: [1, 2, 3], ends: ['calm', 'severe'], note: c => 'Earthquakes, floods, storms, volcanoes' + (c.regions.some(r => r.haz[4]) ? ', air attacks' : '') },
  { id: 'ms', name: 'Internet', icon: 'net', v: r => r.ms, t: r => r.ms + ' ms', steps: [5, 10, 18, 30], ends: ['close to users', 'far away'], note: 'Delay to many internet users' },
];
const RAMP = ['#ffffff', '#e6e9ea', '#c6cccf', '#9ca4a7', '#737b7f'];
// what a whole project would cost on this plot, with a plain design
const roughs = new Map(); const rough = DC.rough = function (S, region, plot) {
  const key = S.client + plot.id + plot.seed; if (!roughs.has(key)) { const T = { ...S, region: region.id, country: region.country, plot, phase: 'prep', week: 0, money: S.budget - plot.cost, design: null, layout: null, prep: {}, build: null, net: { feeds: 1, fibres: 1, shared: 0, buried: false } }, f = DC.forecast(T); roughs.set(key, { left: f.left, end: f.end, land: plot.cost, building: f.building, other: f.still - f.building }); }
  return roughs.get(key);
};

screens.land = function (main) {
  const S = app.S, client = DC.clientById[S.client], country = DC.countryById[S.country], M = DC.maps[country.id], stage = h('div.stage'), panel = h('div.panel', h('div.pad')), body = panel.firstChild;
  let layer = LAYERS[0], region = null, plot = null, preview = null; main.append(h('div.duo', stage, panel));
  const map = new DC.MapView(stage, M, { max: 16, pad: [74, 24, 40, 24], onview: () => spread() }), shapes = {}, all = country.regions.map(r => M.regions[r.id]).join('');
  map.coast(M.context + all + (M.closed || '')); map.path(M.context, 'ctx'); map.fade(); for (const r of country.regions) { shapes[r.id] = map.path(M.regions[r.id], 'land'); shapes[r.id].addEventListener('click', () => open(r)); }
  if (country.id === 'ca') map.fade([2]);                     // the Arctic islands of Canada do not fit on the map
  if (M.closed) { map.hatch('shut'); map.path(M.closed, 'shut').addEventListener('click', () => app.toast(`${country.shut.why}: no land is for sale here.`)); }   // part of the country, but not for sale
  const chips = h('div.layers', { role: 'group', 'aria-label': 'What the map shows' }, LAYERS.map(l => h('button.chip', { 'aria-pressed': String(l === layer), onclick: e => { layer = l; for (const c of chips.children) c.setAttribute('aria-pressed', c === e.currentTarget); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); paint(); if (!region) list(); } }, DC.icon(l.icon), l.name))), legend = h('div.legend');
  stage.append(chips, legend, DC.zoomer({ zoom: f => map.zoom(f), home: () => region ? look() : map.whole() }));
  const plotsOf = r => DC.makePlots(r, S.seed), at = r => DC.project(M, ...r.at);

  function paint() {
    for (const r of country.regions) { const p = shapes[r.id]; p.classList.toggle('on', r === region); p.classList.toggle('dim', !!region && r !== region); p.style.fill = r === region ? '' : RAMP[step(layer.v(r), layer.steps)]; }
    map.clear(); legend.hidden = !!region && map.w < 560; legend.replaceChildren(h('div.note', typeof layer.note === 'function' ? layer.note(country) : layer.note), h('div.ramp', RAMP.slice(0, layer.steps.length + 1).map(c => h('i', { style: { background: c } }))), h('div.ends', h('span', layer.ends[0]), h('span', layer.ends[1])));
    if (!region) {
      for (const r of country.regions) map.pin(h('div.rlabel', h('b', h('span.hub', map.w < 560 ? '' : r.hub + ' '), layer.t(r))), ...at(r));
      if (M.closed) map.pin(h('div.rlabel.shut', h('b', 'Not for sale', h('small', country.shut.why))), ...DC.project(M, ...country.shut.at));
      untangle(); return;
    }
    for (const c of country.cities) map.pin(h('div.city', h('i'), h('span', c[0])), ...DC.project(M, c[1], c[2]));
    for (const p of plotsOf(region)) map.pin(h('button.sale', { 'aria-pressed': String(p === plot), 'aria-label': `${p.name}, ${DC.kinds[p.kind].name}, ${DC.money(p.cost)}`, onclick: () => choose(p) }, h('b', DC.icon(p.kind), DC.money(p.cost)), h('i')), p.x, p.y);
    spread();
  }
  // labels must not cover each other
  function untangle() { const done = []; for (const i of map.items) { let [x, y] = map.px(i.x, i.y); const b = i.el.firstChild, w = b.offsetWidth, t = b.offsetHeight; let dy = 0; for (let k = 0; k < 9; k++) { const hit = done.find(q => Math.abs(q[0] - x) < (q[2] + w) / 2 + 3 && Math.abs(q[1] - y - dy) < t + 2); if (!hit) break; dy = hit[1] - y + (k % 2 ? -1 : 1) * (t + 3) * (hit[1] > y + dy ? -1 : 1); } b.style.marginTop = dy + 'px'; done.push([x, y + dy, w]); } }
  // each price flag looks for a free side of its dot: above, below, right or left
  function spread() {
    map.el.classList.toggle('tight', map.w < 560); if (!region) { if (map.items.length) untangle(); return; }
    const done = [], sales = map.items.filter(i => i.el.classList.contains('sale')).map(i => [i, ...map.px(i.x, i.y)]);
    for (const [i, x, y] of sales) {
      const b = i.el.firstChild, w = b.offsetWidth, t = b.offsetHeight, up = 13 + t / 2, side = 15 + w / 2;
      const bad = ([, dx, dy]) => {
        const X = x + dx, Y = y + dy; let n = X - w / 2 < 4 || X + w / 2 > map.w - 4 || Y - t / 2 < 64 || Y + t / 2 > map.h - 4 ? 2 : 0;
        for (const q of done) if (Math.abs(q[0] - X) < (q[2] + w) / 2 + 3 && Math.abs(q[1] - Y) < t + 3) n += 3; for (const [j, p, q] of sales) if (j !== i && Math.abs(p - X) < w / 2 + 6 && Math.abs(q - Y) < t / 2 + 5) n += 1; return n;
      };
      const s = [['up', 0, -up], ['down', 0, up], ['right', side, 0], ['left', -side, 0]].reduce((a, c) => bad(c) < bad(a) ? c : a); i.el.dataset.side = s[0]; b.style.left = s[1] + 'px'; b.style.top = s[2] + 'px'; done.push([x + s[1], y + s[2], w]);
    }
  }
  const look = () => { const b = DC.pathBox(M.regions[region.id]), ps = plotsOf(region); let x = b.x, y = b.y, X = b.x + b.w, Y = b.y + b.h; for (const p of ps) { x = Math.min(x, p.x); X = Math.max(X, p.x); y = Math.min(y, p.y); Y = Math.max(Y, p.y); } const g = Math.max(X - x, Y - y) * .08; map.fly({ x: x - g, y: y - g, w: X - x + 2 * g, h: Y - y + 2 * g }); };
  const drop = () => { if (preview) preview.leave(); preview = null; };

  function list() {
    drop(); const sorted = country.regions.slice().sort((a, b) => layer.v(a) - layer.v(b));
    DC.fill(body, h('button.back', { onclick: () => { S.phase = 'country'; S.country = null; app.go('world'); } }, DC.icon('back'), 'World map'), h('h2', country.name), h('p', { style: { margin: '8px 0 14px' } }, 'Choose a region on the map or in this list. The buttons above the map show what each place is like.'),
      h('div.list', sorted.map(r => h('button', { onclick: () => open(r) }, h('b', r.name), h('span.v', layer.t(r)), h('small', 'near ' + r.hub)))), country.rule && h('div.box', { style: { 'margin-top': '16px' } }, h('h4', 'Local law: ' + country.rule.title), h('p.small', { style: { 'margin-top': '4px' } }, country.rule.text)));
    panel.scrollTop = 0;
  }
  function open(r) { if (region === r) return; region = r; plot = null; paint(); look(); facts(); DC.sound('tick'); }
  function facts() {
    drop(); const r = region, c = DC.climate(r), row = (icon, name, v, small) => h('div', h('dt', DC.icon(icon), name), h('dd', v, small && h('small', small)));
    const danger = r.haz.map((v, i) => v ? `${DANGER[i].toLowerCase()} (${['', 'some', 'serious', 'severe'][v]})` : '').filter(Boolean);
    DC.fill(body, h('button.back', { onclick: () => { region = null; plot = null; paint(); map.whole(); list(); } }, DC.icon('back'), 'All of ' + DC.the(country)), h('h2', r.name), h('p', { style: { margin: '8px 0 12px' } }, r.note),
      h('h3', 'Land for sale'), h('div.list', { style: { margin: '8px 0 18px' } }, plotsOf(r).map(p => { const f = rough(S, r, p); return h('button', { onclick: () => choose(p) }, h('b', DC.icon(p.kind), p.name), h('span.v', DC.money(p.cost)), h('small', `${DC.kinds[p.kind].name}. ${DC.kinds[p.kind].short}.`, f.left < 0 && h('span.flag.bad', { style: { 'margin-left': '8px' } }, 'over budget'))); })),
      h('h3', 'What it is like here'), h('dl.facts', { style: { 'margin-top': '6px' } },
        row('coin', 'Land near ' + r.hub, `$${DC.big(r.land)} per m²`, WORD.cost[step(r.land, LAYERS[0].steps)]), row('power', 'Electricity', `$${r.kwh.toFixed(3)} per kWh`, WORD.cost[step(r.kwh, LAYERS[1].steps)]), row('clock', 'Queue for the grid', DC.weeks(r.wait)),
        row('risk', 'Power cuts', r.out < 1 ? `about ${Math.round(r.out * 10)} in 10 years` : `about ${Math.round(r.out)} per year`), row('leaf', 'CO₂ of the grid', `${r.co2} g per kWh`), row('temp', 'Temperature', `${Math.round(r.t[0])} °C on average`, `${Math.round(c.hottest)} °C on the hottest day. ${Math.round(c.freeHours * 100)}% of the year is cool enough for free cooling.`),
        row('water', 'Water', LAYERS[4].t(r)), row('net', 'Delay to users', r.ms + ' ms'), row('fibre', 'Fibre network', ['poor', 'basic', 'good', 'very good', 'excellent'][r.fibre - 1]), row('safe', 'Dangers', danger.length ? danger.join(', ') : 'nothing special')));
    panel.scrollTop = 0;
  }
  function choose(p) { plot = p; for (const i of map.items) if (i.el.classList.contains('sale')) i.el.setAttribute('aria-pressed', i.x === p.x && i.y === p.y); details(); DC.sound('tick'); }
  function details() {
    drop(); const r = region, p = plot, k = DC.kinds[p.kind], f = rough(S, r, p), basic = DC.basicDesign({ ...S, region: r.id, country: r.country, plot: p }), row = (icon, name, v, small) => h('div', h('dt', DC.icon(icon), name), h('dd', v, small && h('small', small)));
    const wait = Math.max(8, Math.round(r.wait * p.waitK)), total = f.land + f.other + f.building, over = f.left < 0, all = Math.max(client.budget, total), seg = [['Land', f.land, '#17191b'], ['Roads, power, team', f.other, '#737b7f'], ['Building', f.building, '#b4bbbe'], ...(over ? [] : [['Left', f.left, '#ffd23b']])];
    const view = h('div.view', { role: 'img', 'aria-label': 'Picture of the plot and its surroundings' });
    DC.fill(body, h('button.back', { onclick: () => { plot = null; for (const i of map.items) if (i.el.classList.contains('sale')) i.el.setAttribute('aria-pressed', 'false'); facts(); } }, DC.icon('back'), r.name), h('h2', p.name), h('p', { style: { margin: '6px 0 12px' } }, h('b', k.name + '. '), k.text), view,
      h('div', { style: { display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', margin: '14px 0 6px', gap: '12px', 'flex-wrap': 'wrap' } }, h('span.big', DC.money(p.cost)), h('span.soft', `${p.tiles[0] * 20} × ${p.tiles[1] * 20} m, ${(p.area / 10000).toFixed(1)} hectares`)),
      h('dl.facts', row('road', 'Road', DC.km(p.km.road)), row('power', 'Power line', DC.km(p.km.power), `${p.feeds === 2 ? 'Two grid stations' : 'Only one grid station'} in reach. Queue: about ${DC.weeks(wait)}.`), row('fibre', 'Fibre', DC.km(p.km.fibre)), row('water', 'Water pipe', DC.km(p.km.water)), p.km.sea && row('sea', 'Sea cable', DC.km(p.km.sea)),
        row('people', 'Neighbours', ['almost nobody', 'a few houses', 'many houses'][Math.min(2, p.near)]), row('risk', 'Flood map', ['dry', 'a small part can flood', 'a large part can flood'][p.flood]), p.kind === 'mine' && row('temp', 'Rock temperature', p.hot ? 'more than 40 °C' : `about ${Math.round(p.cold != null ? p.cold : r.t[0] + 1)} °C`), p.cold != null && row('temp', p.kind === 'sea' ? 'Sea water' : 'Cold water nearby', `about ${Math.round(p.cold)} °C`)),
      h('p.box.wash', { style: { margin: '12px 0' } }, h('b', 'On a walk you notice: '), p.sign),
      h('h4', { style: { margin: '16px 0 8px' } }, `A plain project here, of your $${client.budget}M`), h('div.split-bar', { role: 'img', 'aria-label': seg.map(s => `${s[0]} ${DC.money(s[1])}`).join(', ') }, seg.map(s => h('i', { title: `${s[0]}: ${DC.money(s[1])}`, style: { flex: `${Math.max(.001, s[1] / all)} 1 0`, background: s[2] } }))),
      h('div.key', { style: { margin: '8px 0 10px' } }, seg.map(s => h('span', h('i', { style: { background: s[2] } }), `${s[0]} ${DC.money(s[1])}`))),
      h('div.row', { style: { gap: '8px' } }, h('span.flag.' + (over ? 'bad' : 'good'), DC.icon(over ? 'bang' : 'check'), over ? `About ${DC.money(-f.left)} over the budget` : `About ${DC.money(f.left)} left`), h('span.flag' + (f.end > client.weeks ? '.bad' : ''), DC.icon(f.end > client.weeks ? 'bang' : 'check'), `Ready in week ${f.end} of ${client.weeks}`)),
      h('p.small.soft', { style: { margin: '9px 0 14px' } }, `A quick estimate with a normal ${DC.option(basic, 'structure').name.toLowerCase().replace('one-floor ', '')} and no bad surprises.${country.rule ? ' It does not include what the local law asks for.' : ''}`),
      over && DC.say(f.left < -25 ? 'Boss, this will ruin us. I would look at another place.' : 'This is tight. You would have to save money somewhere.', f.left < -25 ? 'bad' : 'worried'),
      h('div.foot.in', h('button.btn.main.wide', { onclick: () => app.confirm(`Buy “${p.name}”?`, `The price is ${DC.money(p.cost)}. You cannot give it back.`, 'Buy the land', () => { DC.act.buy(S, r.id, p); DC.sound('cash'); app.news(); app.go('site'); }) }, `Buy this land for ${DC.money(p.cost)}`)));
    panel.scrollTop = 0; preview = new DC.Stage(view, { quiet: true }); preview.pace = 0; preview.show({ ...S, region: r.id, country: r.country, plot: p, phase: 'look', design: null, layout: null, prep: {}, build: null }, { whole: true });
  }
  paint(); list(); return { leave: () => { drop(); map.leave(); } };
};
})(globalThis.DC = globalThis.DC || {});
