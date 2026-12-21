// "Pull the plug": we switch off the grid on purpose and watch what happens, second by second.
(function (DC) {
const LIMIT = 32;                                                  // °C at the server inlet, the top of the normal allowed range (ASHRAE class A1)
const RESTART = { dx: 90, chiller: 185, tower: 220, fresh: 15, evap: 30, liquid: 185, bath: 60, sea: 25 };   // seconds until the cooling is back at full power

const CHILLERS = ['chiller', 'tower', 'liquid'];                   // cooling with chillers: after a blackout they wait for a start command

// Small mistakes that the builders leave behind. Even a careful team leaves a few, that is why everybody tests; sloppy work leaves many more.
// Reports of real outages blame the UPS and the transfer switches even more often than the generators (Uptime Institute),
// and a weak starter battery is the usual reason why a generator does not start. Rolled once, they stay until somebody finds them.
DC.testFaults = function (S) {
  const sloppy = 1 - S.quality, d = S.design, gens = d.gens !== 'none', f = [], may = (p, fault) => { if (DC.roll(S) < p) f.push(fault); };
  if (gens) may(.08 + sloppy * .6, { id: 'gen', title: 'One generator did not start', text: 'A loose cable on its starter battery, the most common reason why generators do not start. Ten minutes to repair, two years to notice.', cost: .08, weeks: 1, minutes: 14 });
  may(.04 + sloppy * .5, { id: 'ups', title: 'A UPS went to bypass', text: 'A wrong setting sent it to bypass instead of to its batteries, so its row of racks lost power for a moment. In real outages the UPS is blamed more often than the generators.', cost: .07, weeks: 1, minutes: 20 });
  may(.03 + sloppy * .8, { id: 'switch', title: 'A breaker was set wrong', text: 'It switched off a whole row of racks instead of one. Somebody typed 160 instead of 1600.', cost: .06, weeks: 1, minutes: 18 });
  if (gens) may(.04 + sloppy * .5, { id: 'ats', title: 'A transfer switch stayed on the generators', text: 'When the grid came back, it did not switch back by itself. Somebody had to do it by hand, and the engines burnt fuel for nothing.', cost: .05, weeks: 1, minutes: 8 });
  if (CHILLERS.includes(d.cooling)) may(.05 + sloppy * .5, { id: 'restart', title: 'The chillers did not restart by themselves', text: 'After a blackout they wait for a start command, and the control system never sent it. A technician had to press the button.', cost: .06, weeks: 1, minutes: 25 });
  may(.02 + sloppy * .6, { id: 'smoke', title: 'The smoke alarm did not stop the fans', text: 'In a real fire, the fans would blow smoke into every hall.', cost: .05, weeks: 1, minutes: 9 });
  if ((S.prep.ground || {}).effect === 'settle') may(.6, { id: 'settle', title: 'A door does not close any more', text: 'The concrete raft sank by 3 cm on one side. The floor must be lifted and levelled.', cost: .7, weeks: 2, minutes: 12 });
  if (d.cooling === 'liquid') may(.03 + sloppy * .8, { id: 'drip', title: 'A wet floor in hall 2', text: 'One pipe connection opened when the pumps started again.', cost: .15, weeks: 1, minutes: 22 });
  return f;
};

DC.runTest = function (S, before) {
  const client = DC.clientById[S.client], O = id => DC.option(S.design, id), bat = O('battery'), gens = O('gens'), cooling = O('cooling'), buffer = O('buffer').mins * 60, base = O('temp').s;
  const faults = before ? before.faults : DC.testFaults(S), open = id => faults.some(f => f.id === id && !f.fixed), none = gens.id === 'none';
  const ready = none ? 0 : gens.start + 8, store = none ? 14400 : bat.secs;           // seconds until the generators carry the load, seconds in the battery
  const lost = open('gen') && S.design.power === 'n';                                   // no spare machine: the others are overloaded and stop
  const dark = lost ? [store, 600] : ready > store ? [store, ready] : null;
  const planned = none ? 5 + RESTART[cooling.id] : ready + RESTART[cooling.id], late = open('restart') ? 90 : 0, coolBack = planned + late;   // a chiller without its start command waits for a technician
  const airKw = client.kw * (1 - (cooling.liquid || 0)), rise = .0054 * airKw * (cooling.id === 'bath' ? .4 : 1) * (S.design.air === 'open' ? .8 : 1);   // °C per second without cooling
  const run = back => {                                             // the test second by second, with the cooling back at full power after back seconds
    const T = []; let t = base, max = base;
    for (let s = -30; s <= 600; s += 5) {
      const off = s >= 0 && s < back && s >= buffer, isDark = dark && s >= dark[0] && s < dark[1];
      if (off && !isDark) t += rise * 5 * Math.max(.25, 1 - (t - base) / 60); else if (s >= back) t += (base - t) * .05; else if (isDark) t += (base + 6 - t) * .01;
      max = Math.max(max, t);
      T.push({ s, temp: t, grid: s < 0 || s >= 540, battery: s < 0 ? 1 : none ? 1 - s / store : s < ready ? Math.max(0, 1 - s / store) : Math.min(1, Math.max(0, 1 - ready / store) + (s - ready) / 2400), gens: !none && s >= ready && s < 540 && !(lost && s >= store), cooling: !off && !isDark, it: !isDark });
    }
    return { T, max };
  };
  const { T, max } = run(coolBack), design = late ? run(planned).max : max, steps = [];      // design: the heat the design itself allows, without the fault
  const add = (s, text, bad) => steps.push({ s, text, bad: !!bad, ...(typeof bad === 'string' && { fault: bad }) });     // bad = true, or the id of the fault that shows here
  add(0, 'You pull the plug. The grid is gone.'); add(0, none ? 'The battery field takes over without a blink.' : bat.id === 'fly' ? 'The flywheels carry the servers. They have about 20 seconds.' : 'The batteries carry the servers.');
  if (open('ups')) add(1, 'One UPS goes to bypass instead of to its batteries. Its row of racks loses power for a moment.', 'ups');
  if (buffer) add(10, 'Cold water from the tank keeps the halls cool.'); else add(10, 'The cooling has stopped. The halls get warmer.');
  if (!none) { if (open('gen')) add(gens.start, 'One generator does not start!', 'gen'); if (dark) add(dark[0], lost ? 'The other generators are overloaded and switch off. Everything is dark.' : `The ${bat.name.toLowerCase()} is empty, but the generators are still starting. Everything is dark.`, true); if (!lost) add(ready, dark ? 'The generators take the load. The servers must start again.' : 'The generators take the load.'); }
  if (open('switch')) add(none ? 2 : Math.min(530, ready + 2), 'A breaker trips as the load moves over, and a whole row of racks goes dark. Its setting is wrong.', 'switch');
  if (late) add(Math.min(530, planned), 'The chillers do not start again by themselves. A technician runs to press the button.', 'restart');
  if (max > LIMIT) { const hot = T.find(x => x.temp > LIMIT); add(hot.s, `The server inlet passes ${LIMIT} °C. Servers start to protect themselves and slow down.`, true); }
  add(Math.min(590, coolBack), 'The cooling is back at full power.');
  if (open('drip')) add(Math.min(590, coolBack + 5), 'Water on the floor in hall 2! A pipe connection opened when the pumps started again.', 'drip');
  if (open('settle')) add(300, 'Rivet walks through the hall. A door does not close any more: the floor has sunk on one side.', 'settle');
  if (open('smoke')) add(470, 'Last part of the test: the fire alarm. The fans should stop, but they keep blowing.', 'smoke');
  add(540, 'The grid is back.'); if (open('ats')) add(541, 'One transfer switch stays on the generators. Somebody switches it back by hand.', 'ats'); add(598, 'The test is over.');
  if (design > LIMIT && !faults.some(f => f.id === 'heat' && !f.fixed)) faults.push({ id: 'heat', title: `The halls reached ${Math.round(max)} °C`, text: `Power came back in seconds, but the ${CHILLERS.includes(cooling.id) ? 'chillers' : 'cooling machines'} needed ${Math.round(planned / 60 * 10) / 10} minutes. A tank of cold water closes the gap.`, cost: 1.1, weeks: 3, minutes: 45 });
  if (dark && !lost && !faults.some(f => f.id === 'dark' && !f.fixed)) faults.push({ id: 'dark', title: `The servers were dark for ${dark[1] - dark[0]} seconds`, text: `${bat.name}: ${store} seconds. ${gens.name}: ${ready} seconds to start. These two do not fit together. You need real batteries.`, cost: 1.9, weeks: 4, minutes: 160 });
  if (lost) faults.find(f => f.id === 'gen').minutes = 200;
  const bad = faults.filter(f => !f.fixed);
  return { points: T, steps: steps.sort((a, b) => a.s - b.s), max, limit: LIMIT, faults, dark: !!dark, pass: !bad.length, runs: (before ? before.runs : 0) + 1, coolBack, ready };
};
DC.testFixes = { heat: S => { S.design.buffer = 'b5'; }, dark: S => { S.design.battery = 'lfp'; } };
})(globalThis.DC = globalThis.DC || {});
