// Where the numbers and the stories come from. Shown on the screen "Where the numbers come from".
//   type  'real'  a published number, used as it is
//         'round' based on a published number, but rounded or shortened for the game
//         'guess' our own estimate: plausible, but nobody published it
//   [what, type, text, [link name, url], ...]
(function (DC) {
const tt26 = ['Turner & Townsend index 2026', 'https://reports.turnerandtownsend.com/data-centre-construction-cost-index-2026/cost-trends'], tt25 = ['Turner & Townsend index 2025', 'https://reports.turnerandtownsend.com/data-centre-construction-cost-index-2025/data-centre-cost-trends'];
DC.sources = [
{ title: 'The cost of building', items: [
  ['Price per megawatt', 'real', 'The cost index of Turner & Townsend gives US$ per watt for many cities: 18.28 in Tokyo, 13.95 in Oslo, 12.08 on average in the USA, 11.66 in São Paulo, 10.03 in Nairobi. The table below shows which countries use it directly.', tt26, tt25],
  ['Where the money goes', 'round', 'Power systems take about half of the money, cooling 22% and the building itself 14%. With liquid cooling, the cooling part grows to a third. The game uses a split close to this one.', tt25, ['Cushman & Wakefield cost guide', 'https://www.cushmanwakefield.com/en/united-states/insights/data-center-development-cost-guide']],
  ['Waiting for transformers', 'round', 'In 2026, a large transformer in the USA took about 128 weeks. The game uses 66 weeks for a normal order, so that you can finish a project in one evening.', ['POWER magazine', 'https://powermag.com/transformers-in-2026-shortage-scramble-or-self-inflicted-crisis/']],
  ['What each design choice costs', 'guess', 'Two systems instead of one, cold water tanks, flood walls: the direction and the size of these effects follow common engineering practice, but the exact percentages are ours.'],
] },
{ title: 'Land, roads and lines', items: [
  ['Price of land', 'round', 'From market reports where we found them: Virginia, London, Frankfurt, Dublin, Singapore and Cluj. Prices for other regions are our estimates.', ['Data Center Knowledge', 'https://datacenterknowledge.com/data-center-construction/ai-data-center-land-buying-hits-6b-as-power-premiums-rise'], ['Altus Group', 'https://www.altusgroup.com/insights/where-value-is-created-in-data-center-land/'], ['Börsen-Zeitung', 'https://www.boersen-zeitung.de/banken-finanzen/rechenzentren-heben-grundstueckspreise-weit-ueber-logistik-und-industrieniveau'], ['Irish Times', 'https://www.irishtimes.com/property/commercial-property/2026/09/23/large-scale-dublin-15-site-zoned-for-high-technology-development-guiding-at-165m/'], ['JTC Singapore', 'https://www.jtc.gov.sg/-/media/project/jtc-cx/corpweb/assets/find-land/land-rates/cx-land-rents-2h2026-with-impt-notes_.pdf'], ['Romania Insider', 'https://www.romania-insider.com/business/price-industrial-land-cluj-dunwell']],
  ['Pylons or buried cable', 'real', 'Burying a power line costs about 4.5 times as much as pylons.', ['IET report', 'https://www.theiet.org/impact-society/sustainability-and-climate-change/iet-electricity-transmission-technologies-report']],
  ['Fibre in the ground', 'round', 'About $18 per foot in the USA, or $59,000 per kilometre. Two separate routes cost double and save hours.', ['Fiber Broadband Association', 'https://fiberbroadband.org/resources/fiber-deployment-cost-annual-report-2025/']],
  ['Queue for the grid', 'round', 'In some parts of Europe the real queue takes about six years. The game uses 25 to 110 weeks.', ['Data Center Knowledge', 'https://www.datacenterknowledge.com/energy-power-supply/europe-s-six-year-grid-wait-pushes-data-centers-toward-on-site-power']],
  ['Planning time', 'guess', 'Real projects take from a few months to many years. We chose one typical value for each country.'],
] },
{ title: 'Electricity and climate', items: [
  ['CO₂ of each grid', 'real', 'Grams of CO₂ for each kWh in 2025, for all 16 countries. Where one part of a country is much cleaner or dirtier, the region has its own estimated value.', ['Our World in Data and Ember', 'https://ourworldindata.org/grapher/carbon-intensity-electricity?tab=table']],
  ['Price of electricity', 'round', 'Large users pay less than normal companies, so the game takes 60 to 75% of the published business price. The differences between regions are estimates.', ['GlobalPetrolPrices', 'https://www.globalpetrolprices.com/electricity_prices/'], ['Brussels Times', 'https://www.brusselstimes.com/2391539/eu-electricity-prices-for-businesses-drop-but-nordic-nations-see-sharp-rises']],
  ['Power cuts', 'round', 'Based on national statistics, where they exist. South Africa passed a full year without planned power cuts in 2026, so the game does not pretend that they happen every day.', ['US energy agency', 'https://www.eia.gov/electricity/annual/html/epa_11_01.html'], ['European regulators', 'https://aegis.acer.europa.eu/chest/dataitems/1051/view'], ['SA News', 'https://www.sanews.gov.za/south-africa/eskom-reaches-one-year-no-load-shedding']],
  ['Weather', 'round', 'Each region has an average temperature, a season, a day and night difference and a humidity. From these, the game calculates every hour of a typical year, and from that the PUE of your cooling system.'],
  ['PUE', 'real', 'The world average in 2026 is 1.52. The game calculates your own value from the weather and from your design.', ['Uptime Institute survey 2026', 'https://intelligence.uptimeinstitute.com/resource/uptime-institute-global-data-center-survey-2026']],
] },
{ title: 'What stops a data centre', items: [
  ['Causes of outages', 'round', 'Power problems cause the most big outages, and the most common human mistake is that nobody followed the written steps. The minutes per year in the game are estimates built around this.', ['Uptime Institute outage report 2026', 'https://www.businesswire.com/news/home/20260513289344/en/Uptime-Announces-Annual-Outage-Analysis-Report-2026']],
  ['Fire', 'real', 'Strasbourg 2021: one data centre burned down, 3.6 million websites went offline. Daejeon 2025: batteries and servers in one room, 647 government systems gone.', ['Netcraft', 'https://www.netcraft.com/blog/ovh-fire'], ['Korea JoongAng Daily', 'https://www.koreajoongangdaily.com/news/2025-09-27/national/socialAffairs/All-386-battery-packs-at-govt-data-center-destroyed-replacing-them-could-take-time/2409680']],
  ['Flood', 'real', 'New York 2012: the pumps were in the flooded basement, so people carried diesel up the stairs in buckets.', ['Data Center Knowledge', 'https://www.datacenterknowledge.com/archives/2012/10/31/peer-1-mobilizes-diesel-bucket-brigade-at-75-broad']],
  ['The blackout test', 'round', 'A simple model of a server hall: how fast it warms up depends on the power of each rack and on your cold water store. Real engineers run the same kind of test before the servers move in.'],
] },
{ title: 'Sea, mines and space', items: [
  ['Data centres under the sea', 'real', 'Microsoft left 864 servers on the Scottish seabed for two years. They broke down eight times less often than servers on land. A commercial one has been running near Shanghai since 2026.', ['Microsoft', 'https://news.microsoft.com/source/features/sustainability/project-natick-underwater-datacenter/'], ['Shanghai government', 'https://english.shanghai.gov.cn/en-Latest-WhatsNew/20260601/89a94ac072f842eeacf82fcf0cce8261.html']],
  ['A data centre on a barge', 'real', 'Stockton, California: 7 MW, cooled with river water. Later it was put up for sale.', ['Data Center Dynamics', 'https://datacenterdynamics.com/en/news/nautilus-puts-stockton-floating-barge-data-center-up-for-sale-at-45m']],
  ['Data centres in mines', 'real', 'Lefdal in Norway cools with cold fjord water. The limestone mine at Boyers in Pennsylvania stays near 11 °C.', ['Rittal', 'https://www.rittal.com/com-en/Solutions/Referenzen/Lefdal-MIne'], ['Data Center Knowledge', 'https://www.datacenterknowledge.com/build-design/underground-data-centers-are-having-a-moment']],
  ['Rock can also be hot', 'real', 'In the Vaðlaheiði road tunnel in Iceland, workers met water of 46 °C and more. Every mine in the game is a real place, but not every one would be a good idea.', ['TunnelTalk', 'https://tunneltalk.com/Iceland-11Nov14-Geothermal-and-geological-challenges-of-Nordfjordur-and-Vadlaheidi-road-tunnel-projects.php']],
  ['Caverns and an old gold mine', 'real', 'Oil caverns in the mountains of Fujairah, and the Rosterman gold mine near Kakamega. We only borrowed the places.', ['S&P Global', 'https://www.spglobal.com/energy/en/news-research/latest-news/crude-oil/052522-adnocs-fujairah-crude-oil-storage-caverns-set-to-open-in-2023-sources'], ['Nation', 'https://nation.africa/kenya/counties/kakamega/rosterman-our-boulevard-of-broken-dreams-for-gold--2458246']],
  ['A data centre in orbit', 'round', 'A rocket ticket costs about $2,700 for each kilogram. We calculated the size of the solar panels and radiators ourselves.', ['Bain', 'https://www.bain.com/insights/orbital-data-centers-beyond-the-grid'], ['TechTarget', 'https://www.techtarget.com/searchenterpriseai/feature/When-orbital-AI-data-centers-become-business-reality']],
] },
{ title: 'Local laws', items: [
  ['Ireland', 'round', 'Since December 2025, a new data centre must bring its own power plant or batteries that match its demand.', ['Irish energy regulator', 'https://www.cru.ie/about-us/news/the-cru-publishes-its-decision-on-new-electricity-connection-policy-for-data-centres/']],
  ['Germany', 'round', 'New data centres need a PUE of 1.2 or better, and must give away a part of their heat.', ['Gleiss Lutz', 'https://www.gleisslutz.com/en/know-how/data-centre-update-draft-bill-amend-energy-efficiency-act']],
  ['Singapore', 'round', 'The call for new projects in December 2025 asks for a PUE of 1.25 or better and at least 50% green energy.', ['Economic Development Board', 'https://www.edb.gov.sg/en/about-edb/media-releases-publications/launch-of-second-data-centre-call-for-application.html']],
] },
{ title: 'Stories behind the events', items: [
  ['Angry neighbours', 'real', 'Local protest blocked or delayed $68 billion of projects in the USA between April and June 2026.', ['Tom’s Hardware', 'https://www.tomshardware.com/tech-industry/data-centers/local-opposition-blocked-usd68-billion-worth-of-data-center-projects-in-the-second-quarter-of-2026-data-center-investments-reportedly-still-on-track-to-hit-usd32-trillion-by-2050']],
  ['Newts in the pond', 'real', 'Great crested newts are protected in Britain, and builders need a licence.', ['UK government', 'https://www.gov.uk/government/publications/great-crested-newts-apply-for-a-mitigation-licence']],
  ['The wall against lava', 'real', 'Iceland built more than 13 km of walls around Grindavík and Svartsengi. They worked, but not every time.', ['Scientific American', 'https://www.scientificamerican.com/article/at-volcanic-eruptions-in-iceland-and-beyond-efforts-to-control-lava-remain-challenging/']],
  ['The strange email', 'real', 'False invoices and stolen email accounts cost victims in the USA $2.9 billion in 2023.', ['SecurityWeek', 'https://www.securityweek.com/fbi-cybercrime-losses-exceeded-12-5-billion-in-2023/']],
  ['Rain inside the building', 'real', 'In 2011, warm and wet air made a small cloud inside a new Facebook data centre. Water dripped on the servers.', ['Gizmodo', 'https://gizmodo.com/facebooks-data-center-humidity-challenge-was-indoor-512173504']],
  ['Cooling with snow', 'real', 'A data centre in Bibai, Japan, stored winter snow for the summer, and used the warm water for an eel farm.', ['Government of Japan', 'https://gov-online.go.jp/eng/publicity/book/hlj/html/202201/202201_07_en.html']],
] },
{ title: 'Maps and letters', items: [
  ['Maps', 'real', 'Natural Earth, free for everybody to use. The borders of some regions are simplified.', ['Natural Earth', 'https://www.naturalearthdata.com/']],
  ['Typeface', 'real', 'Barlow by Jeremy Tribby, under the SIL Open Font License.', ['Barlow', 'https://github.com/jpt/barlow']],
] },
];
DC.sourceTypes = { real: ['Published', 'A published number or story'], round: ['Simplified', 'Based on a published number, but rounded or shortened'], guess: ['Estimate', 'Our own estimate'] };
})(globalThis.DC = globalThis.DC || {});
