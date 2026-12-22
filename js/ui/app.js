// The frame around all screens: which screen is open, the clock, the numbers at the top, pop-ups and saving.
// A screen is a function (main, arg) => { update(kind), leave() }. It draws itself into main.
(function (DC) {
const h = DC.h, KEY = 'build-a-data-centre-1', SPEED = [0, 1000, 470, 190];
const app = DC.app = { S: null, screen: '', speed: 0, hints: true }, screens = DC.screens = {};
let main, bar, toasts, view = {}, timer = 0, seen = null;

// --------------------------------------------------------------- saving
app.pack = () => ({ S: app.S, hints: app.hints, sound: app.sound });
app.save = () => { try { if (app.S) localStorage.setItem(KEY, JSON.stringify(app.pack())); } catch { /* private window: the game still works, it just forgets */ } };
app.saved = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && x.S && x.S.v === 1 && DC.clientById[x.S.client] ? x : null; } catch { return null; } };
app.unpack = x => { app.S = x.S; app.hints = x.hints !== false; app.sound = !!x.sound; seen = x.S.log[0]; };

// --------------------------------------------------------------- screens
app.go = function (name, arg) {
  app.play(0); if (view.leave) view.leave(); document.querySelectorAll('dialog').forEach(d => d.remove());
  app.screen = name; main.replaceChildren(); main.className = 's-' + name; main.scrollTop = 0; view = screens[name](main, arg) || {};
  app.hud(); app.save(); const t = main.querySelector('h1,h2'); if (t) { t.tabIndex = -1; if (!navigator.userActivation || navigator.userActivation.hasBeenActive) t.focus({ preventScroll: true }); }
};
// the screen that belongs to the state of the game
app.resume = function () { const p = app.S ? app.S.phase : ''; app.go({ country: 'world', region: 'land', prep: 'site', build: 'site', test: 'test', report: 'report' }[p] || 'start'); if (app.S && app.S.ask) app.ask(); };
app.update = kind => { if (view.update) view.update(kind); app.hud(); };
// after every action of the player
app.did = function (problem) { if (problem) app.toast(problem, 'bad'); app.news(); app.update('action'); app.save(); if (app.S && app.S.ask) app.ask(); return !problem; };

// --------------------------------------------------------------- the clock
const stopped = S => { if (S.broke && !S.end) S.end = S.week; };
const working = S => Object.values(S.prep).some(t => t && t.st === 'run');
app.play = function (n) {
  clearTimeout(timer); const S = app.S;
  if (n && S) {
    if (S.ask) return app.ask();
    if (S.phase === 'prep' && DC.checklist(S).ready) { app.toast('Everything is ready. Start the construction!', 'good'); n = 0; }
    else if (S.phase === 'prep' && !working(S)) { app.toast('Nobody is working. Start a job first, then time can pass.', 'bad'); n = 0; }
    else if (S.phase !== 'prep' && S.phase !== 'build') n = 0;
  }
  app.speed = n; if (n) timer = setTimeout(step, SPEED[n]); if (view.clock) view.clock();
};
function step() {
  const S = app.S, phase = S.phase, before = { survey: DC.state(S, 'survey'), ground: DC.state(S, 'ground') }, ready = phase === 'prep' && DC.checklist(S).ready;
  DC.tick(S); app.news(); app.save();
  if (S.phase !== phase) { if (S.phase === 'report') stopped(S); app.resume(); return; }
  if (S.ask) { app.was = app.speed; app.play(0); app.update('tick'); app.ask(); return; }
  if (S.phase === 'prep') {
    if (before.survey === 'run' && DC.state(S, 'survey') === 'done' && DC.state(S, 'ground') === 'todo') { app.play(0); if (view.open) view.open('ground'); }
    else if (!ready && DC.checklist(S).ready) { app.play(0); app.toast('Everything is ready. You can start the construction!', 'good'); }
    else if (!working(S)) { app.play(0); app.toast('All crews are waiting for you. Choose the next job.', 'bad'); }
  }
  app.update('tick'); if (app.speed) timer = setTimeout(step, SPEED[app.speed]);
}
document.addEventListener('visibilitychange', () => { if (document.hidden && app.speed) app.play(0); });

// --------------------------------------------------------------- numbers at the top
app.hud = function () {
  const S = app.S, on = S && !['start', 'sources'].includes(app.screen); bar.hidden = !on; if (!on) return;
  const c = DC.clientById[S.client], f = S.plot && S.phase !== 'report' && S.phase !== 'test' ? DC.forecast(S) : null, left = f ? f.left : S.money;
  const box = (name, v, small, bad, tip, go) => h('div' + (bad ? '.bad' : '') + (go ? '.tap' : ''), { title: tip, role: go && 'button', tabindex: go && '0', onclick: go, onkeydown: go && (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }) }, h('dt', name), h('dd', v, small && h('small', ' ' + small)));
  const list = [box('Money', DC.money(S.money), S.plot ? '' : 'budget', S.money < 0, S.money < 0 ? 'You are using the bank loan. It stops at $30M.' : 'What is in the bank now')];
  if (S.plot) {
    if (f) list.push(box('At the end', DC.money(left), left < 0 ? '' : 'left', left < 0, (left < 0 ? 'You will need the bank, even if nothing goes wrong' : 'What will be left if nothing goes wrong') + '. Click to see the sums.', app.sums));
    list.push(box('Week', String(S.end || S.week), 'of ' + S.deadline, (S.end || S.week) > S.deadline, 'The date in the contract is week ' + S.deadline));
    if (f) list.push(box('Ready in', 'week ' + f.end, '', f.end > S.deadline, 'If nothing goes wrong'));
  } else list.push(box('Servers', c.mw + ' MW'), box('Contract', c.weeks + ' weeks'));
  list.push(h('div.who', h('dt', c.name), h('dd', S.plot ? `${S.plot.name}, ${DC.countryById[S.country].name}` : c.kind)));
  bar.replaceChildren(h('button.sq', { 'aria-label': 'Menu', onclick: app.menu }, DC.icon('menu')), h('dl.hud', list));
};
// "At the end" is the money now minus everything still to pay. These are the sums, for the pop-up and the Project tab
const OWED = { building: ['hall', 'The building'], cables: ['work', 'Cables and pipes between the buildings'], road: ['road', 'Road'], power: ['power', 'Power line and substation'], water: ['water', 'Water pipe'], fibre: ['fibre', 'Fibre'], grid: ['clock', 'Grid connection'], plant: ['power', 'Own power plant'], permit: ['permit', 'Planning permission'], ground: ['ground', 'Ground work'], team: ['people', 'Wages'], gas: ['power', 'Gas for the engines until the grid comes'], late: ['bang', 'Fines for finishing late'], loan: ['coin', 'Fee for the bank loan'] };
app.owed = (S, f) => [
  h('div', h('dt', DC.icon('coin'), 'Money now'), h('dd', DC.money(S.money))),
  f.parts.map(([id, v]) => h('div', h('dt', DC.icon(OWED[id][0]), OWED[id][1]), h('dd', DC.money(-v), id === 'team' ? h('small', 'until week ' + f.end) : id === 'late' && h('small', 'the contract says week ' + S.deadline)))),
  h('div.sum', h('dt', 'At the end'), h('dd', DC.money(f.left), h('small', f.left < 0 ? 'the bank must lend you this' : 'left, if nothing goes wrong')))];
app.sums = function () {
  const S = app.S, f = S && S.plot && DC.forecast(S); if (!f) return; app.play(0);
  const open = S.phase === 'prep' ? DC.undecided(S).length : 0, d = app.dialog([h('h3', 'Money at the end'),
    h('p', { style: { 'margin-top': '8px' } }, 'The money you have now, minus everything you still have to pay until the data centre is ready.'),
    h('dl.facts', { style: { margin: '14px 0' } }, app.owed(S, f)),
    open > 0 && h('p.soft', `${open === 1 ? 'One design decision is' : open + ' design decisions are'} still open. Until you choose, the plain option is counted, so this number will change.`),
    h('p.soft', { style: { 'margin-top': '8px' } }, `For the score, money left counts up to a tenth of the budget, ${DC.money(S.budget / 10)}. Keep some for surprises: this forecast expects nothing to go wrong.`),
    h('div.row', { style: { 'margin-top': '18px' } }, h('button.btn.main', { onclick: () => d.close() }, 'OK'))], { label: 'Money at the end' });
};

// --------------------------------------------------------------- pop-ups
app.dialog = function (content, o = {}) {
  const d = h('dialog' + (o.wide ? '.wide' : ''), { 'aria-label': o.label }, h('div.card', o.hazard && h('div.hazard'), h('div.in', content)));
  d.addEventListener('cancel', e => { if (o.must) e.preventDefault(); }); d.addEventListener('close', () => { d.remove(); if (o.onclose) o.onclose(); });
  if (!o.must) d.addEventListener('click', e => { if (e.target === d) d.close(); });
  document.body.append(d); d.showModal(); return d;
};
app.toast = function (text, kind) {
  for (const t of toasts.children) if (t.textContent === text) return;
  const t = h('div.toast' + (kind ? '.' + kind : ''), kind && DC.mark(kind === 'bad' ? 'bad' : 'ok'), h('span', text)); toasts.append(t); while (toasts.children.length > 3) toasts.firstChild.remove(); setTimeout(() => t.remove(), 3600);
};
// show what is new in the diary
app.news = function () { const S = app.S, out = []; for (const l of S.log) { if (l === seen) break; out.push(l); } seen = S.log[0]; for (const l of out.reverse().slice(-3)) if (l.kind) { app.toast(l.text, l.kind); DC.sound(l.kind === 'bad' ? 'bad' : 'good'); } };
app.confirm = function (title, text, yes, run) { const d = app.dialog([h('h3', title), h('p', { style: { 'margin-top': '8px' } }, text), h('div.row', { style: { 'margin-top': '18px' } }, h('button.btn.main', { onclick: () => { d.close(); run(); } }, yes), h('button.btn', { onclick: () => d.close() }, 'Cancel'))]); };
app.menu = function () {
  app.play(0); const done = app.S && app.S.phase === 'report', go = (icon, text, run) => h('button.btn.wide', { style: { 'justify-content': 'flex-start' }, onclick: () => { d.close(); run(); } }, DC.icon(icon), text);
  const d = app.dialog([h('h2', 'Menu'), h('div.stack', { style: { 'margin-top': '14px', '--gap': '9px' } },
    go('play', done ? 'Back to the report' : 'Back to the game', () => {}), go('book', 'How to play', app.help), go('layers', 'Where the numbers come from', () => app.go('sources')), go('cup', 'Leaderboard', () => app.go('leaders')), go(app.sound ? 'sound' : 'mute', app.sound ? 'Sound is on' : 'Sound is off', () => { app.sound = !app.sound; DC.sound('good'); app.save(); app.toast(app.sound ? 'Sound is on.' : 'Sound is off.'); }),
    go('home', done ? 'Start screen' : 'Start screen (your project is saved)', () => app.go('start')), h('div.row', DC.hosted()))]);
};
app.help = function () {
  const li = (icon, t, text) => h('div.check', DC.icon(icon), h('div', h('b', t), h('div', text)));
  const d = app.dialog([h('h2', 'How to play'), h('div', { style: { margin: '16px 0 20px' } },
    li('people', 'Take a client', 'They bring the servers and a budget. You bring everything else.'), li('net', 'Buy land', 'Look at a country, then at its regions. Cheap land is often far from roads, power and fibre.'),
    li('road', 'Make the place ready', 'Survey the ground, get permission, build the road, the power line, the water pipe and the fibre. Several jobs can run at the same time.'), li('design', 'Design it', 'Make all twenty decisions yourself, then place the buildings on your plot. Order the transformers early: they take more than a year.'),
    li('work', 'Build', 'Press play and the weeks pass. When something goes wrong, the clock stops and you decide.'), li('power', 'Pull the plug', 'At the end you switch off the grid on purpose. Then you know if it works.')),
    h('button.btn.main', { onclick: () => d.close() }, 'Got it')], { wide: false });
};

// --------------------------------------------------------------- small sounds, only after the player switched them on
let audio;
DC.sound = function (name) {
  if (!app.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const t = audio.currentTime;
    const beep = (f, at, len, type = 'triangle', v = .06) => { const o = audio.createOscillator(), g = audio.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + len); o.connect(g).connect(audio.destination); o.start(t + at); o.stop(t + at + len); };
    if (name === 'good') { beep(523, 0, .12); beep(784, .09, .2); } else if (name === 'bad') { beep(196, 0, .18, 'sawtooth', .04); beep(147, .14, .26, 'sawtooth', .04); } else if (name === 'cash') { beep(988, 0, .07); beep(1319, .06, .22); } else if (name === 'plug') { beep(110, 0, .5, 'sawtooth', .07); beep(55, .05, .9, 'sine', .12); } else beep(660, 0, .05);
  } catch { /* no sound on this device */ }
};

// --------------------------------------------------------------- start
app.start = function (data) {
  main = document.getElementById('main'); bar = document.getElementById('bar'); toasts = document.getElementById('toasts');
  const hot = data && data.pack; if (hot && hot.S) { app.unpack(hot); app.resume(); } else app.go('start');
};
})(globalThis.DC = globalThis.DC || {});
