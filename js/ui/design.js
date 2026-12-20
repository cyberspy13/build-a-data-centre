// The design room: twenty decisions, and what each of them changes.
(function (DC) {
const { h, app, screens } = DC, sign = (v, t) => (v > 0 ? '+' : '−') + t;

// the numbers that a decision can change
function probe(S) {
  const o = DC.operation(S), f = DC.forecast(S);
  return { cost: DC.buildCost(S).total, end: f.end, left: f.left, pue: o.pue, down: DC.downtime(S).total, wue: o.wue, co2: o.co2, bill: o.bill, op: o };
}
// differences between two designs as short texts: [text, better?]
function effects(a, b) {
  const d = k => b[k] - a[k], out = [], add = (on, text, good) => on && out.push([text, good]), min = d('down');
  add(Math.abs(d('cost')) >= .05, sign(d('cost'), DC.money(Math.abs(d('cost')))), d('cost') < 0);
  add(Math.abs(d('end')) >= 1, `${DC.weeks(Math.abs(Math.round(d('end'))))} ${d('end') > 0 ? 'later' : 'earlier'}`, d('end') < 0);
  add(Math.abs(min) >= .5, `${sign(min, Math.abs(min) >= 600 ? (Math.abs(min) / 60).toFixed(0) + ' h' : Math.round(Math.abs(min)) + ' min')} offline`, min < 0);
  add(Math.abs(d('pue')) >= .004, `PUE ${sign(d('pue'), Math.abs(d('pue')).toFixed(2))}`, d('pue') < 0);
  add(Math.abs(d('wue')) >= .02, `${sign(d('wue'), Math.abs(d('wue')).toFixed(1))} L water`, d('wue') < 0);
  add(Math.abs(d('co2')) >= 8 && Math.abs(d('co2')) > a.co2 * .04, `${sign(d('co2'), Math.round(Math.abs(d('co2'))))} g CO₂`, d('co2') < 0);
  return out;
}

screens.design = function (main) {
  const S = app.S, client = DC.clientById[S.client], region = DC.regionById[S.region]; let tab = app.tab || 'hall', all = false, warned = false;
  const left = h('div.left'), right = h('aside.right', { 'aria-label': 'Results of this design' });
  main.append(h('div.room', h('div.head', h('button.back', { style: { margin: 0 }, onclick: () => app.go('site') }, DC.icon('back'), 'Site'), h('h2', 'Design room'),
    h('button.btn.slim', { 'aria-pressed': String(!app.hints), onclick: e => { app.hints = !app.hints; e.currentTarget.textContent = app.hints ? 'Hide the effects' : 'Show the effects'; app.save(); draw(); } }, app.hints ? 'Hide the effects' : 'Show the effects'),
    h('button.btn.slim.roomy', { onclick: () => app.confirm('Clear all your choices?', 'Every decision becomes open again. Buildings that you placed stay where they still fit.', 'Clear them', () => { if (S.signed) return; S.design = DC.basicDesign(S); S.picked = {}; warned = false; fit(); app.did(''); draw(); }) }, 'Clear choices'),
    h('button.btn.main.slim.roomy', { onclick: () => place() }, 'Place the buildings', DC.icon('next'))), left, right));
  const fit = () => { if (S.layout && !DC.checkLayout(S).ready) S.layout = DC.keepFitting(S); };
  const go = id => { tab = app.tab = id; draw(); left.scrollTop = 0; };
  // the buildings depend on these decisions, so the player must make all of them first
  function place() {
    const open = DC.undecided(S); if (!open.length) return app.go('site', { tool: 'layout' });
    warned = true; app.toast(`First choose all decisions. Still open: ${DC.undecidedText(S)}.`, 'bad'); go(open[0].tab);
    const el = left.querySelector(`[data-id="${open[0].id}"]`); if (el) left.scrollTop += el.getBoundingClientRect().top - left.getBoundingClientRect().top - left.firstChild.offsetHeight - 6;
  }

  function draw() {
    const now = probe(S), y = left.scrollTop, i = DC.tabs.findIndex(t => t.id === tab), list = DC.choices.filter(c => c.tab === tab);
    const open = DC.undecided(S);
    DC.fill(left, h('div.rtabs', { role: 'tablist' }, DC.tabs.map(t => { const n = open.filter(c => c.tab === t.id).length; return h('button.chip', { role: 'tab', 'aria-selected': String(t.id === tab), onclick: () => go(t.id) }, DC.icon(t.id), t.name, n > 0 && h('span.open', String(n), h('span.vh', ' still open'))); })),
      list.map(c => {
        const none = c.id === 'structure' && ['mine', 'sea'].includes(S.plot.kind), risk = c.hazard != null && region.haz[c.hazard], wait = open.includes(c);
        return h('section.choice' + (wait ? '.open' : ''), { 'data-id': c.id }, h('header', h('h3', c.name), h('p', c.hazard != null ? `${c.ask} Danger in this region: ${['none', 'some', 'serious', 'severe'][risk]}.` : c.ask), wait && h('span.flag' + (warned ? '.bad' : ''), 'Not chosen yet')),
          none ? h('p.box.wash', DC.blocked(S, c.id, c.options[0])) : h('div.opts', { role: 'radiogroup', 'aria-label': c.name }, c.options.map(o => {
            const base = S.design[c.id] === o.id, on = base && !wait, no = DC.blocked(S, c.id, o), T = base || no || !app.hints ? null : { ...S, design: { ...S.design, [c.id]: o.id }, quality: S.quality + (c.id === 'builder' ? (o.quality || 0) - (DC.option(S.design, 'builder').quality || 0) : 0) }, fx = T ? effects(now, probe(T)) : [];
            return h('button.opt' + (base && wait ? '.base' : ''), { role: 'radio', 'aria-checked': String(on), 'aria-disabled': no ? 'true' : null, onclick: () => { if (no) return app.toast(no, 'bad'); if (on) return; if (app.did(DC.act.choose(S, c.id, o.id))) { DC.sound('tick'); draw(); } } },
              h('b', o.name), h('p', o.text), no ? h('div.fx', no) : on ? h('div.fx', 'Your choice') : app.hints && h('div.fx', base ? 'For now, the numbers use this one' : fx.length ? fx.map(([t, good]) => h('span', h('i.dot' + (good ? '.up' : ''), { 'aria-hidden': 'true' }), t, h('span.vh', good ? ' (better)' : ' (worse)'))) : 'No change in the numbers'));
          })));
      }), h('div.pad.row', { style: { 'justify-content': 'space-between' } }, i > 0 ? h('button.btn', { onclick: () => go(DC.tabs[i - 1].id) }, DC.icon('back'), DC.tabs[i - 1].name) : h('span'), i < DC.tabs.length - 1 ? h('button.btn.dark', { onclick: () => go(DC.tabs[i + 1].id) }, 'Next: ' + DC.tabs[i + 1].name, DC.icon('next')) : h('button.btn.main', { onclick: place }, 'Place the buildings', DC.icon('next'))));
    const strip = left.firstChild, on = strip.children[i].getBoundingClientRect(), box = strip.getBoundingClientRect(); strip.scrollLeft = on.x + on.width / 2 - box.x - box.width / 2;      // the open tab stays in the picture
    left.scrollTop = y; results(now);
  }
  function results(n) {
    const down = DC.downtime(S), cost = DC.buildCost(S), law = DC.lawCheck(S), k = cost.total / (Object.values(cost.parts).reduce((a, b) => a + b, 0) + cost.flat), parts = Object.entries(cost.parts).map(([id, v]) => [DC.PART_NAMES[id], v * k]); if (cost.flat > .05) parts.push(['Extras you chose', cost.flat * k]);
    const top = Math.max(...parts.map(p => p[1])), worst = Math.max(...Object.values(down.parts)), big = (v, t, bad) => h('div', h('b', bad && h('span.vh', 'Problem: '), bad ? h('span.warnnum', v) : v), h('span', t)), bar = (name, v, part, on) => h('div.b' + (on ? '.on' : ''), h('span', name), h('span.num', v), h('i', h('u', { style: { width: Math.max(.5, part * 100) + '%' } })));
    right.classList.toggle('all', all); const open = DC.undecided(S), total = DC.decisions(S), made = total - open.length;
    DC.fill(right, open.length > 0 && h('div.made', h('b', `${made} of ${total} decisions made`), h('div.track', h('i', { style: { width: made / total * 100 + '%' } })), h('p.small.soft', 'Until you choose, the numbers use plain, normal options.')), h('button.link.more', { 'aria-expanded': String(all), onclick: () => { all = !all; results(n); } }, all ? 'Show less' : 'Show all results'),
      h('div.sum', big(DC.money(n.cost), all || innerWidth > 760 ? `to build. ${DC.money(n.left)} left at the end` : 'to build', n.left < 0), big(n.pue.toFixed(2), 'PUE. The world average is about 1.5'), big(DC.minutes(n.down), `offline per year. The client accepts ${DC.minutes(down.limit)}`, n.down > down.limit), big('Week ' + n.end, `ready. The contract says ${S.deadline}`, n.end > S.deadline)),
      h('section', h('h4', 'What could stop the servers'), h('div.bars', Object.entries(down.parts).sort((a, b) => b[1] - a[1]).map(([id, v]) => bar(DC.DOWN_NAMES[id], v < 10 ? v.toFixed(1) + ' min' : DC.big(v) + ' min', v / worst, v === worst)))),
      h('section', h('h4', 'The client asked for'), client.wishes.map(w => { const x = DC.wish(S, w, { op: n.op, left: n.left / S.budget }); return DC.checkRow(x.ok, x.text, x.now); })),
      law && h('section', h('h4', 'Local law: ' + law.title), DC.checkRow(law.ok, law.ok ? 'You follow the rules.' : law.bad && law.bad.length ? 'Not yet: ' + law.bad.join(', ') + '.' : 'You must build your own power plant on the site.')),
      h('section', h('h4', 'Running it'), h('dl.facts', [['Energy for each server kWh', '$' + n.bill.toFixed(3)], ['CO₂ for each server kWh', Math.round(n.co2) + ' g'], ['Water for each server kWh', n.wue < .005 ? 'none' : n.wue.toFixed(2) + ' L'], ['Energy bill', DC.money(n.op.yearBill) + ' per year']].map(([a, b]) => h('div', h('dt', a), h('dd', b))))),
      h('section', h('h4', 'Where the money goes'), h('div.bars', parts.sort((a, b) => b[1] - a[1]).map(([name, v], i) => bar(name, DC.money(v), v / top, !i)))));
  }
  draw(); return { update: () => {} };
};
})(globalThis.DC = globalThis.DC || {});
