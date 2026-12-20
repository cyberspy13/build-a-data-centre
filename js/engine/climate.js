// Energy model. One year = 12 months x 24 hours. For every hour we work out how hard the cooling must work.
// PUE = all energy used by the building / energy used by the servers. 1.0 would be perfect.
(function (DC) {
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Wet-bulb temperature from air temperature and humidity (Stull 2011)
DC.wetBulb = (t, rh) => t * Math.atan(0.151977 * Math.sqrt(rh + 8.313659)) + Math.atan(t + rh) - Math.atan(rh - 1.676331) + 0.00391838 * Math.pow(rh, 1.5) * Math.atan(0.023101 * rh) - 4.686035;
const es = t => 6.112 * Math.exp(17.62 * t / (243.12 + t));   // water vapour the air can hold

const cache = new Map();
DC.climate = function (region) {
  if (cache.has(region.id)) return cache.get(region.id);
  const [mean, amp, day] = region.t, hours = [];
  for (let m = 0; m < 12; m++) for (let h = 0; h < 24; h++) {
    const dayMean = mean + amp * Math.cos(2 * Math.PI * m / 12), t = dayMean + day * Math.cos(2 * Math.PI * (h - 15) / 24);
    const rh = clamp(region.rh * es(dayMean) / es(t), 8, 100);
    hours.push({ t, tw: Math.min(t, DC.wetBulb(t, rh)) });
  }
  const out = { hours, hottest: mean + amp + day + 6, coldest: mean - amp - day, freeHours: hours.filter(x => x.t < 14).length / hours.length };
  cache.set(region.id, out);
  return out;
};

// kW of cooling power (e) and litres of water (w) per kWh of server heat, for one hour
function hourly(id, h, S, fan, sea) {
  const chilled = S - 6, fans = .046 * fan;
  const free = clamp((chilled + 7 - h.t) / 13, 0, 1);              // share of heat removed by cold outside air alone
  const copAir = clamp(4.9 - .085 * (h.t - 20) + .08 * (chilled - 16), 2.6, 7.5);
  const chiller = (1 - free) / copAir + .02 * free + .026;
  switch (id) {
    case 'dx': return { e: 1 / clamp(3.5 - .06 * (h.t - 20) + .05 * (S - 22), 2, 4.6) + .058 * fan, w: 0 };
    case 'chiller': return { e: chiller + fans, w: 0 };
    case 'tower': {
      const f = clamp((chilled + 3 - h.tw) / 11, 0, 1), cop = clamp(9.4 - .16 * (h.tw - 18) + .14 * (chilled - 16), 5, 11);
      return { e: (1 - f) / cop + .03 + fans, w: 1.75 * clamp(.55 + h.t / 60, .4, 1) };
    }
    case 'fresh': return { e: .038 * fan + Math.max(0, h.tw - (S - 9)) * .022, w: h.t > S ? .45 : .02 };   // humid air must be dried first
    case 'evap': return { e: .046 * fan + .008 + Math.max(0, h.tw - (S - 7)) * .023, w: clamp((h.t - (S - 11)) / 14, 0, 1) * .75 };
    case 'sea': {
      const warm = clamp((sea - (S - 13)) / 12, 0, 1);
      return { e: .03 + fans + warm / 7.5, w: 0 };
    }
    case 'liquid': return { e: .75 * (.022 + Math.max(0, h.t - 34) * .012) + .25 * (chiller + fans) + .008, w: 0 };
    case 'bath': return { e: .95 * (.022 + Math.max(0, h.t - 38) * .012) + .05 * chiller + .006, w: 0 };
  }
}

// Yearly efficiency of a design at a place. Returns PUE, its parts, and litres of water per server kWh.
DC.efficiency = function (design, region, site) {
  const O = id => DC.option(design, id), c = O('cooling'), air = O('air');
  const S = O('temp').s - (air.bypass || 0), sea = site && site.cold != null ? site.cold : 12;
  let e = 0, w = 0, peak = 0;
  const { hours } = DC.climate(region);
  for (const h of hours) { const r = hourly(c.id, h, S, air.fan, sea); e += r.e; w += r.w; peak = Math.max(peak, r.e); }
  e /= hours.length; w /= hours.length;
  if (O('spare').id === 'c0') e *= 1.04;                            // machines run flat out
  if (site && site.hot) e += .13;                                    // rock that is warmer than the servers
  const power = O('power').loss + (O('battery').id === 'fly' ? .004 : 0), other = .018;
  return { pue: 1 + e + power + other, cooling: e, power, other, wue: w, peak: 1 + peak + power + other };
};
})(globalThis.DC = globalThis.DC || {});
