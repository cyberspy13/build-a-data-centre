// The end of the project: what the client gets, and what an honest engineer would say about it.
(function (DC) {
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const line = (x, a, b) => clamp((x - a) / (b - a));                 // 0 at a, 1 at b
const wk = n => n === 1 ? '1 week' : n + ' weeks';
const M = v => (v < 0 ? '−' : '') + '$' + Math.abs(v).toFixed(1) + 'M';

DC.finish = function (S) {
  const T = S.test || { faults: [] };
  S.phase = 'report'; S.end = S.week;
  for (const f of T.faults) if (!f.fixed) S.flaws += f.minutes;
  S.quality = clamp(S.quality + (T.skipped ? -.1 : .04));
  if (S.marks.includes('flex')) S.flaws += 4;
  if (S.marks.includes('thirsty')) S.flaws += 12;
  const g = S.prep.grid;                                             // still waiting for the grid: the gas engines run the servers
  if (g && g.st !== 'done' && DC.state(S, 'bridge') === 'done') { S.gasWeeks = Math.round(g.left); DC.pay(S, S.gasWeeks * DC.clientById[S.client].mw * .011, 'extra'); }
  const law = DC.lawCheck(S); if (law && !law.ok) { DC.pay(S, 2.5, 'extra'); S.fined = true; }
  DC.note(S, 'The client moves in.', 'good');
};

// All results in one place. Pure calculation, so it can also answer "what if?"
DC.results = function (S) {
  const { client, region } = DC.ctx(S), w = client.weights, down = DC.downtime(S), op = DC.operation(S), law = DC.lawCheck(S), lay = S.layout ? DC.checkLayout(S) : { score: 60, items: [] };
  const end = S.end || S.week, cats = [], cat = (id, name, part, why) => cats.push({ id, name, max: w[id], part: clamp(part), points: clamp(part) * w[id], why });
  const say = (ok, text) => ({ ok, text });

  const r = down.total / down.limit, worst = Object.entries(down.parts).sort((a, b) => b[1] - a[1])[0];
  cat('uptime', 'Uptime', r <= 1 ? .78 + .22 * line(r, 1, .45) : .8 * line(r, 2.6, 1), [
    say(r <= 1, `Expected downtime: ${DC.minutes(down.total)} per year. The client accepts ${DC.minutes(down.limit)}.`), say(true, `Biggest risk: ${DC.DOWN_NAMES[worst[0]].toLowerCase()}, ${DC.minutes(worst[1])}.`)]);

  const left = S.money / S.budget, bill = op.bill / client.bill;
  cat('money', 'Money', .72 * (left >= 0 ? .66 + .34 * line(left, 0, .1) : .66 * line(left, -.2, 0)) + .28 * line(bill, 1.9, .85), [
    say(left >= 0, S.broke ? 'The money ran out before the end.' : left >= 0 ? `${M(S.money)} left of ${M(S.budget)}.` : `${M(-S.money)} over the budget.`), say(bill <= 1, `Energy costs $${op.bill.toFixed(3)} per server kWh, or ${M(op.yearBill)} per year.`)]);

  const lateBy = (end - S.deadline) / S.deadline;
  cat('time', 'Time', lateBy <= 0 ? .84 + .16 * line(-lateBy, 0, .08) : .84 * line(lateBy, .28, 0), [say(lateBy <= 0, S.broke ? 'Never finished.' : lateBy === 0 ? `Ready in week ${end}, exactly on the date in the contract.` : lateBy < 0 ? `Ready in week ${end}, ${wk(S.deadline - end)} before the date in the contract.` : `Ready in week ${end}, ${wk(end - S.deadline)} too late.`), ...(S.delay > 6 ? [say(false, `Problems on site cost you ${S.delay} weeks.`)] : [])]);

  const co2 = op.co2 + (S.gasWeeks ? Math.min(250, S.gasWeeks * 3) : 0), wet = op.wue * (.5 + region.water * .2) * (S.marks.includes('reclaimed') ? .4 : 1);
  cat('green', 'Energy and nature', .4 * line(op.pue, 1.48, 1.11) + .34 * line(Math.log(Math.max(20, co2)), Math.log(600), Math.log(32)) + .16 * line(wet, 2, .15) + .1 * (op.reuse ? 1 : .1), [
    say(op.pue <= 1.3, `PUE ${op.pue.toFixed(2)}. The world average is about 1.5.`), say(co2 < 150, `${Math.round(co2)} g of CO₂ per server kWh.`), say(wet < .8, op.wue < .05 ? 'Almost no water for cooling.' : `${op.wue.toFixed(1)} litres of water per server kWh, ${region.water >= 4 ? 'in a dry place' : region.water <= 2 ? 'where water is easy to get' : 'in an average place'}.`), ...(op.reuse ? [say(true, 'Your waste heat warms the neighbours.')] : []), ...(S.gasWeeks ? [say(false, `The site runs on gas engines for another ${wk(S.gasWeeks)}.`)] : [])]);

  const wishes = client.wishes.map(x => DC.wish(S, x, { op, co2, left, end }));
  cat('wishes', 'Wishes of the client', wishes.filter(x => x.ok).length / wishes.length, wishes);

  const T = S.test || {}, clean = T.skipped ? 0 : T.pass ? (T.runs > 1 ? .8 : 1) : .35, good = 1 - (S.marks.includes('surprise') ? .4 : 0) - (S.marks.includes('gravel') ? .4 : 0);
  cat('site', 'Engineering on site', .5 * lay.score / 100 + .3 * clean + .2 * clamp(good), [say(lay.score >= 80, `Site layout: ${lay.score} of 100.`), say(clean >= .8, T.skipped ? 'You never pulled the plug. Nobody knows if it works.' : T.pass ? (T.runs > 1 ? 'The big test found problems, and you repaired them.' : 'The big test passed at the first try.') : 'The site opened with known faults.'),
    ...(S.marks.includes('surprise') ? [say(false, 'You started to dig without a ground survey.')] : []), ...(S.marks.includes('gravel') ? [say(false, 'The transformers did not survive your gravel road.')] : [])]);

  const q = S.quiz; cat('know', 'Knowledge', q.total ? q.right / q.total : 0, [say(q.right >= q.total * .7, `${q.right} of ${q.total} questions right.`)]);

  let total = cats.reduce((a, c) => a + c.points, 0);
  const fine = law && !law.ok ? 8 : 0; total = Math.round(Math.max(0, total - fine)); if (S.broke) total = Math.min(total, 25);
  // the grade belongs to the points the player sees: 56.7 shows as 57 points, so it is a C. The leaderboard server checks this
  return { cats, total, grade: DC.grade(total), down, op, co2, law, fine, lay, end, wishes };
};
DC.grade = t => t >= 90 ? 'S' : t >= 80 ? 'A' : t >= 69 ? 'B' : t >= 57 ? 'C' : t >= 45 ? 'D' : t >= 30 ? 'E' : 'F';
DC.minutes = m => m >= 600 ? (m / 60).toFixed(0) + ' hours' : m >= 120 ? (m / 60).toFixed(1) + ' hours' : Math.round(m) + ' minutes';

// Did the client get this wish?
DC.wish = function (S, w, known) {
  const op = (known && known.op) || DC.operation(S), region = DC.regionById[S.region]; let ok, now;
  switch (w.id) {
    case 'ms': ok = region.ms <= w.max; now = region.ms + ' ms'; break;
    case 'bill': ok = op.bill <= w.max; now = '$' + op.bill.toFixed(3); break;
    case 'pue': ok = op.pue <= w.max + .0049; now = op.pue.toFixed(2); break;
    case 'wue': ok = op.wue <= w.max; now = op.wue.toFixed(2) + ' L'; break;
    case 'co2': { const c = known && known.co2 != null ? known.co2 : op.co2; ok = c <= w.max; now = Math.round(c) + ' g'; break; }
    case 'left': { const f = known && known.left != null ? known.left : (DC.forecast(S) || {}).left / S.budget; ok = f >= w.min; now = (f * 100).toFixed(0) + '%'; break; }
    case 'security': ok = DC.option(S.design, 'security').level >= 3; now = DC.option(S.design, 'security').name; break;
    case 'fibre2': { const two = S.net.fibres >= 2, sh = S.net.shared; ok = two && sh < .12; now = !two ? 'one route' : sh < .12 ? 'two separate routes' : Math.round(sh * 100) + '% side by side'; break; }
    case 'early': { const e = S.end || (DC.forecast(S) || {}).end; ok = e <= S.deadline; now = 'week ' + e; break; }
  }
  return { ok, text: w.text, now, id: w.id };
};

// What would have been better? Tries every other option of every decision, one at a time.
DC.whatIf = function (S) {
  const now = DC.results(S), cost0 = DC.buildCost(S).total, weeks0 = DC.buildWeeks(S), list = [];
  for (const c of DC.choices) for (const o of c.options) {
    if (o.id === S.design[c.id] || DC.blocked(S, c.id, o) || (c.id === 'structure' && ['mine', 'sea'].includes(S.plot.kind)) || c.id === 'orders' || c.id === 'structure') continue;
    const d = { ...S.design, [c.id]: o.id }, T = { ...S, design: d, quality: clamp(S.quality + (c.id === 'builder' ? (o.quality || 0) - (DC.option(S.design, 'builder').quality || 0) : 0)) };
    const extra = DC.buildCost(T).total - cost0; T.money = S.money - extra - (S.money - extra < 0 ? .06 * Math.max(0, extra) : 0); T.end = (S.end || S.week) + DC.buildWeeks(T) - weeks0;
    if (S.fined && DC.lawCheck(T) && DC.lawCheck(T).ok) T.money += 2.5;
    const r = DC.results(T), gain = r.total - now.total; if (gain >= 1) list.push({ choice: c, from: DC.option(S.design, c.id), to: o, gain, extra });
  }
  const best = {}; for (const x of list.sort((a, b) => b.gain - a.gain || a.extra - b.extra)) if (!best[x.choice.id]) best[x.choice.id] = x;
  const out = Object.values(best);
  if (S.net.fibres < 2) { const r = DC.results({ ...S, net: { ...S.net, fibres: 2, shared: 0 } }); if (r.total - now.total >= 1) out.push({ fibre: true, gain: r.total - now.total, extra: .5 }); }
  return out.sort((a, b) => b.gain - a.gain).slice(0, 3);
};
})(globalThis.DC = globalThis.DC || {});
