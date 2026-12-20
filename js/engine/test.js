// "Pull the plug": we switch off the grid on purpose and watch what happens, second by second.
(function (DC) {
const LIMIT = 32;                                                  // °C at the server inlet, the top of the normal allowed range (ASHRAE class A1)
const RESTART = { dx: 90, chiller: 185, tower: 220, fresh: 15, evap: 30, liquid: 185, bath: 60, sea: 25 };   // seconds until the cooling is back at full power

// small mistakes that bad work leaves behind. They are rolled once, then they stay until somebody finds them
DC.testFaults = function (S) {
  const roll = p => DC.roll(S) < p, sloppy = 1 - S.quality, f = [];
  if (S.design.gens !== 'none' && roll(.2 + sloppy * .7)) f.push({ id: 'gen', title: 'One generator did not start', text: 'A loose cable on its starter battery. Ten minutes to repair, two years to notice.', cost: .08, weeks: 1, minutes: 14 });
  if (roll(sloppy * .9)) f.push({ id: 'switch', title: 'A breaker was set wrong', text: 'It switched off a whole row of racks instead of one. Somebody typed 160 instead of 1600.', cost: .06, weeks: 1, minutes: 18 });
  if (roll(sloppy * .7)) f.push({ id: 'smoke', title: 'The smoke alarm did not stop the fans', text: 'In a real fire, the fans would blow smoke into every hall.', cost: .05, weeks: 1, minutes: 9 });
  if ((S.prep.ground || {}).effect === 'settle' && roll(.6)) f.push({ id: 'settle', title: 'A door does not close any more', text: 'The concrete raft sank by 3 cm on one side. The floor must be lifted and levelled.', cost: .7, weeks: 2, minutes: 12 });
  if (S.design.cooling === 'liquid' && roll(sloppy * .9)) f.push({ id: 'drip', title: 'A wet floor in hall 2', text: 'One pipe connection opened when the pumps started again.', cost: .15, weeks: 1, minutes: 22 });
  return f;
};

DC.runTest = function (S, before) {
  const client = DC.clientById[S.client], O = id => DC.option(S.design, id), bat = O('battery'), gens = O('gens'), cooling = O('cooling'), buffer = O('buffer').mins * 60, base = O('temp').s;
  const faults = before ? before.faults : DC.testFaults(S), open = id => faults.some(f => f.id === id && !f.fixed), none = gens.id === 'none';
  const ready = none ? 0 : gens.start + 8, store = none ? 14400 : bat.secs;           // seconds until the generators carry the load, seconds in the battery
  const lost = open('gen') && S.design.power === 'n';                                   // no spare machine: the others are overloaded and stop
  const dark = lost ? [store, 600] : ready > store ? [store, ready] : null;
  const coolBack = none ? 5 + RESTART[cooling.id] : ready + RESTART[cooling.id], airKw = client.kw * (1 - (cooling.liquid || 0)), rise = .0054 * airKw * (cooling.id === 'bath' ? .4 : 1) * (S.design.air === 'open' ? .8 : 1);   // °C per second without cooling
  const T = [], steps = []; let t = base, max = base;
  for (let s = -30; s <= 600; s += 5) {
    const off = s >= 0 && s < coolBack && s >= buffer, isDark = dark && s >= dark[0] && s < dark[1];
    if (off && !isDark) t += rise * 5 * Math.max(.25, 1 - (t - base) / 60); else if (s >= coolBack) t += (base - t) * .05; else if (isDark) t += (base + 6 - t) * .01;
    max = Math.max(max, t);
    T.push({ s, temp: t, grid: s < 0 || s >= 540, battery: s < 0 ? 1 : none ? 1 - s / store : s < ready ? Math.max(0, 1 - s / store) : Math.min(1, Math.max(0, 1 - ready / store) + (s - ready) / 2400), gens: !none && s >= ready && s < 540 && !(lost && s >= store), cooling: !off && !isDark, it: !isDark });
  }
  const add = (s, text, bad) => steps.push({ s, text, bad: !!bad });
  add(0, 'You pull the plug. The grid is gone.'); add(0, none ? 'The battery field takes over without a blink.' : bat.id === 'fly' ? 'The flywheels carry the servers. They have about 20 seconds.' : 'The batteries carry the servers.');
  if (buffer) add(10, 'Cold water from the tank keeps the halls cool.'); else add(10, 'The cooling has stopped. The halls get warmer.');
  if (!none) { if (open('gen')) add(gens.start, 'One generator does not start!', true); if (dark) add(dark[0], lost ? 'The other generators are overloaded and switch off. Everything is dark.' : `The ${bat.name.toLowerCase()} is empty, but the generators are still starting. Everything is dark.`, true); if (!lost) add(ready, dark ? 'The generators take the load. The servers must start again.' : 'The generators take the load.'); }
  if (max > LIMIT) { const hot = T.find(x => x.temp > LIMIT); add(hot.s, `The server inlet passes ${LIMIT} °C. Servers start to protect themselves and slow down.`, true); }
  add(Math.min(590, coolBack), 'The cooling is back at full power.'); add(540, 'The grid is back. The test is over.');
  if (max > LIMIT && !faults.some(f => f.id === 'heat' && !f.fixed)) faults.push({ id: 'heat', title: `The halls reached ${Math.round(max)} °C`, text: `Power came back in seconds, but the ${cooling.id === 'liquid' || cooling.id === 'chiller' ? 'chillers' : 'cooling machines'} needed ${Math.round(coolBack / 60 * 10) / 10} minutes. A tank of cold water closes the gap.`, cost: 1.1, weeks: 3, minutes: 45 });
  if (dark && !lost && !faults.some(f => f.id === 'dark' && !f.fixed)) faults.push({ id: 'dark', title: `The servers were dark for ${dark[1] - dark[0]} seconds`, text: `${bat.name}: ${store} seconds. ${gens.name}: ${ready} seconds to start. These two do not fit together. You need real batteries.`, cost: 1.9, weeks: 4, minutes: 160 });
  if (lost) faults.find(f => f.id === 'gen').minutes = 200;
  const bad = faults.filter(f => !f.fixed);
  return { points: T, steps: steps.sort((a, b) => a.s - b.s), max, limit: LIMIT, faults, dark: !!dark, pass: !bad.length, runs: (before ? before.runs : 0) + 1, coolBack, ready };
};
DC.testFixes = { heat: S => { S.design.buffer = 'b5'; }, dark: S => { S.design.battery = 'lfp'; } };
})(globalThis.DC = globalThis.DC || {});
