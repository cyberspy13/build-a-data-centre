// The building site: the picture on the left, the jobs on the right, and two tools (draw a route, place the buildings).
(function (DC) {
const { h, app, screens } = DC, st = (S, id) => DC.state(S, id);
const NOW = {
  ground: 'Excavators dig, and crews pour concrete. The cable pipes go in first, because nobody wants to open the floor again later.', frame: 'Columns and beams go up. Each one is checked with a laser, because racks do not like crooked floors.', shell: 'Roof and walls close the building. Only a dry building may receive the expensive machines.',
  power: 'Transformers, switchgear, UPS and generators arrive. About half of all the money sits in this step.', cooling: 'Chillers, pumps and kilometres of pipe. Every weld is tested under pressure before any water goes near a server.', fitout: 'Racks, cable trays, aisle doors, fibre, sensors and thousands of labels.', check: 'Engineers test every machine alone, and then all of them together.',
};
const CHAT = {
  ground: 'I love this part. Big holes, big machines, and nobody asks for a password yet.', frame: 'Two weeks ago this was nothing. Now we hang steel in the sky.', shell: 'Close the roof before it rains. Then I will sleep better, and so will the servers.',
  power: 'Forty people pull cables now. Please do not call them electricians for small things.', cooling: 'We fill the pipes with pressure and wait. If nothing drips, we smile.', fitout: 'Dust is the enemy now. Everybody wipes their boots, also the boss.', check: 'Now we press every button. Except the red one.',
};
// one line of advice from Rivet
function advice(S) {
  const todo = id => st(S, id) === 'todo', rule = DC.countryById[S.country].rule, onsite = rule && rule.id === 'onsite', P = DC.prices(S), special = ['mine', 'sea'].includes(S.plot.kind), c = DC.checklist(S);
  if (S.phase === 'build') return S.build.waiting && st(S, 'orders') === 'run' ? ['The crew drinks coffee until the transformers arrive. We ordered them too late.', 'worried'] : st(S, 'fibreB') === 'todo' && DC.downtime(S).parts.network > 60 ? ['One digger could cut our only fibre. A second route is cheap, and there is still time.', 'worried'] : DC.forecast(S).end > S.deadline ? ['We will miss the date in the contract. The client has started to count the days.', 'worried'] : DC.forecast(S).left < 0 ? ['The money will not last until the end. We will need the bank, so please no more surprises.', 'worried'] : [CHAT[S.build.now] || 'Looks good, boss.', 'happy'];
  if (c.ready) return ['The road is open, the power is here and the papers are signed. Let us dig!', 'happy'];
  if (todo('survey') && todo('ground') && !special) return ['Look at the ground first. A survey costs almost nothing, and a surprise costs a fortune.', 'ok'];
  if (st(S, 'survey') === 'done' && todo('ground')) return ['The ground report is here. Tell me how we prepare the site.', 'ok'];
  if (!onsite && todo('grid')) return [`Join the queue for the grid today. It is ${DC.weeks(P.grid.weeks)} long, and waiting is almost free.`, 'worried'];
  if (onsite && todo('plant')) return ['The law says: bring your own power. The plant takes 22 weeks, so let us begin.', 'ok'];
  const n = DC.undecided(S).length; if (n) return [`${n === 1 ? 'One decision is' : n + ' decisions are'} still open in the design room. Nobody can draw the building until you make them.`, 'worried'];
  if (!S.signed) return ['The planners and the transformer factory both want a signed design. They are the slowest people I know.', 'worried'];
  if (todo('orders')) return [`Order the transformers now. They need ${DC.weeks(DC.orderInfo(S).weeks)}, and nothing works without them.`, 'worried'];
  if (todo('permit')) return ['The design is signed, so send the papers to the planning office.', 'ok'];
  for (const [id, t] of [['road', 'No trucks without a road. Let us draw one.'], ['powerA', 'We need a power line from the grid station to our plot.'], ['water', 'People, fire fighters and some cooling systems need water.'], ['fibreA', 'A data centre without fibre is just a very warm house.']]) if (todo(id)) return [t, 'ok'];
  if (!onsite && st(S, 'grid') === 'run' && todo('bridge') && S.prep.grid.left > 30 && c.done >= 5) return [`The grid needs ${DC.weeks(S.prep.grid.left)} more. Gas engines would give us power in 8 weeks, but they are not cheap.`, 'worried'];
  return ['All crews are busy. Press play and watch.', 'happy'];
}

screens.site = function (main, arg) {
  const S = app.S, site = () => DC.makeSite(S), box = h('div.stage'), panel = h('div.panel'); let tab = 'jobs', open = null, tool = null, live = [], sig = '';
  const week = h('div.wk'), clock = h('div.float.clock', { role: 'group', 'aria-label': 'Clock' }, [['pause', 'Pause'], ['play', 'Normal speed'], ['fast', 'Fast'], ['faster', 'Very fast']].map(([i, t], n) => h('button', { 'aria-label': t, title: t, onclick: () => app.play(n) }, DC.icon(i))), week);
  main.append(h('div.duo', box, panel));
  const stage = new DC.Stage(box, { tap, grab, drag, drop, key, hover }), scene = stage.scene; stage.cv.setAttribute('aria-label', 'The building site. Drag to move, use the wheel or two fingers to zoom.'); box.append(clock, DC.zoomer(stage)); stage.show(S);

  // ------------------------------------------------------------- building blocks of the panel
  const money = DC.money, act = (name, sub, cost, weeks, run, o = {}) => h('button.btn.two' + (o.main ? '.main' : ''), { onclick: run, disabled: !!o.off }, h('span', name, h('span.sub', o.off || sub)), h('span.price', cost != null && money(cost), weeks != null && h('span.sub', DC.weeks(weeks))));
  const pct = t => Math.round((1 - t.left / t.total) * 100);
  const running = (id, text) => { const t = S.prep[id], bar = h('i', { style: { width: pct(t) + '%' } }), w = h('b'), set = () => { const x = S.prep[id]; if (!x) return; bar.style.width = pct(x) + '%'; w.textContent = DC.weeks(Math.ceil(x.left)) + ' left'; }; set(); live.push(set); return h('div', h('div', { style: { display: 'flex', 'justify-content': 'space-between', gap: '12px', 'margin-bottom': '5px' } }, h('span', text), w), h('div.track', bar)); };
  const did = (problem, sound) => { const ok = app.did(problem); if (ok) DC.sound(sound || 'tick'); return ok; };
  const plan = (u, name, main = true) => { const a = DC.autoRoute(S, u), P = DC.prices(S); return act(name, `Cheapest way: ${DC.km(a.km)}`, a.cost + (u === 'powerA' ? P.station : u === 'powerB' ? P.station2 : 0), a.weeks + (u === 'powerA' ? 6 : 0), () => startRoute(u), { main }); };
  const part = (u, title, text, extra) => [h('h4', title, st(S, u) === 'done' && h('span.flag.good', DC.icon('check'), 'ready')), h('p', text), st(S, u) === 'run' ? running(u, 'Crews are working') : st(S, u) === 'todo' ? extra : null];

  const JOBS = {
    design: { icon: 'design', state: () => { const n = DC.undecided(S).length; return n ? ['todo', n === 1 ? '1 decision open' : n + ' decisions open'] : S.signed ? ['done', 'signed'] : ['todo', S.layout && DC.checkLayout(S).ready ? 'ready to sign' : 'to do']; }, body: () => {
      if (S.signed) return [h('p', 'Signed. The planners and the factories work with these drawings.'), h('button.btn.wide', { onclick: () => app.confirm('Open the design again?', 'The architects charge $0.25M, and the planning office must read the new drawings.', 'Open it', () => { if (did(DC.act.reopen(S))) app.go('design'); }) }, 'Change the design')];
      const c = S.layout && DC.checkLayout(S), o = DC.operation(S), open = DC.undecided(S), all = DC.decisions(S);
      if (open.length) return [h('p', `You have made ${all - open.length} of ${all} decisions. The architects need all of them before anybody can place a building.`), h('p.small.soft', { style: { margin: '6px 0 12px' } }, `Still open: ${DC.undecidedText(S)}.`), h('button.btn.main.wide', { onclick: () => app.go('design') }, DC.icon('design'), 'Open the design room')];
      return [h('p', `All decisions are made: PUE ${o.pue.toFixed(2)}, ${money(DC.buildCost(S).total)} to build.`), h('button.btn.wide', { onclick: () => app.go('design') }, DC.icon('design'), 'Open the design room'), h('button.btn.wide' + (c && c.ready ? '' : '.main'), { onclick: startLayout }, DC.icon('layers'), 'Place the buildings'), c && c.ready && h('button.btn.dark.wide', { onclick: () => did(DC.act.sign(S), 'good') }, 'Sign the design')];
    } },
    ground: { icon: 'ground', state: () => st(S, 'ground') === 'done' ? ['done', 'ready'] : st(S, 'ground') === 'run' ? ['run', 'ground'] : st(S, 'survey') === 'run' ? ['run', 'survey'] : ['todo', st(S, 'survey') === 'done' ? 'report is here' : 'to do'], body: () => {
      const P = DC.prices(S), special = ['mine', 'sea'].includes(S.plot.kind), g = DC.ground[S.plot.ground], t = S.prep.ground;
      if (st(S, 'ground') === 'done') return [h('p', `${t.method}: done. The site is flat and firm.`)];
      if (st(S, 'ground') === 'run') return [running('ground', t.method), t.blind && h('p.soft', 'Nobody has looked into the ground. Cross your fingers.')];
      if (st(S, 'survey') === 'run') return [running('survey', 'The drill crew takes samples')];
      if (special || st(S, 'survey') === 'done') return [h('h4', 'Ground report: ' + g.name.toLowerCase()), h('p', g.found), ...g.fix.map((f, n) => { const p = P.ground(f); return act(f[0], f[1], p.cost, p.weeks, () => did(DC.act.ground(S, n)), { main: !n }); })];
      const p = P.ground(DC.ground.good.fix[0]);
      return [h('p', 'What is hiding under the grass? When you walked here, you noticed: ', h('b', S.plot.sign)), act('Order a ground survey', 'Drill, take samples, read old maps', P.survey.cost, P.survey.weeks, () => did(DC.act.survey(S)), { main: true }), act('Skip it and start to dig', 'Saves two weeks, if you are lucky', p.cost, p.weeks, () => did(DC.act.ground(S, 0)))];
    } },
    permit: { icon: 'permit', state: () => st(S, 'permit') === 'done' ? ['done', 'granted'] : st(S, 'permit') === 'run' ? ['run', ''] : ['todo', S.signed ? 'to do' : 'needs the design'], body: () => {
      if (st(S, 'permit') === 'done') return [h('p', 'You may build.')]; if (st(S, 'permit') === 'run') return [running('permit', 'The planners read your papers')];
      const P = DC.prices(S).permit, a = DC.permitWeeks(S), b = DC.permitWeeks(S, true), off = S.signed ? '' : 'Sign the design first';
      return [h('p', `In ${DC.the(DC.countryById[S.country])}, this usually takes about ${DC.weeks(DC.countryById[S.country].permit)}.`), a.why.length > 0 && h('ul', a.why.map(([v, t]) => h('li', `${v > 0 ? 'Slower' : 'Faster'}: ${t}`))), act('Send the papers', 'Drawings, noise study, traffic study', P.cost, a.weeks, () => did(DC.act.permit(S, false)), { main: true, off }), act('First coffee with the neighbours', 'People who were asked protest less', P.cost + P.talk, b.weeks, () => did(DC.act.permit(S, true)), { off })];
    } },
    road: { icon: 'road', state: () => one('road'), body: () => {
      if (st(S, 'road') === 'run') return [running('road', 'Crews are building the road')];
      if (st(S, 'road') === 'done') return [h('p', S.prep.road.how === 'gravel' ? 'A gravel track. Cars are fine, but a 60-tonne transformer is another story.' : 'A heavy road. Every truck can come.'), S.prep.road.how === 'gravel' && plan('road', 'Upgrade it to a heavy road')];
      return [h('p', 'No road, no trucks. Choose a way from the main road to your gate.'), plan('road', 'Plan the road')];
    } },
    power: { icon: 'power', state: () => { const c = DC.checklist(S).list.find(x => x.id === 'power'); return c.done ? ['done', 'ready'] : c.run ? ['run', 'power'] : ['todo', 'to do']; }, body: () => {
      const P = DC.prices(S), rule = DC.countryById[S.country].rule, onsite = rule && rule.id === 'onsite', g = st(S, 'grid');
      return [...part('powerA', 'Line and transformer station', 'A power line from the grid station to your plot, and a station that makes the voltage smaller.', plan('powerA', 'Plan power line A')),
        ...(onsite ? part('plant', 'Your own power plant', rule.text, act('Build the power plant', 'Gas engines and batteries on your land', P.plant.cost, P.plant.weeks, () => did(DC.act.plant(S)), { main: true })) :
          [h('h4', 'Connection to the grid', g === 'done' && h('span.flag.good', DC.icon('check'), 'ready')), h('p', 'A line is not enough. The grid company must also have free power for you.'), g === 'run' ? running('grid', 'You are in the queue') : g === 'todo' && act('Join the queue', 'Forms, studies and patience', P.grid.cost, P.grid.weeks, () => did(DC.act.grid(S)), { main: true }),
            ...(g !== 'done' || st(S, 'bridge') !== 'todo' ? part('bridge', 'Gas engines, until the grid comes', st(S, 'bridge') === 'done' ? 'They run day and night, and they burn money.' : 'Optional. You pay for the engines, and then for gas every week.', act('Rent gas engines', `Then ${money(P.bridge.perWeek)} per week until the grid is ready`, P.bridge.cost, P.bridge.weeks, () => did(DC.act.bridge(S)))) : [])]),
        ...second()];
    } },
    water: { icon: 'water', state: () => one('water'), body: () => st(S, 'water') === 'done' ? [h('p', 'Water is flowing.')] : st(S, 'water') === 'run' ? [running('water', 'Crews are laying the pipe')] : [h('p', 'For people, for fire fighting and maybe for cooling.'), plan('water', 'Plan the water pipe')] },
    fibre: { icon: 'fibre', state: () => one('fibreA'), body: () => [...part('fibreA', 'Fibre route A', 'The cable that connects your servers with the world.', plan('fibreA', 'Plan fibre route A')), ...fibre2()] },
    orders: { icon: 'orders', state: () => { const s = st(S, 'orders'); return s === 'done' ? ['done', 'delivered'] : s === 'run' ? ['done', 'orders'] : ['todo', S.signed ? 'to do' : 'needs the design']; }, body: () => {
      if (st(S, 'orders') === 'done') return [h('p', 'Transformers and switchgear are on your site.')]; if (st(S, 'orders') === 'run') return [h('p', 'You can start to build before they arrive, but the power systems must wait for them.'), running('orders', 'The factory is working')];
      const o = DC.orderInfo(S); return [h('p', `Transformers and switchgear are built to order. You chose: ${DC.low(DC.option(S.design, 'orders').name)}. You pay ${money(o.deposit)} now, as the first part of the building cost.`), act('Order them', 'The slowest delivery of the whole project', o.deposit, o.weeks, () => did(DC.act.orders(S)), { main: true, off: S.signed ? '' : 'Sign the design first' })];
    } },
  };
  const one = id => { const s = st(S, id); return [s, s === 'done' ? 'ready' : s === 'run' ? id : 'to do']; };
  const second = () => site().nodes.powerB ? part('powerB', 'A second power line', st(S, 'powerB') === 'done' ? 'Two stations feed your site. One can fail.' : 'Optional. It comes from a different grid station, so one storm cannot switch you off.', plan('powerB', 'Plan power line B', false)) : [h('p.soft', 'Only one grid station is close enough, so there can be no second line here.')];
  const fibre2 = () => { const two = st(S, 'fibreB') !== 'todo', s = S.net.shared; return part('fibreB', 'Fibre route B', two ? (s < .12 ? 'It never touches route A. Perfect.' : `${Math.round(s * 100)}% of it runs next to route A. One digger could cut both.`) : 'Optional, but the client and your uptime will love it. Keep it away from route A.', plan('fibreB', 'Plan fibre route B', false)); };

  // ------------------------------------------------------------- the normal panel
  const key0 = () => [S.phase, S.signed, S.net.feeds, S.net.fibres, S.build && S.build.now, !!(S.build && S.build.waiting), tab, open, tab === 'diary' && S.log[0] && S.log[0].text, ...Object.keys(S.prep).map(k => k + st(S, k))].join();
  function draw() {
    live = []; sig = key0(); const y = panel.scrollTop; if (tool === 'route') return routePanel(); if (tool === 'layout') return layoutPanel();
    const tabs = h('div.tabs', { role: 'tablist' }, [['jobs', S.phase === 'build' ? 'Work' : 'Jobs'], ['project', 'Project'], ['diary', 'Diary']].map(([id, t]) => h('button', { role: 'tab', 'aria-selected': String(tab === id), onclick: () => { tab = id; draw(); panel.scrollTop = 0; } }, t)));
    DC.fill(panel, tabs, tab === 'diary' ? diary() : tab === 'project' ? project() : S.phase === 'build' ? building() : jobs()); panel.scrollTop = y; tick();
  }
  function jobs() {
    const names = Object.fromEntries(DC.checklist(S).list.map(x => [x.id, x.name])), c = DC.checklist(S), a = advice(S);
    return [h('div.pad', { style: { 'padding-bottom': '14px' } }, DC.say(...a)), Object.entries(JOBS).map(([id, j]) => {
      const [s, text] = j.state(), on = open === id, mark = DC.mark(s), stt = h('span.stt'), t = () => { const p = { survey: 'survey', ground: 'ground', road: 'road', water: 'water', fibreA: 'fibreA', orders: 'orders' }[text] || (id === 'permit' && s === 'run' ? 'permit' : ''), x = p && S.prep[p]; if (text === 'power') { const r = ['powerA', 'grid', 'bridge', 'plant'].filter(k => st(S, k) === 'run').map(k => Math.ceil(S.prep[k].left)); stt.textContent = r.length ? DC.weeks(Math.max(...r)) : ''; } else stt.textContent = x && x.st === 'run' ? (text === 'orders' ? 'arrive in ' : '') + DC.weeks(Math.ceil(x.left)) : text; if (s === 'run' && x) mark.style.setProperty('--p', pct(x)); else if (s === 'run') mark.style.setProperty('--p', 50); };
      t(); live.push(t); return h('section.job' + (on ? '.open' : ''), { 'data-st': s }, h('button', { 'aria-expanded': String(on), onclick: () => { open = on ? null : id; draw(); } }, mark, DC.icon(j.icon), h('span.nm', names[id]), stt), on && h('div.body', j.body()));
    }), h('div.foot', h('button.btn.wide' + (c.ready ? '.main' : ''), { disabled: !c.ready, onclick: begin }, c.ready ? 'Start the construction' : `Start the construction (${c.done} of 8 ready)`))];
  }
  function begin() { const f = DC.forecast(S); app.confirm('Start the construction?', `The building costs ${money(f.total + f.parts.filter(p => p[0] === 'cables').reduce((a, p) => a + p[1], 0))} and takes about ${DC.weeks(f.weeks)}. The design can no longer be changed.`, 'Dig!', () => { if (did(DC.act.breakGround(S), 'good')) { open = null; scene.refresh(); draw(); app.play(1); } }); }
  function building() {
    const B = S.build, bar = h('i'), pc = h('b.big'), a = advice(S), set = () => { const p = DC.buildProgress(S) * 100; bar.style.width = p + '%'; pc.textContent = Math.round(p) + '%'; }; live.push(set); set();
    const late = st(S, 'orders') === 'run' && B.stages.find(x => x.id === 'power').left > 0;
    return [h('div.pad.stack', DC.say(...a), h('div', { style: { display: 'flex', 'justify-content': 'space-between', 'align-items': 'end', 'margin-bottom': '8px' } }, h('h2', 'Construction'), pc), h('div.track', bar),
      h('ul', { style: { display: 'grid', gap: '9px' } }, B.stages.map(s => { const on = s.id === B.now && s.left > 0, m = DC.mark(!s.left ? 'done' : on ? 'run' : ''), w = h('span.now'), t = () => { w.textContent = !s.left ? 'done' : DC.weeks(s.left); m.style.setProperty('--p', pct(s)); }; live.push(t); t(); return h('li', h('div.check', { style: { margin: 0 } }, m, h('b', { style: { 'font-weight': on ? 700 : 400 } }, DC.STAGES.find(x => x.id === s.id).name), w), on && h('p.soft', { style: { margin: '3px 0 0 34px', 'font-size': '15px', 'line-height': '1.4' } }, NOW[s.id])); })),
      late && h('div.box', running('orders', B.waiting ? 'Everybody waits for the transformers' : 'Transformers on their way')), st(S, 'grid') === 'run' && h('div.box', running('grid', 'Queue for the grid'))),
      h('div.pad', { style: { 'border-top': '1px solid var(--line)' } }, h('h3', 'Still possible'), h('div.job', { style: { border: 0 } }, h('div.body', { style: { padding: 0 } }, ...fibre2(), ...second())))];
  }
  function diary() { return h('div.pad', h('h2', 'Site diary'), h('ul.diary', { style: { 'margin-top': '10px' } }, S.log.map(l => h('li' + (l.kind ? '.' + l.kind : ''), h('span', 'Week ' + l.w), h('b', l.text))))); }
  function project() {
    const c = DC.clientById[S.client], p = S.plot, f = DC.forecast(S), op = DC.operation(S), down = DC.downtime(S), spent = [['Land', S.spent.land], ['Roads, power, water, fibre', S.spent.site], ['Building', S.spent.building], ['Team', S.spent.team], ['Surprises and extras', S.spent.extra]], top = Math.max(1, ...spent.map(x => x[1]));
    return h('div.pad.stack', h('div.row', { style: { 'flex-wrap': 'nowrap' } }, h('div', { style: { width: '54px', flex: 'none' } }, DC.clientPic(c.id)), h('div', h('h2', c.name), h('p.soft', `${c.mw} MW, ${money(c.budget)}, week ${c.weeks}`))), h('h4', { style: { 'margin-top': '20px' } }, 'They asked for'), h('div', DC.checkRow(down.total <= down.limit, `At most ${DC.minutes(down.limit)} offline per year`, DC.minutes(down.total)), c.wishes.map(w => { const x = DC.wish(S, w, { op, left: f.left / S.budget }); return DC.checkRow(x.ok, x.text, x.now); })),
      h('h4', { style: { 'margin-top': '22px' } }, 'Money spent so far'), h('div.bars', spent.map(([n, v]) => h('div.b', h('span', n), h('span.num', money(v)), h('i', h('u', { style: { width: Math.max(0, v / top * 100) + '%' } }))))), S.loan > 0 && h('p.flag.bad', `Bank loan: ${money(S.loan)} of at most $30M`),
      f.parts.length > 0 && [h('h4', { style: { 'margin-top': '22px' } }, 'Money at the end'), h('dl.facts', { style: { 'margin-top': '4px' } }, app.owed(S, f))],
      h('h4', { style: { 'margin-top': '22px' } }, 'The design'), h('dl.facts', DC.choices.filter(x => !(x.id === 'structure' && ['mine', 'sea'].includes(p.kind))).map(x => h('div', h('dt', x.name), h('dd', DC.option(S.design, x.id).name)))));
  }

  // ------------------------------------------------------------- drawing a route
  const R = { id: '', how: '', via: [], path: null };
  function startRoute(u) { const sv = DC.services[u]; Object.assign(R, { id: u, how: Object.keys(sv.how)[0], via: [], hover: null }); if (u === 'road' && st(S, 'road') === 'done') R.how = 'asphalt'; app.play(0); tool = 'route'; scene.mode = 'route'; scene.route = R; clock.hidden = true; solve(); whole(); panel.scrollTop = 0; }
  // the picture shows the plot and the whole route. It follows a longer route until the player zooms or moves the picture
  function whole() { const q = P0(); stage.fitted = true; scene.fitTiles([...R.path, [q.x, q.y], [q.x + q.w, q.y], [q.x, q.y + q.h], [q.x + q.w, q.y + q.h]]); R.cam = camera(); }
  const camera = () => [scene.hw, ...scene.cam].join();
  const seen = ([x, y]) => { const a = (x - y - scene.cam[0] + scene.cam[1]) * scene.hw, b = (x + y - scene.cam[0] - scene.cam[1]) * scene.hw / 2; return Math.abs(a) < scene.w / 2 - 12 && Math.abs(b) < scene.h / 2 - 12; };
  function solve() { R.path = DC.findRoute(site(), R.id, R.via, R.how); if (!R.path && R.via.length) { R.via.pop(); app.toast('There is no way through that point.', 'bad'); return solve(); } scene.refresh(); draw(); }
  function endTool() { tool = null; scene.mode = 'view'; scene.route = null; scene.sel = null; clock.hidden = false; scene.refresh(); stage.fit(); draw(); }
  function routePanel() {
    const sv = DC.services[R.id], hows = Object.entries(sv.how), i = DC.routeInfo(S, R.id, R.how, R.path), P = DC.prices(S), station = R.id === 'powerA' ? P.station : R.id === 'powerB' ? P.station2 : 0, cost = i.cost + station, weeks = i.weeks + (R.id === 'powerA' ? 6 : 0), notes = [], other = R.id === 'fibreB' ? 'fibreA' : R.id === 'fibreA' ? 'fibreB' : '', up = R.id === 'road' && st(S, 'road') === 'done';
    if (station) notes.push([1, `The price includes ${money(station)} for transformers and switches at your plot.`]); if (i.bridges) notes.push([0, `It crosses the water ${i.bridges === 1 ? 'once' : i.bridges + ' times'}. That is expensive.`]); if (i.nature > 2) notes.push([0, `It cuts through forest or wet land${st(S, 'permit') === 'todo' ? ', so the planners will look twice' : ''}.`]); if (i.homes) notes.push([0, 'Pylons next to houses make people angry.']); if (R.how === 'over' && DC.regionById[S.region].haz[2] >= 2) notes.push([0, 'This region has heavy storms, and pylons do not like them.']);
    const shared = other && S.prep[other] && S.prep[other].path ? DC.sharedPart(S.prep[other].path, R.path) : null; if (shared != null) notes.push(shared < .12 ? [1, 'It stays away from the other fibre route. One digger can never cut both.'] : [0, `${Math.round(shared * 100)}% of it runs next to the other fibre route. One digger could cut both.`]);
    DC.fill(panel, h('div.pad.stack', h('button.back', { onclick: endTool }, DC.icon('back'), 'Cancel'), h('h2', { style: { 'margin-top': 0 } }, up ? 'Upgrade the road' : sv.name), hows.length > 1 && !up && h('div.seg', hows.map(([id, o]) => h('button', { 'aria-pressed': String(id === R.how), onclick: () => { R.how = id; solve(); } }, o.name))), h('p', sv.how[R.how].text),
      h('div.trio', [[DC.km(i.km), 'long'], [money(cost), 'to build'], [String(weeks), 'weeks']].map(([a, b]) => h('div', h('b', a), h('span', b)))), notes.length > 0 && h('div', notes.map(([ok, t]) => h('div.check', DC.mark(ok ? 'ok' : 'bad'), h('div', { style: { 'grid-column': '2/-1' } }, t)))),
      h('p.box.wash', R.via.length ? 'Tap more tiles to guide the route. Tap a white point to remove it.' : 'This is the cheapest way. Tap a tile on the map to send it somewhere else.'), R.via.length > 0 && h('button.btn.wide', { onclick: () => { R.via = []; solve(); } }, 'Back to the cheapest way')),
    h('div.foot', h('button.btn.main.two', { onclick: () => { const p = R.path, id = R.id; if (did(DC.act.route(S, id, R.how, p), 'cash')) endTool(); } }, h('span', 'Build it'), h('span.price', money(cost), h('span.sub', DC.weeks(weeks))))));
  }

  // ------------------------------------------------------------- placing the buildings
  const Z = { id: null, pos: null, ok: true, off: [0, 0] }, unit = id => scene.units.find(u => u.id === id), P0 = () => site().plot;
  function startLayout() { if (S.signed) { app.toast('The design is signed. Open it again first.', 'bad'); return draw(); } if (DC.undecided(S).length) { app.toast(`First choose all decisions. Still open: ${DC.undecidedText(S)}.`, 'bad'); return draw(); } app.play(0); if (!S.layout) S.layout = {}; tool = 'layout'; scene.mode = 'layout'; scene.sel = Z; Z.id = null; Z.pos = null; clock.hidden = true; stage.fitted = true; scene.fit('plot'); scene.refresh(); draw(); panel.scrollTop = 0; }
  const put = (u, p, quiet) => { if (!DC.canPlace(S, scene.units, S.layout, u, p)) { if (!quiet) app.toast(`${u.name}: it does not fit there.`, 'bad'); return false; } S.layout = { ...S.layout, [u.id]: p }; DC.sound('tick'); changed(); return true; };
  const changed = () => { Z.pos = null; scene.refresh(); draw(); app.hud(); app.save(); };
  const near = (u, p) => { const [W, H] = S.plot.tiles, [w, d] = DC.size(u, p); return { ...p, x: Math.max(0, Math.min(W - w, p.x)), y: Math.max(0, Math.min(H - d, p.y)) }; };
  function turn() { const u = unit(Z.id), q = S.layout[Z.id]; if (!u || !q) return; const a = DC.size(u, q), n = { ...q, r: q.r ? 0 : 1 }, b = DC.size(u, n); n.x += Math.round((a[0] - b[0]) / 2); n.y += Math.round((a[1] - b[1]) / 2); for (const [x, y] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const t = near(u, { ...n, x: n.x + x, y: n.y + y }); if (DC.canPlace(S, scene.units, S.layout, u, t)) return put(u, t); } app.toast('There is no room to turn it here.', 'bad'); }
  function layoutPanel() {
    const c = DC.checkLayout(S), left = scene.units.filter(u => !S.layout[u.id]), bad = new Map();     // building -> [the tag of its first problem, what to do about each]
    if (c.ready) for (const i of c.items) if (!i.ok) for (const id of i.units) { const b = bad.get(id); bad.set(id, b ? [b[0], b[1] + ' ' + i.why[id]] : [i.tag, i.why[id]]); }
    DC.fill(panel, h('div.pad.stack', h('button.back', { onclick: endTool }, DC.icon('back'), 'Site'), h('h2', { style: { 'margin-top': 0 } }, 'Place the buildings'), h('p', 'Choose a building, then tap its place on the plot. You can also drag it.'),
      h('div.row', h('button.btn.slim', { onclick: () => { const l = DC.autoLayout(S, 1, 72); if (!l) return app.toast('These buildings do not fit on this plot. Choose a building with more floors.', 'bad'); S.layout = l; Z.id = null; DC.sound('tick'); changed(); } }, 'Ask Rivet for a sketch'), Object.keys(S.layout).length > 0 && h('button.btn.slim', { onclick: () => { S.layout = {}; Z.id = null; changed(); } }, 'Clear the plot')),
      h('div.list', scene.units.map(u => { const on = Z.id === u.id, q = S.layout[u.id], w = q && bad.get(u.id); return h('button', { 'aria-pressed': String(on), onclick: () => { Z.id = on ? null : u.id; Z.pos = null; scene.dirty = true; draw(); } }, h('b', u.name), h('span.v', q ? (w ? h('span.flag.bad', DC.icon('bang'), w[0]) : 'placed') : `${u.w} × ${u.h} tiles`), h('small' + (w ? '.why' : ''), w ? w[1] : u.text)); })),
      Z.id && S.layout[Z.id] && h('div.row', h('button.btn.slim', { onclick: turn }, DC.icon('turn'), 'Turn it'), h('button.btn.slim', { onclick: () => { const l = { ...S.layout }; delete l[Z.id]; S.layout = l; changed(); } }, 'Take it away')), Z.id && h('p.small.soft', 'Arrow keys move it, R turns it.'),
      c.ready ? [h('div', { style: { display: 'flex', 'justify-content': 'space-between', 'align-items': 'baseline', 'margin-top': '22px' } }, h('h3', 'Rivet walks around with a pencil'), h('b.nowrap', `${c.score} of 100`)), h('div', c.items.map(i => h('div.check', DC.mark(i.ok ? 'ok' : 'bad'), h('div', { style: { 'grid-column': '2/-1' } }, h('b', i.title), h('div.small.soft', i.text)))))] : h('p.box.wash', left.length ? `Still to place: ${left.map(u => u.name.toLowerCase()).join(', ')}.` : 'Something does not fit. Move it.')),
    h('div.foot', h('button.btn.main.wide', { disabled: !c.ready, onclick: () => { if (did(DC.act.sign(S), 'good')) { tool = 'x'; open = 'orders'; endTool(); } } }, c.ready ? 'Sign the design' : `${left.length} of ${scene.units.length} still to place`)));
  }

  // ------------------------------------------------------------- hands on the picture
  const here = t => t && [t[0] - P0().x, t[1] - P0().y];
  function tap(t) {
    if (!t) return;
    if (tool === 'route') { const i = R.via.findIndex(v => Math.abs(v[0] - t[0]) + Math.abs(v[1] - t[1]) < 1.1); if (i >= 0) R.via.splice(i, 1); else { if (!DC.canPass(site(), ...t)) return app.toast('Nobody may build there.', 'bad'); if (R.via.length > 6) return app.toast('Seven points are enough.', 'bad'); R.via.push(t); const from = site().nodes[R.id], d = v => Math.hypot(v[0] - from[0], v[1] - from[1]); R.via.sort((a, b) => d(a) - d(b)); } const still = R.cam === camera(); solve(); if (still && !R.path.every(seen)) whole(); return; }
    if (tool === 'layout') { const u = scene.unitAt(t); if (u) { Z.id = u.id; scene.dirty = true; draw(); return; } const v = unit(Z.id), p = here(t); if (!v) return app.toast('First choose a building from the list.'); const q = S.layout[v.id] || { x: 0, y: 0, r: 0 }, [w, d] = DC.size(v, q); put(v, near(v, { ...q, x: p[0] - Math.floor((w - 1) / 2), y: p[1] - Math.floor((d - 1) / 2) })); return; }
    const u = scene.unitAt(t); if (u) { scene.hoverUnit = u.id; scene.dirty = true; app.toast(`${u.name}. ${u.text}`); }
  }
  function hover(t) { if (tool === 'route') { R.hover = t; scene.dirty = true; return; } const u = t && scene.unitAt(t), id = u ? u.id : null; if (id !== (scene.hoverUnit || null)) { scene.hoverUnit = id; scene.dirty = true; } stage.cv.classList.toggle('pick', !!u); }
  function grab(t) { if (tool !== 'layout' || !t) return false; const u = scene.unitAt(t); if (!u) return false; const q = S.layout[u.id], p = here(t); Z.id = u.id; Z.off = [p[0] - q.x, p[1] - q.y]; return true; }
  function drag(t) { const u = unit(Z.id); if (!t || !u) return; const p = here(t), q = near(u, { ...S.layout[u.id], x: p[0] - Z.off[0], y: p[1] - Z.off[1] }); if (Z.pos && Z.pos.x === q.x && Z.pos.y === q.y) return; Z.pos = q; Z.ok = DC.canPlace(S, scene.units, S.layout, u, q); scene.dirty = true; }
  function drop() { const u = unit(Z.id); if (u && Z.pos) { const p = Z.pos; Z.pos = null; if (!put(u, p)) { scene.dirty = true; draw(); } } }
  function key(e) { const u = tool === 'layout' && unit(Z.id), q = u && S.layout[u.id]; if (!q) return false; if (e.key === 'r' || e.key === 'R') { turn(); return true; } const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!m) return false; put(u, near(u, { ...q, x: q.x + m[0], y: q.y + m[1] }), true); return true; }
  const keys = e => { if (e.target.closest('dialog,input') || e.ctrlKey || e.metaKey) return; if (tool === 'layout' && !e.target.closest('canvas') && key(e)) e.preventDefault(); else if (!tool && e.key === ' ' && !e.target.closest('button,a')) { e.preventDefault(); app.play(app.speed ? 0 : 1); } };
  document.addEventListener('keydown', keys);

  function tick() { week.textContent = `Week ${S.week}`; [...clock.children].forEach((b, n) => { if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', String(app.speed === n)); }); stage.pace = tool ? 0 : [.25, 1, 1.5, 2.2][app.speed]; for (const f of live) f(); }
  function update(kind) { if (kind === 'tick') { scene.refresh(); if (!tool && sig !== key0()) return draw(); return tick(); } scene.refresh(); if (!tool) draw(); }
  open = ['ground', 'design', 'power', 'orders', 'permit', 'road', 'water', 'fibre'].find(id => JOBS[id].state()[0] === 'todo') || null;
  if (arg && arg.tool === 'layout') startLayout(); else draw();
  return { update, clock: tick, open(id) { if (!tool) { tab = 'jobs'; open = id; draw(); } }, leave() { document.removeEventListener('keydown', keys); stage.leave(); } };
};
})(globalThis.DC = globalThis.DC || {});
