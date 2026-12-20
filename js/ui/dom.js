// Small helpers for all screens: make elements, icons, numbers and the two characters.
(function (DC) {
// h('button.btn', { onclick }, 'text', [more]) makes an element. Text is always text, never markup.
const add = (el, kids) => { for (const k of kids.flat(9)) if (k != null && k !== false && k !== true) el.append(k.nodeType ? k : String(k)); return el; };
const h = DC.h = function (tag, props, ...kids) {
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div'); if (cls.length) el.className = cls.join(' ');
  if (props != null && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') for (const s in v) el.style.setProperty(s, v[s]); else el.setAttribute(k, v === true ? '' : v);
  }
  return add(el, kids);
};
// Share and Comment buttons of claude.ai. They only appear when the game is opened there
DC.hosted = () => ['claude-people', 'claude-comment', 'claude-share'].map(t => h(t));
// replaces everything inside an element
DC.fill = (el, ...kids) => { el.replaceChildren(); return add(el, kids); };
// our own fixed drawings only, never text from outside
DC.draw = function (markup) { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstChild; };

const ICON = {
  menu: 'M4 7h16M4 12h16M4 17h16', back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', check: 'M5 12.5l4.5 4.5L19 7', cross: 'M6 6l12 12M18 6L6 18', warn: 'M12 4.5 2.8 20h18.4zM12 10.5v4M12 17.2v.3', bang: 'M12 5v9M12 18.6v.2',
  play: 'M8 5l11 7-11 7z', pause: 'M8.5 5v14M15.5 5v14', fast: 'M4 6l8 6-8 6zM12 6l8 6-8 6z', faster: 'M2.5 7l6 5-6 5zM9 7l6 5-6 5zM15.5 7l6 5-6 5z', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', turn: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5V8h-4.6',
  design: 'M4 20l1.2-5L16 4.2 19.8 8 9 18.8zM13.5 6.7l3.8 3.8', ground: 'M3 20h18M7 16l6.5-6.5M12 5.5l6.5 6.5M15.2 8.7 18 5.9a2 2 0 0 0-2.8-2.8L12.4 6M7 16l-3 .6 2.4 2.4z', permit: 'M6 3h8l4.5 4.5V21H6zM14 3v5h4.5M9 13h6.5M9 17h4', road: 'M8 3 4.5 21M16 3l3.5 18M12 4v3M12 11v3M12 18v3', power: 'M13.5 2.5 5 14h6l-1.2 7.5L19 10h-6.4z', water: 'M12 3c4.2 5 6.2 7.8 6.2 11.2a6.2 6.2 0 0 1-12.4 0C5.8 10.800 7.800 8 12 3z', fibre: 'M3 12h4c5 0 4-6 9-6h2M7 12h11M7 12c5 0 4 6 9 6h2M19.500 6h.1M19.500 12h.1M19.500 18h.1', orders: 'M4 8l8-4 8 4v8.500l-8 4-8-4zM4 8l8 4 8-4M12 12v8.500',
  coin: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM14.600 9c-.6-1-1.500-1.300-2.600-1.300-1.500 0-2.500.8-2.500 2 0 2.800 5.200 1.500 5.200 4.300 0 1.300-1.200 2.200-2.700 2.200-1.200 0-2.200-.5-2.800-1.500M12 6.300v11.400', clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 8v4.300l3 2', leaf: 'M5 19C5 9 11 5 20 4.500 20 14 15.500 19 8 18M5 19c2-5 5-7.500 9-9.500', temp: 'M10 13.500V5a2 2 0 0 1 4 0v8.500a4 4 0 1 1-4 0zM12 9v8', risk: 'M12 4.500 2.800 20h18.400zM12 10.500v4M12 17.200v.3', net: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM4 12h16M12 4c3 2.500 3 13.500 0 16M12 4c-3 2.500-3 13.500 0 16',
  park: 'M4 20V8l7-3v15M11 10h9v10M3 20h18M7 10v.1M7 13.500v.1M14 13.500h3M14 16.800h3', ready: 'M13.500 2.500 5 14h6l-1.200 7.500L19 10h-6.400z', farm: 'M12 21V9M12 13c-4 0-5-2.500-5-5 3.500 0 5 1.800 5 5zM12 11c0-4 2-6 5-6.500 0 4-1.500 6.500-5 6.500zM4 21h16', brown: 'M4 20V11l5 3v-3l5 3V5h4v15zM3 20h18', mine: 'M2.500 20 9 7l4 6 2.500-3.500L21.500 20zM9.500 20v-4h4v4', sea: 'M3 8c3-2.500 4.500 2.500 7.500 0s4.500 2.500 7.500 0c1.300-1 2-1 3-.6M3 13c3-2.500 4.500 2.500 7.500 0s4.500 2.500 7.500 0c1.300-1 2-1 3-.6M3 18c3-2.500 4.500 2.500 7.500 0s4.500 2.500 7.500 0c1.300-1 2-1 3-.6',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', cup: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1a3 3 0 0 0 3.2 3M16 6h3v1a3 3 0 0 1-3.2 3M12 13v4M8.5 20.5h7v-3h-7z', book: 'M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10', home: 'M4 11l8-7 8 7M6.500 9.500V20h11V9.500', people: 'M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11zM3 20c0-4 2.500-6 6-6s6 2 6 6M16 11a2.700 2.700 0 1 0-1-5.200M17 14c2.600.4 4 2.400 4 6', sound: 'M4 10v4h3.500L12 18V6L7.500 10zM15.500 9c1.500 1.700 1.500 4.300 0 6M18 6.500c3 3.200 3 7.800 0 11', mute: 'M4 10v4h3.500L12 18V6L7.500 10zM16 9.500l5 5M21 9.500l-5 5', layers: 'M12 4l9 5-9 5-9-5zM4 13.500l8 4.500 8-4.500', hall: 'M3 20V9l9-5 9 5v11zM8 20v-7h8v7', cool: 'M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9M9.500 4.500 12 7l2.500-2.500M9.500 19.500 12 17l2.500 2.500', safe: 'M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', energy: 'M5 19C5 9 11 5 20 4.500 20 14 15.500 19 8 18M5 19c2-5 5-7.500 9-9.500', work: 'M3 17h18M5 17v-3a7 7 0 0 1 14 0v3M10 7.500V14M14 7.500V14',
};
DC.icon = (name, cls) => DC.draw(`<svg class="ic${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[name] || ICON.warn}"/></svg>`);

// numbers as text
const minus = v => v < 0 ? '−' : '';
DC.low = s => /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;      // for names in the middle of a sentence, but N+1 stays N+1
DC.money = v => { const a = Math.abs(v); return minus(v) + '$' + (a >= 99.95 ? a.toFixed(0) : a >= .995 ? a.toFixed(1) : a.toFixed(2)) + 'M'; };
DC.weeks = n => `${n} ${n === 1 ? 'week' : 'weeks'}`;
DC.big = n => Math.round(n).toLocaleString('en-US');
DC.the = c => (['us', 'gb', 'ae'].includes(c.id) ? 'the ' : '') + c.name;
DC.km = v => v < 1 ? Math.round(v * 1000 / 50) * 50 + ' m' : v.toFixed(1) + ' km';
DC.mark = (st, p) => h('span.mark' + (st === 'ok' || st === 'done' ? '.ok' : st === 'bad' ? '.bad' : st === 'run' ? '.run' : ''), { style: { '--p': p || 0 }, 'aria-hidden': 'true' }, st === 'ok' || st === 'done' ? DC.icon('check') : st === 'bad' ? DC.icon('bang') : null);
DC.checkRow = (ok, text, now) => h('div.check', DC.mark(ok ? 'ok' : 'bad'), h('div', h('span.vh', ok ? 'Yes: ' : 'No: '), text), now != null && h('div.now', now));

// Rivet runs the site. The inspector asks the questions.
DC.face = function (who, mood) {
  const I = '#17191b', m = { ok: 'M32 45q8 6 16 0', happy: 'M30 43q10 11 20 0z', worried: 'M32 48q4-5 8-1t8-1', bad: 'M35 47a5 4 0 1 0 10 0a5 4 0 1 0-10 0' }[mood || 'ok'], up = mood === 'worried' || mood === 'bad';
  const brows = up ? `<path d="M26 30l8-3M54 30l-8-3"/>` : mood === 'happy' ? '<path d="M27 28q4-3 7 0M46 28q4-3 7 0"/>' : '<path d="M27 29h7M46 29h7"/>';
  const hat = who === 'inspector' ? ['#fff', '#dfe2e3'] : ['#ffd23b', '#f4b700'];
  return DC.draw(`<svg class="face" viewBox="0 0 80 80" aria-hidden="true" fill="none" stroke="${I}" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round">
    <path d="M12 80V70q0-10 10-10h36q10 0 10 10v10" fill="#dfe2e3"/><path d="M27 60v20M53 60v20" stroke="${hat[1]}" stroke-width="7" stroke-linecap="butt"/><path d="M23.500 60v20M30.500 60v20M49.500 60v20M56.500 60v20" stroke-width="1.600"/>
    <path d="M20 26h40v19q0 13-13 13H33q-13 0-13-13z" fill="#fff"/><path d="M15 34h5v9h-5zM60 34h5v9h-5z" fill="#b1b6b8"/>
    <path d="${m}" ${mood === 'happy' || mood === 'bad' ? `fill="${I}"` : ''}/><g stroke-width="2.200">${brows}</g>
    <circle cx="31" cy="36" r="2.700" fill="${I}" stroke="none"/><circle cx="49" cy="36" r="2.700" fill="${I}" stroke="none"/>${who === 'inspector' ? '<circle cx="31" cy="36" r="7"/><circle cx="49" cy="36" r="7"/><path d="M38 36h4"/>' : ''}
    <path d="M16 25Q16 5 40 5t24 20z" fill="${hat[0]}"/><path d="M34 6v12M46 6v12" /><path d="M11 25h58" stroke-width="5"/></svg>`);
};
DC.say = (text, mood, who) => h('div.say', DC.face(who || 'rivet', mood), h('div.bub', text));

// the five clients as small drawings
const P = { stream: '<path d="M16 30h32l-4 28H20z" fill="#fff"/><path d="M24 30l2 28M40 30l-2 28M32 30v28" /><path d="M14 30c-3-6 3-10 7-7 0-7 9-8 11-3 3-6 12-3 11 3 5-2 9 3 7 7z" fill="#ffd23b"/>',
  cloud: '<path d="M18 50a10 10 0 0 1 0-20 14 14 0 0 1 27-3 12 12 0 0 1 3 23z" fill="#fff"/><path d="M24 40h.1M32 40h.1M40 40h.1" stroke-width="5" stroke="#f4b700"/><path d="M8 20a5 5 0 0 1 4-8 7 7 0 0 1 13 0" fill="none"/>',
  green: '<path d="M14 52C12 28 28 14 54 12c1 26-12 42-34 38" fill="#fff"/><path d="M12 56c6-18 16-26 28-32M24 40l-1-11M32 33l10 3"/><circle cx="46" cy="50" r="6" fill="#ffd23b"/><path d="M46 40v-3M46 63v-3M36 50h-3M59 50h-3"/>',
  bank: '<path d="M20 30c0 18 6 26 12 28 6-2 12-10 12-28z" fill="#ffd23b"/><path d="M14 30c0-10 8-14 18-14s18 4 18 14z" fill="#fff"/><path d="M32 16c0-4 2-6 5-7M22 24h.1M30 22h.1M38 22h.1M44 26h.1"/>',
  ai: '<path d="M14 22h36v30H14z" fill="#fff"/><path d="M32 22v-8M32 11h.1" /><circle cx="25" cy="35" r="4" fill="#ffd23b"/><circle cx="40" cy="35" r="4" fill="#ffd23b"/><path d="M24 45h16M8 32v10M56 32v10"/>' };
DC.clientPic = id => DC.draw(`<svg viewBox="0 0 64 66" aria-hidden="true" stroke="#17191b" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" fill="none">${P[id]}</svg>`);
})(globalThis.DC = globalThis.DC || {});
