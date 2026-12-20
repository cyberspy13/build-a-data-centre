// Every design decision, with its effects as plain numbers so they are easy to change.
//
// Cost effects multiply one part of the building cost:  shell, elec, cool, safe   (all = the whole building)
//   flat = extra US$ million      perMW = extra US$ million per MW of IT power
// weeks = longer or shorter construction        loss = power lost in UPS and cables, as a share of IT power
// min   = minutes of downtime per year at a normal site       k = multiplier on another number (see engine/design.js)
(function (DC) {
DC.tabs = [
  { id: 'hall', name: 'Building' }, { id: 'power', name: 'Power' }, { id: 'cool', name: 'Cooling' },
  { id: 'safe', name: 'Safety' }, { id: 'energy', name: 'Energy and people' }, { id: 'work', name: 'Delivery' },
];
DC.choices = [
// ------------------------------------------------------------------ building
{ id: 'structure', tab: 'hall', name: 'Type of building', ask: 'What do we put on the land?', options: [
  { id: 'steel', name: 'One-floor steel hall', text: 'Like a big warehouse. Quick and simple, but it needs the most land.', shell: 1, floors: 1 },
  { id: 'concrete', name: 'Two-floor concrete', text: 'Half the footprint. Heavy racks upstairs need thick concrete floors and strong lifts.', shell: 1.2, floors: 2, weeks: 5 },
  { id: 'tower', name: 'Four-floor tower', text: 'Normal in Tokyo and Singapore, where land costs more than concrete.', shell: 1.48, floors: 4, weeks: 12 },
  { id: 'modules', name: 'Factory-made modules', text: 'Finished rooms arrive on trucks. Very quick on site. The trucks need a strong road.', shell: 1.16, elec: 1.02, floors: 1, weeks: -11, area: 1.1 } ] },
{ id: 'air', tab: 'hall', name: 'Airflow in the hall', ask: 'How do we keep cold and hot air apart?', options: [
  { id: 'open', name: 'Open aisles', text: 'The old way. Cold and hot air mix, so fans and chillers must work harder.', cool: .97, fan: 1.5, bypass: 4 },
  { id: 'cold', name: 'Cold aisle containment', text: 'Doors and a roof close the cold aisle. The cheapest big win in a data hall.', fan: 1 },
  { id: 'hot', name: 'Hot aisle containment', text: 'The hot air is caught and led away. Best for dense racks. The rest of the room stays cool.', cool: 1.02, fan: .85 } ] },
{ id: 'temp', tab: 'hall', name: 'Air temperature for servers', ask: 'How cold should the server inlet be?', options: [
  { id: 't20', name: '20 °C', text: 'Feels safe, but mostly wastes energy. Modern servers do not need it.', s: 20 },
  { id: 't24', name: '24 °C', text: 'A comfortable middle.', s: 24 },
  { id: 't27', name: '27 °C', text: 'The top of the range that ASHRAE recommends. It saves the most energy, but leaves less time if cooling stops.', s: 27 } ] },
// ------------------------------------------------------------------ power
{ id: 'power', tab: 'power', name: 'Power redundancy', ask: 'How many spare machines?', options: [
  { id: 'n', name: 'N: no spare', text: 'Just enough machines. Every repair or failure stops the servers.', elec: .84, loss: .045, min: 620, perOut: 55 },
  { id: 'n1', name: 'N+1: one spare', text: 'One extra machine in each group. Good enough for most clients.', elec: 1, loss: .05, min: 26, perOut: 5 },
  { id: 'n32', name: 'Shared spare (3 makes 2)', text: 'Three systems, and any two can carry everything. The big cloud companies like this one.', elec: 1.13, loss: .052, min: 12, perOut: 2 },
  { id: '2n', name: '2N: everything twice', text: 'Two complete power systems, A and B. One can burn down and nobody notices.', elec: 1.29, loss: .062, min: 5, perOut: 1 } ] },
{ id: 'battery', tab: 'power', name: 'UPS energy store', ask: 'What carries the load until the generators run?', options: [
  { id: 'vrla', name: 'Lead-acid batteries', text: 'Cheap and well known. Heavy, sensitive to heat, and worn out after 5 to 8 years.', elec: .985, secs: 420, k: 1.15 },
  { id: 'lfp', name: 'Lithium iron phosphate', text: 'Lasts 10 to 15 years and is hard to set on fire. Half the weight of lead.', elec: 1, secs: 420, k: 1 },
  { id: 'nmc', name: 'Lithium NMC', text: 'The smallest battery. But once it burns, it is very hard to stop.', elec: 1.005, secs: 420, k: 1, fireRisk: 1 },
  { id: 'fly', name: 'Flywheel', text: 'A heavy spinning wheel, no chemicals. It only lasts about 20 seconds, so the generators must start first time.', elec: 1.02, secs: 20, k: 1.3 } ] },
{ id: 'gens', tab: 'power', name: 'Backup generators', ask: 'What runs when the grid is gone?', options: [
  { id: 'diesel', name: 'Diesel', text: 'Starts in about 10 seconds. Loud, dirty and reliable. The world standard.', elec: 1, start: 12, gk: 1, co2: 4 },
  { id: 'hvo', name: 'Renewable diesel (HVO)', text: 'The same engines, with fuel made from waste oil. Up to 90% less CO₂, but the fuel costs more.', elec: 1.004, start: 12, gk: 1, co2: .5 },
  { id: 'gas', name: 'Gas engines', text: 'Cleaner, and no fuel tank. They start more slowly and need the gas network to keep working.', elec: 1.03, start: 75, gk: 1.35, co2: 3 },
  { id: 'none', name: 'No generators, big batteries', text: 'About 4 hours of batteries instead of engines. Quiet and clean, but a long blackout wins.', elec: 1.02, start: 0, gk: 2.2, co2: 0 } ] },
{ id: 'fuel', tab: 'power', name: 'Fuel on site', ask: 'How long can we run alone?', options: [
  { id: 'f12', name: '12 hours', text: 'Enough for normal power cuts, if the fuel truck can reach us.', flat: .2, hours: 12, long: 1.6 },
  { id: 'f24', name: '24 hours', text: 'A common choice in cities.', flat: .4, hours: 24, long: 1.15 },
  { id: 'f48', name: '48 hours', text: 'A common choice for banks and cloud companies.', flat: .75, hours: 48, long: .85 },
  { id: 'f96', name: '96 hours', text: 'For places where storms or earthquakes can cut roads. Old fuel must be tested and cleaned.', flat: 1.4, hours: 96, long: .65 } ] },
// ------------------------------------------------------------------ cooling
{ id: 'cooling', tab: 'cool', name: 'Cooling system', ask: 'How does the heat leave the building?', options: [
  { id: 'dx', name: 'Simple air conditioning (DX)', text: 'Many small units with gas compressors. Cheap and easy, but hungry for power.', cool: .8, ck: .9, maxKw: 15 },
  { id: 'chiller', name: 'Air-cooled chillers', text: 'Machines on the roof or in the yard make cold water. On cool days, outside air does the work for free.', cool: 1, ck: 1, maxKw: 30 },
  { id: 'tower', name: 'Cooling towers', text: 'Water evaporates and carries the heat away. Very efficient in hot places, but it drinks a lot of water.', cool: 1.07, ck: 1.15, maxKw: 35, water: 1 },
  { id: 'fresh', name: 'Fresh outside air', text: 'Big fans blow filtered outside air through the hall. Super cheap to run. Smoke, dust, salt and wet air are the enemy.', cool: .74, ck: 1.35, maxKw: 15, weather: 1 },
  { id: 'evap', name: 'Indirect evaporative', text: 'Outside air cools the inside air through a heat exchanger. On hot days a little water helps.', cool: .95, ck: 1.05, maxKw: 25, water: .5 },
  { id: 'liquid', name: 'Liquid to the chip', text: 'Warm water flows over the processors. The only sensible way above 40 kW per rack. Overkill for small racks.', cool: 1.36, ck: 1.1, maxKw: 150, liquid: .75 },
  { id: 'bath', name: 'Immersion baths', text: 'Servers swim in a special oil that does not conduct electricity. Extremely efficient, and extremely messy to repair.', cool: 1.6, ck: 1.2, maxKw: 250, liquid: .95, weeks: 3 },
  { id: 'sea', name: 'Cold sea or mine water', text: 'Pumps bring cold water to a heat exchanger. No compressors. Only possible next to cold water.', cool: .96, flat: 4, ck: .95, maxKw: 40, coast: 1 } ] },
{ id: 'spare', tab: 'cool', name: 'Cooling redundancy', ask: 'How many spare cooling machines?', options: [
  { id: 'c0', name: 'N: no spare', text: 'If one machine stops on a hot day, the hall gets too hot.', cool: .87, min: 300 },
  { id: 'c1', name: 'N+1: one spare', text: 'You can repair one machine while the others work.', cool: 1, min: 17 },
  { id: 'c2', name: 'N+2: two spares', text: 'One machine in repair, another one breaks, still fine.', cool: 1.13, min: 5 } ] },
{ id: 'buffer', tab: 'cool', name: 'Cold water store', ask: 'After a power cut, chillers need minutes to restart. What cools the hall until then?', options: [
  { id: 'b0', name: 'Nothing', text: 'The room itself must be enough. Fine for small racks, dangerous for hot ones.', mins: 0 },
  { id: 'b5', name: 'Tank for 5 minutes', text: 'A tank of cold water covers the restart.', flat: .5, mins: 5 },
  { id: 'b15', name: 'Tank for 15 minutes', text: 'Time to restart, and time to think.', flat: 1.2, mins: 15 } ] },
// ------------------------------------------------------------------ safety
{ id: 'fire', tab: 'safe', name: 'Fire protection', ask: 'What happens when something burns?', options: [
  { id: 'wet', name: 'Normal sprinklers', text: 'Pipes full of water over the servers. Cheap. One broken pipe is a disaster of its own.', safe: .9, min: 9 },
  { id: 'pre', name: 'Dry-pipe sprinklers and smoke sniffers', text: 'The pipes stay empty until two alarms agree. Very sensitive detectors smell smoke early.', safe: 1, min: 3.5 },
  { id: 'gas', name: 'Inert gas', text: 'Gas pushes the oxygen out and leaves no mess. It needs airtight rooms, and it does not stop a battery fire.', safe: 1.14, min: 2.5 },
  { id: 'mist', name: 'Water mist', text: 'Very small drops cool the fire with little water. Good with lithium batteries.', safe: 1.1, min: 2.5, coolsBattery: 1 } ] },
{ id: 'security', tab: 'safe', name: 'Security', ask: 'Who may come in?', options: [
  { id: 's1', name: 'Fence and cameras', text: 'Keeps out curious people, but not professionals.', safe: .88, level: 1, min: 6 },
  { id: 's2', name: 'Guards and double doors', text: 'Guards day and night, and a small room with two doors that never open together.', safe: 1, level: 2, min: 2 },
  { id: 's3', name: 'Fortress', text: 'Walls that stop trucks, fingerprints, body weight checks and separate cages.', safe: 1.4, flat: .6, level: 3, min: .7 } ] },
{ id: 'quake', tab: 'safe', name: 'Earthquake design', ask: 'What if the ground moves?', hazard: 0, options: [
  { id: 'no', name: 'Normal building code', text: 'Enough for quiet ground.' },
  { id: 'yes', name: 'Earthquake bracing', text: 'Stronger frame, racks fixed to the floor, pipes that can bend. Standard in Japan.', shell: 1.09, elec: 1.01, guard: 1 } ] },
{ id: 'flood', tab: 'safe', name: 'Flood design', ask: 'What if the water comes?', hazard: 1, options: [
  { id: 'no', name: 'Normal ground level', text: 'Fine on a hill.' },
  { id: 'yes', name: 'Raised floor level and flood walls', text: 'Lift everything 1.5 m and keep generators and switchgear out of the basement.', flat: 2.2, guard: 1 } ] },
{ id: 'storm', tab: 'safe', name: 'Storm design', ask: 'What if the roof flies away?', hazard: 2, options: [
  { id: 'no', name: 'Normal roof and walls', text: 'Enough for normal weather.' },
  { id: 'yes', name: 'Storm-proof shell', text: 'Concrete panels, a heavier roof, and cages around the machines outside.', shell: 1.07, flat: .4, guard: 1 } ] },
// ------------------------------------------------------------------ energy and people
{ id: 'energy', tab: 'energy', name: 'Where the electricity comes from', ask: 'Who do we buy from?', options: [
  { id: 'grid', name: 'Normal grid power', text: 'You get the same mix as everyone else in the country.', price: 1, carbon: 1 },
  { id: 'ppa', name: 'Green power contract', text: 'A 10-year deal with a new wind or solar farm (PPA). A bit more expensive, much cleaner.', price: 1.06, carbon: .15 },
  { id: 'solar', name: 'Green contract and own solar field', text: 'Panels on your spare land. Reality check: they cover only a few percent of what the servers eat.', price: 1.03, carbon: .13, flat: 1.6, solar: 1 } ] },
{ id: 'heat', tab: 'energy', name: 'Waste heat', ask: 'All the electricity becomes heat. Throw it away?', options: [
  { id: 'no', name: 'Blow it into the sky', text: 'Simple, and what most data centres still do.' },
  { id: 'yes', name: 'Give it to the neighbours', text: 'Pipes and heat pumps warm homes, greenhouses or fish farms. It needs somebody who wants it.', flat: 2.1, reuse: 1 } ] },
{ id: 'staff', tab: 'energy', name: 'Team on site', ask: 'Who looks after the building?', options: [
  { id: 'lean', name: 'Small day team', text: 'At night, a technician has to drive in first.', min: 44, run: .9 },
  { id: 'shift', name: 'Team day and night', text: 'Somebody is always there. The standard for serious clients.', min: 17, run: 2 },
  { id: 'expert', name: 'Expert team with drills', text: 'They practise failures every month and follow written steps. Most big outages start with a human mistake.', min: 7, run: 3.1 } ] },
// ------------------------------------------------------------------ delivery
{ id: 'builder', tab: 'work', name: 'Main contractor', ask: 'Who builds it?', options: [
  { id: 'cheap', name: 'The lowest price', text: 'Never built a data centre before, but very friendly on the phone.', all: .955, weeks: 7, quality: -.22 },
  { id: 'solid', name: 'Experienced builder', text: 'Has done this ten times. Knows where the problems hide.', all: 1, quality: 0 },
  { id: 'fast', name: 'Fast-track team', text: 'Night shifts and many crews at the same time. You pay for the hurry.', all: 1.045, weeks: -9, quality: -.05 } ] },
{ id: 'orders', tab: 'work', name: 'Transformers and switchgear', ask: 'These take more than a year to arrive. How do we buy them?', options: [
  { id: 'factory', name: 'Normal factory order', text: 'The best price, and the longest queue.', lead: 66 },
  { id: 'slot', name: 'Pay for a reserved slot', text: 'Big buyers pay to jump the queue.', elec: 1.045, lead: 42 },
  { id: 'used', name: 'Used, from a broker', text: 'Available almost at once. Nobody knows its whole life story.', elec: 1.01, lead: 16, k: 1.35 } ] },
];
DC.choiceById = Object.fromEntries(DC.choices.map(c => [c.id, c]));
DC.option = (design, id) => DC.choiceById[id].options.find(o => o.id === design[id]);
})(globalThis.DC = globalThis.DC || {});
