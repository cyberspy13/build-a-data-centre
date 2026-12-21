// "Where the numbers come from": every source, and an honest label for each number.
(function (DC) {
const { h, app, screens } = DC;
screens.sources = function (main) {
  const flag = t => h('span.flag' + (t === 'real' ? '.good' : ''), { title: DC.sourceTypes[t][1] }, DC.sourceTypes[t][0]), where = c => c.src === 'estimate' ? ['guess', 'our estimate'] : [/inflation|cities/.test(c.src) ? 'round' : 'real', c.src.replace('T&T', 'Turner & Townsend')];
  main.append(h('div.page.srcs',
    h('button.back', { onclick: () => app.S ? app.resume() : app.go('start') }, DC.icon('back'), app.S ? 'Back to the game' : 'Start screen'),
    h('header', h('h1', 'Where the numbers come from'), h('p', 'This game is a toy with real numbers inside. Country data and stories come from published sources. The differences between regions and the effect of each design choice are mostly our estimates. So please enjoy it, but do not plan a real data centre with it.')),
    h('div.key', { style: { 'font-size': '16px', gap: '8px 22px' } }, Object.entries(DC.sourceTypes).map(([id, t]) => h('span', flag(id), t[1]))),
    DC.sources.map(g => h('section', h('h2', g.title), g.items.map(([what, type, text, ...links]) => h('div.src', h('div', h('h3', what), flag(type)), h('div', h('p', text), links.length > 0 && h('p.links', links.map(([name, url]) => h('a', { href: url, target: '_blank', rel: 'noopener' }, name)))))))),
    h('section', h('h2', `The ${DC.countries.length} countries`), h('div.scrolls', h('table', h('thead', h('tr', h('th', 'Country'), h('th.n', 'Cost per MW'), h('th.n', 'CO₂ per kWh'), h('th', 'Source of the cost'))),
      h('tbody', DC.countries.map(c => { const [t, text] = where(c); return h('tr', h('td', c.name), h('td.n', `$${c.wpw.toFixed(2)}M`), h('td.n', c.co2 + ' g'), h('td', flag(t), t !== 'guess' && h('span.roomy', ' ' + text))); })))))));
};
})(globalThis.DC = globalThis.DC || {});
