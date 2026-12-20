// The five clients. Their budgets average $150M. The client brings the servers, so IT hardware is not in the budget.
//   mw      IT power the client needs          kw      power per rack
//   target  uptime promised to the client      weeks   the date in the contract
//   bill    US$ per IT kWh the client expects to pay for energy (price x PUE)
//   weights how the final score is shared out (sum = 100)
(function (DC) {
DC.clients = [
{ id: 'stream', name: 'Popcorn TV', kind: 'Video streaming', budget: 130, mw: 8, target: .999, weeks: 118, kw: 8, bill: .12, level: 'Good first project',
  pitch: 'Our viewers get angry if a film stops, but nobody gets hurt. Build it cheap, and keep the energy bill low.',
  wishes: [{ id: 'ms', max: 15, text: 'Close to viewers: 15 ms or less' }, { id: 'bill', max: .12, text: 'Energy cost under $0.12 per IT kWh' }, { id: 'left', min: .04, text: 'Give back at least 4% of the budget' }],
  weights: { uptime: 20, money: 24, time: 15, green: 12, wishes: 12, site: 9, know: 8 } },
{ id: 'cloud', name: 'Nine Clouds', kind: 'Public cloud', budget: 160, mw: 9, target: .9998, weeks: 116, kw: 10, bill: .14, level: 'Medium',
  pitch: 'Thousands of companies will live on these servers. We want two separate fibre routes, and a site close to the big cities.',
  wishes: [{ id: 'ms', max: 10, text: 'Close to the big cities: 10 ms or less' }, { id: 'fibre2', text: 'Two fibre routes that never touch' }, { id: 'pue', max: 1.25, text: 'PUE of 1.25 or better' }],
  weights: { uptime: 25, money: 18, time: 15, green: 13, wishes: 12, site: 9, know: 8 } },
{ id: 'green', name: 'Moss Cloud', kind: 'Low-carbon hosting', budget: 120, mw: 6, target: .9998, weeks: 122, kw: 8, bill: .14, level: 'Medium',
  pitch: 'Our customers check every gram of carbon and every litre of water. If it is not green, we cannot sell it.',
  wishes: [{ id: 'pue', max: 1.2, text: 'PUE of 1.20 or better' }, { id: 'wue', max: .2, text: 'Almost no water: 0.2 L per kWh or less' }, { id: 'co2', max: 80, text: 'Under 80 g CO₂ per IT kWh' }],
  weights: { uptime: 18, money: 15, time: 10, green: 28, wishes: 12, site: 9, know: 8 } },
{ id: 'bank', name: 'Old Oak Bank', kind: 'Banking', budget: 150, mw: 5, target: .9999, weeks: 124, kw: 6, bill: .2, level: 'Hard',
  pitch: 'One minute offline costs us a fortune, and the regulator watches. Build a fortress that never sleeps.',
  wishes: [{ id: 'security', text: 'High security: guards, walls and biometric doors' }, { id: 'fibre2', text: 'Two fibre routes that never touch' }, { id: 'ms', max: 10, text: 'Close to a big city: 10 ms or less' }],
  weights: { uptime: 34, money: 12, time: 10, green: 10, wishes: 14, site: 12, know: 8 } },
{ id: 'ai', name: 'Curious Machines', kind: 'AI training lab', budget: 190, mw: 11, target: .999, weeks: 106, kw: 80, bill: .1, level: 'Hard',
  pitch: 'Each of our racks uses as much power as 60 homes. We need a lot of cheap power, and we need it soon. Distance does not matter.',
  wishes: [{ id: 'bill', max: .1, text: 'Energy cost under $0.10 per IT kWh' }, { id: 'early', text: 'Finished before the contract date' }, { id: 'pue', max: 1.2, text: 'PUE of 1.20 or better' }],
  weights: { uptime: 16, money: 18, time: 24, green: 13, wishes: 12, site: 9, know: 8 } },
];
DC.clientById = Object.fromEntries(DC.clients.map(c => [c.id, c]));
})(globalThis.DC = globalThis.DC || {});
