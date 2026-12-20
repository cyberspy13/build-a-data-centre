// Pop-ups that stop the clock: events on site, questions from the inspector, and bad news.
(function (DC) {
const { h, app } = DC; let box = null;
const title = (who, mood, text, small) => h('div.ttl', DC.face(who, mood), h('div', h('h2', text), small && h('div.soft', small)));

app.ask = function () {
  const S = app.S, a = S && S.ask; if (!a || (box && box.isConnected)) return; const run = app.was || 0, inner = h('div');
  const done = () => { DC.act.close(S); const d = box; box = null; d.close(); app.news(); app.update('action'); app.save(); app.was = 0; if (run && !S.ask) app.play(run); };
  const end = text => h('button.btn.main', { style: { 'margin-top': '18px' }, onclick: done }, text || 'Back to work');
  let hazard = false;

  if (a.type === 'event') {
    const e = DC.eventById[a.id], lv = DC.priceLevel(S), real = h('div.real', h('b', 'In the real world'), e.real), text = typeof e.text === 'function' ? e.text(S) : e.text; hazard = true;
    const show = picked => { const r = S.ask.result; DC.fill(inner, title('rivet', picked && picked.bad ? 'bad' : 'ok', e.title, 'Week ' + S.week), picked && h('p.soft', picked.t), h('p', { style: { margin: '6px 0' } }, r), real, end()); };
    if (a.picked != null) show(null); else {
      DC.sound('bad'); DC.fill(inner, title('rivet', 'worried', e.title, 'Week ' + S.week), h('p', text), h('div.answers', e.opts(S).map((o, n) => h('button.ans', { onclick: () => { DC.act.answer(S, n); app.hud(); app.save(); show(o); DC.sound(o.bad ? 'bad' : 'tick'); } }, h('b', o.t), h('small', o.d),
        h('span.cst', o.gain ? '+' + DC.money(o.gain) : o.cost ? DC.money(o.cost * lv) : 'free', h('br'), o.weeks > 0 ? DC.weeks(o.weeks) : o.weeks < 0 ? DC.weeks(-o.weeks) + ' faster' : '')))));
    }
  } else if (a.type === 'quiz') {
    const q = DC.quizById[a.id], order = DC.rng(S.seed + q.id).shuffle(q.o.map((_, i) => i));
    const show = () => { const ok = S.ask.ok; DC.fill(inner, title('inspector', ok ? 'happy' : 'worried', ok ? 'Correct!' : 'Not quite', ok ? 'The inspector is impressed: $0.1M bonus, and the crew works better.' : 'The inspector makes a note.'), h('p', { style: { 'font-weight': 600 } }, q.q), h('div.answers', order.map(i => h('button.ans' + (i === q.a ? '.right' : i === S.ask.picked ? '.wrong' : ''), { disabled: true }, h('b', q.o[i]), (i === q.a || i === S.ask.picked) && h('span.vh', i === q.a ? 'Right answer' : 'Your answer')))), h('div.real', q.why), end()); };
    if (a.picked != null) show(); else DC.fill(inner, title('inspector', 'ok', 'A question from the inspector'), h('p', { style: { 'font-size': '18px' } }, q.q), h('div.answers', order.map(i => h('button.ans', { onclick: () => { DC.act.quiz(S, i); app.hud(); app.save(); show(); DC.sound(S.ask.ok ? 'good' : 'bad'); } }, h('b', q.o[i])))));
  } else { hazard = true; DC.sound('bad'); DC.fill(inner, title('rivet', a.mood || 'bad', a.title, 'Week ' + S.week), h('p', a.text), end()); }
  box = app.dialog(inner, { must: true, hazard, label: 'Decision', onclose: () => { if (box && !box.isConnected) box = null; } });
};
})(globalThis.DC = globalThis.DC || {});
