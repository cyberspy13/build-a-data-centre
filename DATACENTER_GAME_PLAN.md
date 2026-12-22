# DATA CENTRE ARCHITECT — Game Design & Build Plan

> A command-line engineering game. The player designs and builds a data centre from site selection to day-2 operations, picking real-world options in every discipline. At the end, a simulation engine scores the build.

This document is the **single source of truth** for building the game. It is written so it can be fed step-by-step to a coding agent (e.g. Claude Code) from the command line.

---

## 0. How to use this plan with Claude Code

1. Create an empty folder, put this file in it as `PLAN.md`.
2. Run `claude` in that folder and give it prompts one phase at a time, e.g.:
   - `Read PLAN.md. Implement Phase 1 (project skeleton + data schema). Run the tests.`
   - `Implement Phase 2 (catalogue data for Site & Building). Validate with the schema validator.`
3. After each phase: run tests, commit, then move to the next.
4. Keep **all game content in data files** (YAML/JSON), never hard-coded. Adding a new cooling option must be a data edit, not a code change.

---

## 1. Vision & Goals

| Item | Decision |
|---|---|
| Genre | Engineering / management sim, turn-based, text UI |
| Platform | Terminal (Windows / macOS / Linux) |
| Player | Single player |
| Session length | 45–90 min for a full build; quick mode 15 min |
| Core loop | Choose → Validate → Simulate → Score → Learn |
| Educational goal | Player learns real trade-offs (cost vs. resilience vs. efficiency vs. speed) |
| Win condition | Build a data centre that meets the client brief and achieves a target score |

### Design pillars
1. **Real trade-offs, no "best" option.** Every option has costs and drawbacks.
2. **Systems interact.** Choosing liquid cooling changes power density, floor loading, water use, and network layout.
3. **Explainable scoring.** The final report tells the player *why* they got their score and what to change.
4. **Data-driven.** All options live in catalogue files; the engine only evaluates.
5. **Replayable.** Different client briefs, sites, random events, and difficulty modes.

---

## 2. Recommended Tech Stack

Pick one (recommendation first):

| Option | Language | TUI library | Data | Tests |
|---|---|---|---|---|
| **A (recommended)** | Python 3.11+ | `rich` + `textual` (or `questionary` for prompts) | YAML (`pyyaml`) + `pydantic` schemas | `pytest` |
| B | TypeScript (Node 20+) | `ink` / `inquirer` | JSON + `zod` | `vitest` |

Plan below assumes **Python**. Package manager: `uv` or `pip` + `venv`.

### Suggested repo layout
```
dc-architect/
├── PLAN.md
├── pyproject.toml
├── README.md
├── data/
│   ├── briefs/                 # client scenarios
│   ├── sites/                  # locations & climate
│   ├── catalog/
│   │   ├── 01_building/        # structure, envelope, materials
│   │   ├── 02_power/
│   │   ├── 03_cooling/
│   │   ├── 04_network/
│   │   ├── 05_it_hardware/
│   │   ├── 06_software/
│   │   ├── 07_fire_safety/
│   │   ├── 08_security/
│   │   ├── 09_sustainability/
│   │   └── 10_operations/
│   ├── events/                 # failures, disasters, audits
│   └── scoring/                # weights, thresholds, grades
├── dcgame/
│   ├── cli.py                  # entry point
│   ├── models/                 # pydantic schemas
│   ├── engine/
│   │   ├── loader.py           # load + validate catalogue
│   │   ├── rules.py            # requires / conflicts / compatibility
│   │   ├── budget.py
│   │   ├── power_model.py
│   │   ├── cooling_model.py
│   │   ├── network_model.py
│   │   ├── reliability.py      # availability / MTBF / failure sim
│   │   ├── schedule.py         # construction timeline
│   │   ├── compliance.py
│   │   └── scoring.py
│   ├── ui/                     # screens, menus, tables, reports
│   ├── save/                   # save/load JSON
│   └── events.py
└── tests/
```

---

## 3. Game Flow (Stages)

```
 0. Main menu / difficulty / brief selection
 1. Client brief & constraints
 2. Site selection
 3. Design stage 1  – Building & construction materials
 4. Design stage 2  – Power
 5. Design stage 3  – Cooling
 6. Design stage 4  – Network
 7. Design stage 5  – IT hardware & rack design
 8. Design stage 6  – Software & management
 9. Design stage 7  – Fire protection & safety
10. Design stage 8  – Physical & cyber security
11. Design stage 9  – Sustainability & energy
12. Design stage 10 – Operations & staffing
13. Design review (validation: errors / warnings)
14. Construction simulation (timeline, cost overruns, events)
15. Commissioning tests (Integrated Systems Testing)
16. Year-1 operations simulation (failures, load growth, audits)
17. Final scoring report + grade + recommendations
```

Each design stage: show current budget, show requirements from the brief, list options (with stats), player selects, engine runs **instant validation** (hard blocks + soft warnings).

---

## 4. Core Data Model

### 4.1 Option (catalogue item) schema
```yaml
id: cooling.chiller.air_cooled_screw
category: cooling
subcategory: heat_rejection
name: "Air-cooled screw chiller"
description: "Packaged chiller with air-cooled condenser; no water needed."
capex_per_unit: 180000            # currency units
capex_scaling: per_MW_cooling     # per_unit | per_MW_it | per_m2 | per_rack | flat
opex_per_year_pct_of_capex: 4     # maintenance %
build_weeks: 10
stats:                            # contributes to global metrics
  cop: 3.2
  water_use_l_per_kwh: 0
  noise_db: 3
  reliability_mtbf_h: 80000
  footprint_m2_per_MW: 18
  carbon_embodied_kgco2e_per_unit: 45000
requires: [power.supply.min_mw_available]  # tag requirements
conflicts: []
compatible_with_tags: [chilled_water]
provides_tags: [chilled_water_source]
site_modifiers:                   # how site affects option
  hot_climate: { cop: -0.6 }
  cold_climate: { cop: +0.4 }
compliance_tags: [f_gas_regulation]
pros: [...]
cons: [...]
real_world_note: "Common for sites with limited water."
```

### 4.2 Player build state
```yaml
build:
  brief_id: ...
  site_id: ...
  selections:
    building.structure: building.structure.steel_frame_precast
    power.utility_feed: power.feed.dual_hv_diverse
    ...
  quantities: { racks: 400, it_load_kw: 4000, ... }
  budget: { total, spent, remaining }
  timeline: { weeks_planned, weeks_actual }
```

### 4.3 Global computed metrics (outputs of engine)
`capex_total`, `opex_year`, `tco_10y`, `pue`, `wue`, `cue`, `availability_pct`, `tier_equivalent`, `max_it_kw`, `density_kw_per_rack`, `build_weeks`, `security_score`, `compliance_score`, `sustainability_score`, `scalability_score`, `performance_score`, `operability_score`, `embodied_carbon_t`, `risk_score`.

---

## 5. Client Briefs (Scenarios)

Each brief defines hard requirements and scoring weight overrides.

| Brief | IT load | Budget | Target availability | Special constraints |
|---|---|---|---|---|
| Small Enterprise Server Room | 200 kW | 4 M | 99.9 % | Inside existing building |
| Colocation Provider | 5 MW | 60 M | 99.99 % | Multi-tenant, scalable to 10 MW |
| Hyperscale Cloud Hall | 30 MW | 250 M | 99.99 % | Lowest cost per kW, fast build |
| Edge / Telco Micro DC | 100 kW | 1.5 M | 99.9 % | Remote, harsh climate, unmanned |
| AI / HPC GPU Campus | 20 MW | 300 M | 99.99 % | 50–120 kW racks, liquid cooling needed |
| Financial Trading DC | 3 MW | 80 M | 99.999 % | Ultra-low latency, high security |
| Government / Sovereign | 4 MW | 70 M | 99.995 % | Data sovereignty, hardened, air-gapped zone |
| Green Showcase DC | 2 MW | 40 M | 99.99 % | PUE < 1.15, 100 % renewable |

---

## 6. Site Selection (Stage 2)

Each site has: country/region, land cost, climate profile (avg temp, humidity, extremes), grid quality (reliability, carbon intensity, price/kWh), water availability, seismic/flood/wind/lightning risk, fibre availability, tax incentives, labour availability, permitting time, noise/zoning limits.

### Example sites
| Site | Climate | Grid | Special |
|---|---|---|---|
| Nordic coastal (e.g. Sweden/Norway) | Cold | Very green, cheap | Free cooling most of year, fewer fibre routes |
| Dublin / Amsterdam / Frankfurt | Temperate | Congested, expensive | Network hub, strict permits |
| Northern Virginia style hub | Hot-humid summers | Reliable, mixed | Huge ecosystem, land pricey |
| Desert (Arizona / Gulf) | Hot dry | Cheap solar | Water scarce, high cooling load |
| Singapore style | Tropical | Limited land | Very high humidity, strict PUE rules |
| Alpine / Eastern Europe | Cold-continental | Moderate | Cheap land, weaker fibre |
| Seismic coast (Japan / California) | Varied | Reliable | Needs seismic design |
| Flood plain river city | Temperate | Reliable | Needs flood design |

Site decisions affect: cooling COP, free-cooling hours, water options, structural requirements, insurance, latency to users, carbon intensity, permitting weeks.

---

## 7. Catalogue — Detailed Options by Discipline

> Numbers are **starting game values** (approximate, tweakable in data files). They don't need to be perfect real-world values; they need to be internally consistent and produce believable trade-offs.

### 7.1 BUILDING & CONSTRUCTION (Stage 3)

#### 7.1.1 Building type / strategy
| Option | Cost index | Speed | Scalability | Notes |
|---|---|---|---|---|
| Greenfield custom build | 1.00 | Slow (60–90 wk) | High | Full control |
| Brownfield conversion (warehouse) | 0.75 | Medium (40–60 wk) | Medium | Floor load/height constraints |
| Existing DC retrofit | 0.60 | Fast | Low | Legacy limits |
| Prefabricated modular (containerised) | 0.95 | Very fast (20–35 wk) | Very high | Limited customisation |
| Multi-storey DC | 1.25 | Slow | High (small land) | Heavy structure, vertical risers |
| Underground / bunker | 1.80 | Very slow | Low | Top security, natural cooling stability |

#### 7.1.2 Structural system
| Option | Cost | Build time | Strength / Seismic | Fire rating | Embodied carbon |
|---|---|---|---|---|---|
| Reinforced concrete cast-in-place | Med | Slow | Excellent | 4 h | High |
| Precast concrete panels | Med | Fast | Very good | 4 h | Med-High |
| Structural steel frame + insulated panel | Low | Fast | Good (ductile for seismic) | 1–2 h (needs protection) | Medium |
| Tilt-up concrete | Low-Med | Fast | Good | 3 h | Medium |
| Cross-laminated timber hybrid | High | Medium | Moderate | 1–2 h (charring) | **Low** |
| Modular steel container | Low | Very fast | Limited | 1 h | Low |

#### 7.1.3 Foundations & floor loading
- Strip/pad footings, raft slab, piled foundations (soft soil / seismic).
- Slab-on-grade **vs** raised floor: raised floor 600 / 900 / 1200 mm (cooling plenum, cable routing); slab-on-grade (overhead everything).
- Floor load rating: 7.5 kN/m² (standard racks) / 12 kN/m² (heavy) / 20 kN/m² (liquid-cooled + batteries). Required ≥ rack weight density — validation rule.
- Seismic isolation base (high cost, big resilience bonus on seismic sites).

#### 7.1.4 Envelope — walls
| Material | U-value | Cost | Security | Notes |
|---|---|---|---|---|
| Insulated metal sandwich panel | Good | Low | Low-Med | Fast install |
| Precast concrete + insulation | Good | Med | High | Blast resistance possible |
| Cast concrete + external cladding | Very good | High | Very high | Long life |
| Masonry (CMU block) fill-grouted | OK | Low-Med | Med-High | Local labour |
| Rainscreen cladding (aluminium/composite) | Good | Med-High | Med | Aesthetic, permitting win |
| Reinforced bunker wall (≥ 400 mm) | Excellent | Very high | Max | Government |

#### 7.1.5 Roof
Single-ply membrane (TPO/EPDM), built-up bitumen, standing-seam metal, **green roof** (insulation, stormwater, heavy), **solar-ready roof** (structure reinforced), reinforced security roof (anti-intrusion). Each has wind-uplift rating, weight capacity for rooftop chillers/PV, leak risk, cost.

#### 7.1.6 Windows / openings
None (windowless – best security/thermal), restricted office glazing only, blast/ballistic glazing, security doors (steel, vault, mantrap), loading dock with dock-leveller, vehicle barriers.

#### 7.1.7 Layout & zoning
- White-space layout: hot/cold aisle, row-based, pod-based, hall-based.
- Ceiling height: 3.6 m / 4.5 m / 6 m / 9 m (impacts cooling, cable trays, busway, overhead containment).
- Zones: data halls, electrical rooms, battery rooms, generator yard, mechanical plant, NOC, staging/loading, office, meet-me-room, security control room.
- Compartmentation (fire cells) and separation of A/B power paths (physical segregation bonus for availability).

#### 7.1.8 Construction method & logistics
Traditional stick-build, prefab skids (power/cooling skids), off-site modules, 24/7 construction shifts (cost↑ time↓), supply-chain strategy (local vs. global procurement, long-lead items: transformers, generators, switchgear 40–80 weeks; chillers 20–40 weeks) → drives schedule events.

---

### 7.2 POWER SUPPLY (Stage 4)

#### 7.2.1 Utility connection
| Option | Capacity | Cost | Availability contribution |
|---|---|---|---|
| Single MV feed (11–33 kV) | ≤ 10 MW | Low | Baseline |
| Dual MV feeds, same substation | ≤ 20 MW | Med | +Moderate |
| Dual MV feeds, **diverse substations** | ≤ 40 MW | High | +High |
| HV (66–132 kV) + on-site substation | 30–200 MW | Very high | +High, cheaper per MW at scale |
| Behind-the-meter generation + grid backup | Varies | High | Independent |

#### 7.2.2 Redundancy topology (the biggest availability lever)
| Topology | Description | Cost mult. | Availability | Concurrent maintainability |
|---|---|---|---|---|
| N | No redundancy | 1.0 | ~99.67 % | No |
| N+1 | One spare module | 1.2–1.4 | ~99.9–99.98 % | Partial |
| 2N | Two independent systems | 1.9–2.1 | ~99.99–99.995 % | Yes |
| 2N+1 | 2N plus spare | 2.3–2.6 | ~99.999 % | Yes |
| 3N/2 (distributed redundant, "catcher") | Shared reserve across blocks | 1.5–1.7 | ~99.99 % | Yes |
| Block redundant (isolated parallel) | Block + reserve | 1.5 | ~99.99 % | Yes |

Tier mapping (Uptime-style, for scoring labels): Tier I (N), II (N+1 components), III (N+1 paths, concurrent maintainable), IV (2N fault tolerant).

#### 7.2.3 Transformers
Oil-filled (cheap, needs bund/fire), cast-resin dry-type (indoor, safer), K-rated (harmonics), amorphous-core (very low losses), liquid-filled with natural-ester (fire point high, green). Lead times 30–70 weeks. Efficiency 98.5–99.6 %.

#### 7.2.4 MV/LV switchgear & distribution
Air-insulated vs gas-insulated (SF6 vs SF6-free), form-3 / form-4 segregation, static transfer switches (STS), automatic transfer switches (ATS), maintenance bypass, **arc-flash mitigation** (arc-resistant gear, ZSI), busway vs cable, remote power panels (RPP), floor-standing PDUs, rack PDUs (basic / metered / switched / per-outlet monitored).

#### 7.2.5 UPS
| Technology | Efficiency (online dbl-conv.) | Eco-mode eff. | Footprint | Cost | Notes |
|---|---|---|---|---|---|
| Static double-conversion (transformer-free) | 96–97 % | 98–99 % | Small | Med | Standard |
| Static with transformer (isolation) | 94–95 % | 98 % | Large | Med | Robust |
| Rotary / flywheel diesel-rotary (DRUPS) | 95–97 % | — | Big | High | No batteries, long life |
| Line-interactive / offline | 98 %+ | — | Small | Low | Small rooms only |
| Modular scalable UPS | 96–97.5 % | 99 % | Small | Med | Pay-as-you-grow |
| Grid-interactive UPS (frequency services) | 97 % | 99 % | — | Med-High | Revenue via grid services |

#### 7.2.6 Energy storage (battery)
| Chemistry | Life (yr) | Footprint | Cost/kWh | Fire risk | Maintenance | Notes |
|---|---|---|---|---|---|---|
| VRLA lead-acid | 5–8 | Large | Low | Low-Med | High | Legacy standard |
| Vented / flooded lead-acid (OPzS) | 15–20 | Very large | Med | Med (hydrogen) | High | Long life, dedicated room |
| Li-ion NMC | 10–12 | Small | High | High (thermal runaway) | Low | Needs gas/fire design |
| Li-ion **LFP** | 10–15 | Small | Med-High | Med | Low | Safer; popular in DC |
| Nickel-zinc | 10–15 | Small | High | Low | Low | Niche |
| Flywheel | 20+ | Small | High | Very low | Low | Seconds of ride-through only |
| Supercapacitor hybrid | 15+ | Small | High | Low | Low | Short bursts |

Runtime options: 2 / 5 / 10 / 15 / 30 min. (More runtime = safer vs. generator start failure, but cost and weight.)

#### 7.2.7 Backup generation
| Option | Fuel | Start time | Emissions | Cost | Notes |
|---|---|---|---|---|---|
| Diesel genset (standby rated) | Diesel | 10–15 s | High NOx | Low | Standard; fuel storage 12–72 h |
| Diesel Stage-V / Tier-4 w/ SCR | Diesel | 10–15 s | Lower | Med | Permit-friendly |
| HVO (renewable diesel) compatible | HVO | 10–15 s | −90 % CO₂ | Med (fuel↑) | Drop-in |
| Natural gas genset | Gas | 15–30 s | Medium | Med | Pipeline dependency |
| Gas turbine | Gas/Diesel | 30–60 s | Medium | High | MW-scale, compact |
| Fuel cell (hydrogen/natural gas) | H₂/NG | Seconds | Low | Very high | Silent, emerging |
| Battery-only (BESS as backup, no gens) | — | Instant | Zero local | High | Limited duration |
| Recip. engine continuous (prime power / microgrid) | Gas | — | Medium | High | On-site generation |

Fuel storage: 8 h / 24 h / 48 h / 72 h / 7 days + refuelling contracts (SLA events).
Paralleling switchgear, load-bank testing capability, N / N+1 / 2N generator counts, fuel polishing systems.

#### 7.2.8 Renewable & clean energy
- On-site rooftop / ground PV, wind (limited), PPA (virtual/physical), Guarantees of Origin, 24/7 carbon-free energy matching, on-site BESS for peak shaving, SMR agreement (future/emerging – high risk/high reward), waste-heat export contract.
- Grid services (demand response) — revenue vs. availability risk.

#### 7.2.9 Power monitoring & protection
Branch circuit monitoring, EPMS (electrical power monitoring system), power quality analysers, surge protection (Type 1/2/3), lightning protection (LPS), earthing/grounding scheme, harmonic filtering, DC power (48 V / 380 V HVDC / OCP 48 V busbar) vs AC distribution (efficiency +2–3 % DC, ecosystem limits).

---

### 7.3 COOLING SYSTEM (Stage 5)

#### 7.3.1 Cooling architecture
| Architecture | Max rack density | PUE range (typical) | Water use | Cost | Notes |
|---|---|---|---|---|---|
| Perimeter CRAC (DX) + raised floor | 3–6 kW | 1.6–2.0 | Low | Low | Legacy |
| CRAH + chilled water + raised floor | 5–10 kW | 1.4–1.7 | Med | Med | Common |
| Hot/cold aisle containment + CRAH | 8–15 kW | 1.3–1.5 | Med | Med | Containment ≈ 10–25 % saving |
| In-row cooling | 10–25 kW | 1.3–1.5 | Med | Med-High | Targeted |
| Rear-door heat exchanger (RDHx) | 20–50 kW | 1.2–1.4 | Med | High | Retrofit friendly |
| Direct-to-chip liquid (cold plate) + air for rest | 40–120 kW | 1.1–1.3 | Low-Med | High | AI-ready |
| Single-phase immersion | 50–150 kW | 1.03–1.15 | Low | High | Needs different hardware |
| Two-phase immersion | 100–250 kW | 1.02–1.1 | Low | Very high | Fluid cost/regulation (PFAS) |
| Fresh-air direct free cooling | 5–15 kW | 1.05–1.25 | Low (adiabatic opt.) | Low-Med | Climate-dependent, filtration |
| Indirect evaporative (Kyoto-style wheel / IDEC) | 8–20 kW | 1.1–1.25 | **High** | Med | Great in dry climates |

#### 7.3.2 Heat rejection / chilled-water plant
| Option | COP / efficiency | Water | Cost | Best site |
|---|---|---|---|---|
| Air-cooled chiller | 2.8–3.5 | none | Med | Water-scarce |
| Air-cooled chiller + free-cooling coil | 3.5–5 (seasonal) | none | Med-High | Cold/temperate |
| Water-cooled chiller + cooling towers | 5.5–7 | High (evaporation) | Med-High | Large, water-rich |
| Magnetic-bearing centrifugal chiller | 6–9 | High | High | Large, efficiency-focused |
| Adiabatic dry coolers (hybrid) | n/a (free cooling) | Low-Med | Med | Dry climates |
| Dry coolers only (warm-water liquid cooling) | n/a | none | Low-Med | Works with 35–45 °C return water |
| Closed-loop geothermal / ground source | very high | none | Very high | Specific geology |
| Seawater / lake / river cooling | very high | uses water body (permits) | High | Coastal |
| Absorption chiller driven by waste heat | 0.7 | Med | High | CHP sites |

#### 7.3.3 Supply temperature / ASHRAE class
A1 (15–32 °C) / A2 (10–35 °C) / A3 (5–40 °C) / A4 (5–45 °C), W-classes for liquid (W17 → W45+). **Higher setpoints = more free-cooling hours but potential hardware failure-rate and fan-power increase** (model it: IT fan power rises above ~27 °C).

#### 7.3.4 Distribution & airflow
Raised floor plenum, overhead ducting, hot aisle containment (HAC), cold aisle containment (CAC), chimney cabinets, blanking panels, brush grommets, CFD-optimised layouts, variable-speed EC fans, differential-pressure control, pumps with VFD, redundant loops (N+1 / 2N pipework), thermal storage tank (chilled water ride-through for 2–10 min until chillers restart — important for availability).

#### 7.3.5 Humidity & air quality
Humidification (steam/adiabatic/none), dehumidification, filtration (G4 / F7 / F9 / gaseous contamination), ESD considerations.

#### 7.3.6 Heat reuse
District heating export, greenhouse/agri, absorption chilling, on-site office heating. Needs ≥ 35–60 °C return (liquid cooling friendly). Gives sustainability score and revenue; requires local heat-network demand.

#### 7.3.7 Water strategy
Municipal, borehole, rainwater harvesting, treated greywater, water-free design, on-site storage (24 / 48 / 72 h), WUE target tracking. Drought events punish high-WUE builds.

#### 7.3.8 Refrigerants
R134a / R410A (high GWP, phase-down), R513A, R1234ze (low GWP, mildly flammable), R290 propane (A3 flammable, small charges), CO₂ transcritical. Regulation tags (F-gas) → compliance score.

---

### 7.4 NETWORK (Stage 6)

#### 7.4.1 External connectivity
| Option | Notes |
|---|---|
| Single carrier, single entry | Cheap, SPOF |
| Dual carriers, single entry | Common failure: same duct |
| Dual carriers, **diverse entry points & routes** | High availability |
| Carrier-neutral meet-me room (MMR) | Colo-friendly, ecosystem |
| Direct cloud on-ramps (cloud exchange/private interconnect) | Hybrid cloud latency |
| Internet exchange (IX) presence | Peering, lower transit costs |
| Dark fibre ring / own backbone | High cost, full control |
| Satellite backup (LEO) | Edge / disaster backup |
| Microwave / mmWave link | Low-latency (financial) |
| Subsea cable landing proximity | Latency to other continents |

Metrics: bandwidth (10G / 100G / 400G / 800G WAN), latency to key cities, number of carriers (1 / 2 / 5 / 10+), route diversity.

#### 7.4.2 Data-hall fabric topology
| Topology | Scale | Oversubscription | Cost | Notes |
|---|---|---|---|---|
| Three-tier (access/agg/core) | Small | 4:1–8:1 | Low | Legacy |
| Collapsed core | Small | — | Low | Simple |
| **Leaf–spine (Clos)** | Med–Large | 1:1–3:1 | Med | Standard |
| Super-spine / 5-stage Clos | Hyperscale | Configurable | High | Pod scalable |
| Fat-tree | HPC | 1:1 | High | Full bisection |
| Dragonfly / Torus | HPC/AI | — | High | Specialised |
| Rail-optimised GPU fabric | AI training | Non-blocking | Very high | InfiniBand/RoCE |

#### 7.4.3 Switching & link speeds
Server NIC: 1G / 10G / 25G / 100G / 200G / 400G. Switch ASIC families (generic): 25/100G, 100/400G, 400/800G. Vendors are generic ("Vendor A/B/C") with cost / power / feature trade-offs: merchant-silicon whitebox + open NOS vs. branded enterprise.
Fabric type: Ethernet (EVPN-VXLAN), InfiniBand (HPC/AI), RoCEv2 lossless Ethernet, Fibre Channel (SAN), NVLink-class scale-up domain.

#### 7.4.4 Structured cabling & media
| Media | Reach | Speed | Cost | Power | Notes |
|---|---|---|---|---|---|
| Cat6A copper | 100 m | 10G | Low | Med | Management / edge |
| DAC (direct-attach copper) | ≤ 3–5 m | up to 400G | Low | Very low | In-rack |
| AOC (active optical) | ≤ 30–100 m | up to 400G | Med | Low | Inter-rack |
| OM4 multimode fibre | ≤ 100–150 m | 100G+ | Med | Low | Short reach |
| OS2 single-mode fibre | km | 400G+ | Med | Low | Long reach, future-proof |
| Coherent DCI optics | 80–1000+ km | 400G-ZR | High | Med | Campus/metro links |
| Co-packaged optics (emerging) | — | 800G+ | High | **lowest** | Future |

Containment: overhead ladder tray, wire basket, underfloor, fibre ducts, separate power/data pathways (EMI), cable labelling & documentation (impacts MTTR).

#### 7.4.5 Network redundancy & security
Dual-homed servers (MLAG / EVPN multihoming), dual fabrics A/B, redundant out-of-band management network, DDoS scrubbing, firewalls (perimeter / east-west micro-segmentation), IDS/IPS, WAF, zero-trust architecture, network access control, MACsec/IPsec encryption, DNS redundancy, NTP/PTP time sources (GPS-disciplined).

#### 7.4.6 Network metrics produced
Latency (intra-rack, intra-hall, external), bisection bandwidth, oversubscription ratio, network power (kW), port capacity, failure domain size, cabling cost.

---

### 7.5 IT HARDWARE & RACKS (Stage 7)

#### 7.5.1 Rack & enclosure
Rack size: 42U / 47U / 52U, width 600/750/800 mm, depth 1070–1200 mm, OCP Open Rack v3 (21″), cabinet vs. open frame, rack weight rating (1000–2000 kg), rack-level containment, smart locks (badge/biometric).

#### 7.5.2 Compute profiles (choose a mix per hall)
| Profile | kW / rack | Performance index | Cost / rack | Cooling need |
|---|---|---|---|---|
| General x86 (air) | 6–10 | 1.0 | Med | Air |
| High-density x86 | 15–25 | 2.0 | High | RDHx / in-row |
| Arm-based efficient servers | 8–14 | 1.3 (perf/W 1.5) | Med | Air |
| GPU accelerator server (air) | 20–30 | 6 | Very high | Needs enhanced air/RDHx |
| GPU rack-scale (liquid) | 60–130 | 20+ | Extremely high | Direct-to-chip required |
| Storage-dense (HDD/NVMe) | 8–15 | 1 (capacity) | Med-High | Air; vibration care |
| Network/edge appliances | 3–6 | — | Low | Air |

Hardware refresh cycle: 3 / 5 / 7 yr → affects long-term TCO and performance score.

#### 7.5.3 Power per rack feeds
Single feed / dual A+B feeds / dual high-current (63 A 3-phase) / busway tap-off 3-phase 415 V.

#### 7.5.4 Storage tiers & backup
Hot (NVMe) / warm (SSD) / cold (HDD) / archive (tape, robotic library), on-site vs. off-site replication, synchronous vs asynchronous replication to a secondary site (RPO/RTO → availability scoring).

---

### 7.6 DATA CENTRE SOFTWARE & MANAGEMENT (Stage 8)

| Layer | Options | Effects |
|---|---|---|
| **BMS** (Building Mgmt System) | None / basic SCADA / full BMS with open protocols (BACnet, Modbus, SNMP) | Visibility, alarms |
| **DCIM** (Infrastructure Mgmt) | None / spreadsheets / commercial DCIM / open-source / **DCIM + digital twin** | Capacity planning, stranded capacity ↓ |
| **EPMS** | Basic / full | Power quality, arc-flash alerts |
| **Monitoring & observability** | Nagios-style / Prometheus-Grafana-style / commercial APM / AIOps | MTTD (detect) ↓ |
| **AI cooling optimisation** | None / rule-based / ML setpoint optimiser | PUE −5–15 % (needs sensor density) |
| **Predictive maintenance** | None / schedule-based / condition-based / ML predictive | Failure probability ↓, opex ↓ |
| **Orchestration / virtualisation** | Bare metal / hypervisor / Kubernetes / private-cloud stack | Utilisation ↑ (30 % → 60–70 %) |
| **Workload scheduler (power/thermal-aware)** | None / carbon-aware / thermal-aware | Carbon & PUE ↓ |
| **ITSM / ticketing / CMDB** | None / basic / full ITIL | MTTR ↓, compliance ↑ |
| **Automation / IaC** | Manual / scripts / full GitOps | Provision time ↓, error rate ↓ |
| **Backup & DR software** | None / backup only / replicated DR / active-active | RPO/RTO |
| **Security software (SIEM/SOC)** | None / log collector / SIEM / managed SOC 24/7 | Cyber risk ↓ |
| **Access control software** | Standalone / integrated with CCTV & visitor mgmt | Audit trail |
| **Energy management** | Manual / metered / automated carbon & cost reporting | ESG score |
| **Remote hands / robotics** | None / remote KVM / robotic inspection | Staffing cost ↓ |

Software requires sensors (temperature, humidity, differential pressure, power metering, leak detection); validation: "AI cooling needs ≥ 1 sensor / 2 racks".

---

### 7.7 FIRE PROTECTION & LIFE SAFETY (Stage 9)

| System | Options | Notes |
|---|---|---|
| Detection | Smoke point detectors / aspirating (VESDA-class) / multi-sensor + beam / thermal cameras | Earlier detection = less damage |
| Suppression – IT halls | Pre-action sprinkler (dry) / **inert gas** (IG-541, IG-55, N₂) / clean agent (FK-5-1-12, HFC-227ea) / water mist / hypoxic air (O₂ reduction) | Gas: no water damage; discharge/enclosure integrity test needed |
| Battery rooms | Li-ion specific: explosion venting, off-gas detection, water-mist / aerosol, compartmentation | |
| Generator/fuel | Foam, bunding, fuel containment | |
| Passive | Fire-rated walls (1 h / 2 h / 4 h), fire dampers, cable penetration seals | |
| Life safety | Egress routes, emergency lighting, EVAC alarms, sprinkler in offices | Code compliance |
| Leak detection | Spot / rope cable / zone | Water + chiller loops |
| Environmental hazards | Flood barriers, raised plinths, lightning protection, seismic bracing | Site-linked |

---

### 7.8 PHYSICAL & CYBER SECURITY (Stage 10)

**Physical (layered, "onion" model):**
1. Perimeter: fencing (chain-link / palisade / anti-climb), bollards (crash-rated), CCTV with analytics, lighting, microwave/fibre intrusion sensors, standoff distance, guard house.
2. Building shell: reinforced doors, no windows, blast walls.
3. Reception: visitor management, mantrap/airlock, metal detector.
4. Data hall: badge + PIN + biometrics (fingerprint / iris / palm-vein), anti-tailgating turnstiles, 2-person rule, rack-level locks.
5. Security staffing: none / remote monitoring / day guard / 24/7 on-site guards / armed.

**Cyber (infrastructure):** segregated OT network for BMS/EPMS/DCIM, jump hosts, privileged access management, patching policy, supply-chain verification of firmware, SOC, incident response plan, pen-testing cadence.

**Certifications available as goals:** ISO 27001, SOC 2 Type II, PCI-DSS, HIPAA, FedRAMP-style, TIA-942 rated 1–4, Uptime Tier certification (Design / Facility / Operational Sustainability), EN 50600 class 1–4, ISO 22301.

---

### 7.9 SUSTAINABILITY & ENERGY STRATEGY (Stage 11)

- Metrics: PUE, WUE, CUE, ERE (energy reuse), REF (renewable energy factor), embodied carbon, e-waste plan.
- Options: renewable PPAs, on-site PV, heat reuse, low-carbon concrete/steel (GGBS, recycled steel), CLT, refrigerant GWP selection, circular hardware program (reuse/refurb), biodiversity/landscaping, BREEAM / LEED / DGNB certification targets, EU Energy Efficiency Directive reporting, Climate Neutral Data Centre Pact.
- Trade-offs: green options typically raise CAPEX, but lower OPEX and bring compliance & reputation bonuses.

---

### 7.10 OPERATIONS & STAFFING (Stage 12)

- Staffing model: lights-out (remote) / 8×5 / 12×7 / 24×7 on-site; team size (derived from MW and complexity); skills level (junior / mixed / senior).
- Maintenance strategy: reactive / planned preventive (PPM) / condition-based / predictive; maintenance contracts (OEM 4 h SLA vs. in-house); spare parts holding (none / critical / full).
- Processes: change management, MOP/SOP/EOP documentation, incident drills, annual black-start (IST) tests, training budget.
- Commercial: SLA targets, insurance level, DR/BCP plan.

---

## 8. Compatibility, Dependencies & Validation Rules

Implemented in `engine/rules.py`. Each rule has **severity**: `ERROR` (blocks continuing), `WARNING` (allowed, score penalty), `INFO`.

Examples (write ≥ 60 rules in YAML `data/rules/*.yml`):

| ID | Rule | Severity |
|---|---|---|
| R-PWR-001 | UPS capacity (kW) ≥ critical IT load × 1.0 (with redundancy applied) | ERROR |
| R-PWR-002 | Generator capacity ≥ (IT load + cooling load + losses) × margin 1.1 | ERROR |
| R-PWR-003 | Li-ion batteries require gas/off-gas detection and appropriate fire suppression | WARNING |
| R-PWR-004 | Utility feed MW ≥ total facility load at full build-out | ERROR |
| R-PWR-005 | 2N topology requires physically separated A/B rooms for full bonus | INFO |
| R-COOL-001 | Cooling capacity ≥ IT heat load × (1 + safety factor) after redundancy | ERROR |
| R-COOL-002 | Rack density > 25 kW requires liquid-assisted cooling | ERROR |
| R-COOL-003 | Direct fresh-air cooling not allowed in sites with high pollution/humidity extremes | WARNING |
| R-COOL-004 | Water-cooled chillers need water source with enough supply (site check) | ERROR |
| R-COOL-005 | Immersion cooling requires immersion-compatible IT hardware profile | ERROR |
| R-STR-001 | Floor load rating ≥ max rack weight density | ERROR |
| R-STR-002 | Seismic zone high & non-ductile structure & no isolation | ERROR |
| R-STR-003 | Raised floor height ≥ plenum needed for chosen airflow | WARNING |
| R-NET-001 | Fabric port capacity ≥ servers × NICs × redundancy | ERROR |
| R-NET-002 | Dual carriers with a shared entry → treated as single point of failure | WARNING |
| R-NET-003 | AI training profile with oversubscribed Ethernet fabric → performance penalty | WARNING |
| R-SW-001 | AI cooling optimiser requires adequate sensor density | WARNING |
| R-SEC-001 | Compliance goal (e.g. PCI) requires mantrap + CCTV retention + access logs | ERROR |
| R-FIRE-001 | Gas suppression requires sealed room (envelope tightness) | WARNING |
| R-FIRE-002 | Li-ion battery room needs 2 h compartment | WARNING |
| R-BUD-001 | Total CAPEX ≤ brief budget × 1.1 (soft), hard cap at 1.25 | ERROR beyond hard cap |
| R-SCH-001 | Planned completion beyond client deadline | WARNING |
| R-SITE-001 | Permitting rules (noise limit vs. generator/chillers without attenuation) | WARNING |
| R-SITE-002 | Flood zone & ground-floor electrical rooms w/o flood protection | ERROR |

### Tag-based compatibility
Options expose `provides_tags` and `requires_tags`. Example: `chilled_water_source` is required by `crah_chilled_water`. The loader builds a dependency graph and reports unmet requirements.

---

## 9. Simulation Engine (the "calculate how good" part)

### 9.1 Power model
```
IT_load_kw = Σ racks × kW/rack × utilisation_factor
UPS_loss_kw = IT_load / ups_eff − IT_load
Dist_loss_kw = IT_load × (transformer + cabling + PDU loss %)
Cooling_kw = heat_load / COP_effective    # COP depends on site temperature bins
Lighting/Other_kw = floor_area × w/m²
Facility_kw = IT_load + UPS_loss + Dist_loss + Cooling_kw + Other_kw
PUE = Facility_kw / IT_load
```
Use **annual temperature bins** per site (e.g. 8,760 hourly values or 12-month × 24h table): compute free-cooling hours, mechanical cooling hours, per-hour PUE, and annual average.

### 9.2 Cooling model
- Heat load = IT_load × ~1.0 (all electricity becomes heat).
- Capacity check per hour of the year at design day (N+x).
- Water use: `WUE = annual_water_L / annual_IT_kWh`.
- Fan power curve (cube law) and server fan penalty above setpoint.

### 9.3 Reliability / availability model
- Reliability block diagram (RBD) per power path and cooling path:
  - Series parts: availability multiplies.
  - Parallel redundancy: `A = 1 − Π(1 − Ai)` (with common-cause factor β of 2–10 %).
- Each component: MTBF, MTTR, repair-with-spares vs without, maintenance downtime.
- **Monte-Carlo simulation**: N = 1,000–10,000 runs of 1 year with random failures, utility outages (site-specific), human-error factor from staffing/process quality, cyber incidents. Output: downtime minutes distribution, P50 / P95, SLA breach probability.
- Map result to availability % and Uptime-style tier label.

### 9.4 Network model
- Count ports, compute oversubscription, bisection bandwidth, latency (per hop ~ 1 µs + fibre 5 µs/km), single points of failure, failure domain size.

### 9.5 Cost model
```
CAPEX = Σ (option cost × quantity × site cost index × supply-chain factor) + soft costs (design 8–12 %, PM 3–5 %, contingency 5–15 %)
OPEX/yr = energy (Facility_kWh × price) + maintenance (% of capex) + staff + water + insurance + software licences + network transit + refrigerant/fuel
TCO_10y = CAPEX + Σ OPEX (discounted) + refresh capex − heat-reuse/grid-service revenue
Cost per kW IT = CAPEX / IT_kW
```

### 9.6 Schedule model
Critical-path method on a simple dependency graph (design → permits → long-lead procurement → civil → MEP install → IT install → commissioning). Random delay events (weather, supplier slip, permit appeal). Output: weeks actual vs planned vs client deadline.

### 9.7 Compliance engine
Each option and design choice carries compliance tags; target certifications define required tag sets. Score = % of required controls satisfied.

### 9.8 Events (random, seeded for reproducibility)
Construction phase: supplier delay, steel price spike, strike, flood, permit challenge, design change request.
Operation phase: utility outage (short / long), generator fails to start, chiller failure, heatwave, drought, cyber attack (DDoS / ransomware), fibre cut (backhoe), fire alarm (false/true), earthquake, flood, supply of spare parts delay, audit, load surge, demand-response call, energy price spike.
Each event: probability (site/option modified), what mitigations nullify/reduce it (e.g. "diverse fibre entry" cancels fibre-cut downtime), and effect on KPIs.

---

## 10. Scoring System (final evaluation)

### 10.1 Categories & default weights (briefs may override)
| Category | Weight | Key inputs |
|---|---|---|
| Reliability & Resilience | 22 % | Simulated availability vs target, SPOFs, event survival |
| Energy Efficiency | 14 % | PUE (annual), UPS/cooling efficiency |
| Cost (CAPEX / TCO) | 14 % | vs. budget, cost per kW, 10-yr TCO |
| Performance & Capacity | 10 % | Delivered IT kW, density, network latency/bandwidth |
| Security (physical + cyber) | 10 % | Layers, compliance, event outcomes |
| Sustainability | 10 % | WUE, CUE, renewable share, embodied carbon, heat reuse |
| Scalability & Future-proofing | 6 % | Headroom, modularity, upgrade paths, density ceiling |
| Compliance & Safety | 6 % | Required certs satisfied, fire/life-safety |
| Schedule | 4 % | Delay vs deadline |
| Operability & Maintainability | 4 % | Staffing fit, concurrent maintainability, software maturity |

### 10.2 Normalisation
Each KPI → 0–100 using piecewise-linear curves in `data/scoring/curves.yml`:
```
PUE:   ≤1.10 → 100 | 1.20 → 90 | 1.40 → 65 | 1.60 → 40 | ≥2.0 → 0
Availability: ≥99.999 → 100 | 99.99 → 85 | 99.95 → 65 | 99.9 → 45 | ≤99.5 → 0
Budget variance: ≤ −5 % → 100 | 0 % → 85 | +10 % → 50 | ≥ +25 % → 0
WUE (L/kWh): ≤0.2 → 100 | 0.5 → 80 | 1.0 → 55 | ≥2.0 → 10
```

### 10.3 Final score
```
raw_score  = Σ weight_i × score_i
penalties  = Σ warnings (each −0.5 … −3 pts) + ERROR leftovers (not allowed to finish)
bonuses    = brief-specific objectives (+2 each, max +10)  # e.g. "PUE < 1.15 in Green brief"
FINAL      = clamp(raw_score − penalties + bonuses, 0, 100)
```
**Hard gates:** if availability < brief minimum, or required compliance missing, or budget > hard cap → grade capped at **C** whatever the score.

### 10.4 Grades
| Score | Grade | Title |
|---|---|---|
| 95–100 | S | World-class Architect |
| 85–94 | A | Senior Engineer |
| 75–84 | B | Solid Professional |
| 60–74 | C | Needs rework |
| 40–59 | D | Risky build |
| < 40 | F | Outage waiting to happen |

### 10.5 Report output (terminal)
1. Headline: grade, score, one-sentence verdict.
2. Category radar (ASCII bar chart) vs brief target.
3. KPI table (PUE, availability, TCO, etc., with target ✓/✗).
4. Top 5 strengths, top 5 weaknesses (auto-generated from score deltas).
5. Single points of failure list.
6. Timeline of events that happened and how the design handled them.
7. "What if" suggestions: e.g. *"Upgrading from N+1 to 2N chillers would raise availability from 99.97 % → 99.993 % at +$4.2 M."*
8. Export: `report.md`, `report.json`, `build.yaml` (shareable).
9. Leaderboard / compare-to-previous-runs (local JSON).

---

## 11. UI / UX in the Terminal

- Main menu: New Game, Continue, Load, Briefs, Catalogue Browser (encyclopedia mode), Settings, Quit.
- Each stage screen:
  - Header: stage name, progress (e.g. `Stage 4/12`), budget bar, live PUE/availability estimate.
  - Option table (name, cost, key stats, flags), with **detail panel** (`?` key) showing pros / cons / real-world note.
  - Compare mode (side-by-side up to 3 options).
  - Quantity prompts (racks, MW, runtime).
  - Warnings panel updated after each choice.
  - `undo`, `back`, `save`, `help`, `glossary <term>` commands.
- Colour-coded: green OK, yellow warning, red error; ASCII/Unicode box art; `--no-color` and `--ascii` flags for accessibility.
- Optional: simple ASCII site/floor plan render (racks, aisles, plant rooms).
- Learn mode: after each choice, show a short "Engineer's note" explaining the concept.
- Glossary: PUE, WUE, CUE, N+1, 2N, UPS, ATS, STS, PDU, CRAH, CRAC, RDHx, DLC, COP, EPMS, DCIM, BMS, MTBF, MTTR, RPO, RTO, Tier, etc.

### CLI commands
```
dcgame new --brief colocation --site nordic --difficulty normal --seed 42
dcgame load <save>
dcgame catalog list --category cooling
dcgame catalog show cooling.chiller.air_cooled_screw
dcgame validate build.yaml
dcgame score build.yaml --report report.md
dcgame simulate build.yaml --runs 5000
dcgame export-schema
```
Supports **non-interactive mode**: feed `build.yaml`, get a score — essential for testing and for people who want to design in a text editor.

---

## 12. Difficulty & Game Modes

| Mode | Description |
|---|---|
| Tutorial | Small brief, guided, no random events |
| Normal | Standard briefs, events on, hints available |
| Expert | Tight budget, harsh events, no live estimates (only at review) |
| Sandbox | Unlimited budget, free experimentation |
| Challenge of the day | Fixed seed + brief + constraint (e.g. "no diesel") |
| Disaster drill | Pre-built DC; player fixes its weaknesses within budget |
| Budget-cut mode | Mid-game the client slashes budget by 15 % |

---

## 13. Development Roadmap (milestones for Claude Code)

### Phase 1 — Skeleton & schemas
- [ ] Repo, `pyproject.toml`, CLI entry (`dcgame`), logging, config.
- [ ] Pydantic models: `Option`, `Site`, `Brief`, `Build`, `Rule`, `Event`, `ScoreConfig`.
- [ ] YAML loader with schema validation + clear error messages.
- [ ] `dcgame catalog list/show` works with 3 sample options.
- **Done when:** `pytest` passes; `dcgame catalog list` prints a table.

### Phase 2 — Catalogue content (data only)
- [ ] Create YAML for all disciplines in Section 7 (target ≥ 250 options).
- [ ] 8 sites, 8 briefs, 40 events, 60+ rules.
- [ ] Catalogue lint test: unique IDs, valid tag references, all stats numeric, every option has pros/cons/note.
- **Done when:** `dcgame catalog validate` reports 0 errors.

### Phase 3 — Build state, budget & rules engine
- [ ] Selection manager (set/clear option per slot, quantities).
- [ ] Tag/compat resolver and rule evaluator with severities.
- [ ] Budget tracker and live CAPEX.
- **Done when:** `dcgame validate build.yaml` lists errors/warnings on sample builds.

### Phase 4 — Physical models
- [ ] Power model + PUE using hourly/bin site climate.
- [ ] Cooling model (capacity, WUE, free-cooling hours).
- [ ] Network model (ports, oversubscription, latency).
- [ ] Cost + TCO model.
- [ ] Schedule (critical path).
- **Done when:** three reference builds (cheap / balanced / premium) produce plausible, ordered results (premium has best availability, cheap has lowest CAPEX).

### Phase 5 — Reliability & events
- [ ] RBD availability calc + Monte-Carlo with seeded RNG.
- [ ] Event engine with mitigations.
- [ ] Human-error / staffing factor.
- **Done when:** results are deterministic for a given seed; unit tests for RBD maths pass.

### Phase 6 — Scoring & report
- [ ] Normalisation curves, weights, hard gates, bonuses/penalties.
- [ ] Report generator (terminal, Markdown, JSON).
- [ ] Auto "what-if" suggestions (try single-option swaps; show Δscore/Δcost).
- **Done when:** `dcgame score build.yaml` prints the full report.

### Phase 7 — Interactive game UI
- [ ] Main menu, stage-by-stage wizard, option tables, compare, undo, save/load.
- [ ] Live status header, warnings panel, Engineer's notes, glossary.
- **Done when:** a full game from brief to final grade can be played with the keyboard only.

### Phase 8 — Polish & balance
- [ ] Balance pass: no single dominant strategy (run an automated optimiser/random search to find overpowered combos and tune data).
- [ ] Difficulty modes, challenge-of-the-day, achievements.
- [ ] ASCII floor-plan renderer.
- [ ] Docs: README, contribution guide for adding catalogue items.
- [ ] Packaging: `pipx install` / single executable (PyInstaller).

### Phase 9 — Stretch goals
- Multi-hall / phased expansion over 5 years (dynamic load growth).
- Real-world-inspired company/market events (energy crisis, AI boom).
- Multiplayer leaderboard (file-based, then web).
- Web or GUI frontend reusing the same engine.
- Mod support (drop-in YAML packs).
- Procedural random sites and briefs.

---

## 14. Testing Strategy

| Level | What | Tool |
|---|---|---|
| Unit | Each model function (PUE, RBD, cost) with known inputs | pytest |
| Data lint | Catalogue integrity, schema, references | pytest + custom linter |
| Property tests | Monotonicity: more redundancy never lowers modelled availability; higher IT load never lowers cost | hypothesis |
| Golden tests | Fixed `build.yaml` + seed → expected score JSON | snapshot |
| Balance tests | Random-build search: score distribution, flag outliers (> 95 for cheap builds etc.) | script |
| UI smoke | Scripted keystroke run of full game | pexpect / textual pilot |
| Determinism | Same seed → same events & score | pytest |

---

## 15. Acceptance Criteria (Definition of Done for v1.0)

1. Player can complete a full game from brief selection to graded report in the terminal.
2. ≥ 250 catalogue options across all 10 disciplines, each with costs, stats, pros/cons.
3. ≥ 8 briefs, ≥ 8 sites, ≥ 40 events, ≥ 60 validation rules.
4. Score is explainable: every point traceable to a KPI and a design decision.
5. No single option or combo dominates (balance test passes).
6. Same seed → identical results; save/load round-trips.
7. Non-interactive scoring of a YAML build works.
8. ≥ 85 % test coverage on engine modules.
9. Works on Windows, macOS and Linux terminals.

---

## 16. Risks & Notes

- **Scope creep:** start with 3 options per discipline and the full pipeline end-to-end (vertical slice), *then* widen the catalogue.
- **Realism vs fun:** values are approximations for gameplay; add a disclaimer that this is an educational simulation, not engineering advice.
- **Balance:** keep all numbers in data; centralise tuning in `data/scoring/` and per-option stats.
- **Vendor neutrality:** use generic names; avoid trademarked product specs.
- **Licensing of standards:** reference Uptime/TIA/EN/ASHRAE concepts by name only; do not copy their text.

---

## 17. First Prompts to Give Claude Code (copy/paste)

1. `Read PLAN.md fully. Set up the Python project per Section 2 and implement Phase 1. Include pytest tests.`
2. `Implement Phase 2 for the Power category only (Section 7.2): write YAML options with all fields from Section 4.1, then the catalogue linter.`
3. `Add Cooling, Building, Network catalogues (7.1, 7.3, 7.4).`
4. `Implement Phase 3: rules engine with the rules in Section 8 as YAML.`
5. `Implement the power & cooling models (Section 9.1–9.2) and a reference build to sanity-check PUE.`
6. `Implement reliability Monte-Carlo (9.3) and scoring (Section 10).`
7. `Implement the interactive wizard UI (Section 11) using rich/questionary.`
8. `Run balance tests and tune data; write README.`

---

## 18. History: what has been built

This plan describes a game for the terminal, written in Python. The game was built as a **browser game** instead, because a terminal cannot show maps and pictures, and Python is not installed on this computer. Open `index.html` to play: nothing needs to be installed. `README.md` says where everything is, how to change the game and how to put it on the internet. The game keeps the idea of this plan: real engineering choices in every discipline, events on site, a big test at the end, and a report that shows where the points come from.

### The game on 22 December 2026

| Part | What it has |
|---|---|
| Clients | 5 clients with budgets from $120M to $190M, $150M on average: Popcorn TV, Nine Clouds, Moss Cloud, Old Oak Bank and Curious Machines |
| Countries | 17 countries with 108 regions, each with its own land prices, climate and dangers |
| Land | Business park, powered land, open field, old industry, underground and under the sea |
| Before building | Roads, the power line and the grid, water and fibre must reach the plot |
| Design | 20 decisions with 67 options, in six tabs: Building, Power, Cooling, Safety, Energy and people, Delivery. The design room starts empty, and nothing is built until every decision is made |
| Layout | The player places the buildings on the plot. Each building says what to move when it is too far, too close or at the fence |
| Construction | 30 events on site and 41 questions from the inspector |
| The big test | The plug is pulled, and a live log shows what fails: generators, UPS, switchboard, transfer switch, chillers, smoke, leaks or heat |
| Report | Points in every category, and a grade from S to F |
| Leaderboard | One shared list on the website (Cloudflare Workers with a D1 database). Without the server, the list stays on the device. Every name has its own line |
| Numbers | Every number is marked Published, Simplified or Estimate (see `js/data/sources.js`) |
| Tests | 59 tests in 12 files. Robots play whole games |

### Timeline

**18 December 2026**
- Read and analysed this plan.
- Built the game in the browser: a budget of about $150M, a country map, land to buy with different prices in each region (also under the sea and underground), roads and power before construction, and simple black and white drawings in the style of `Graphic Example/`.

**20 December 2026**
- First try of the game: "Looks good".
- The design room starts empty. The player chooses every option, and the game does not build anything until all the choices are made.
- A leaderboard with the best score of every player. It runs on Cloudflare Workers with a D1 database, because GitHub Pages alone cannot run a server.
- The project went into a private GitHub repository, `build-a-data-centre` (commit `2b1832d`).

**21 December 2026**
- Ukraine became the 17th country, with seven regions and Novodnistrovsk on the Dniester. Air attacks are a fifth danger, land near the front line is not for sale, and there are three war-time events (`ffc4963`).
- "At the end" in the top bar: tap it to see the sums. It now counts every cost, and the country card shows the whole project (`17c1c00`, `1052a81`).
- Layout: instead of "! look", each building says what is wrong and what to move. "Long cables and pipes" marks only the buildings that are far away (`8dc7b1e`).
- Leaderboard: the grade comes from the rounded points, so the server no longer refuses a score with "The grade does not match the score" (`8130d90`).
- The big test: not only the generators fail. The UPS, switchboard, transfer switch, chillers, smoke and leaks can fail too, as in real outages (`43d1e63`).
- Leaderboard: every name has its own line. Before, a second name from the same browser replaced the first one (`97ba002`).

**22 December 2026**
- This history. The screenshots in `Improvements/` went into the repository.
- A finished game cannot be continued: the start screen offers only "New project" for it, and the menu says "Back to the report" (`eaea6fc`).
- A 30-second vertical video for LinkedIn, made from the real screens of one 100-point game. `node tools/reel/make.mjs` makes it again. Chrome records it, and a small converter turns it into a normal MP4.

### How changes are made

Screenshots of a problem go in `Improvements/<topic>/`. Each fix gets a test, goes on its own branch, is merged into `main` and pushed to GitHub. Run the tests with `node --test tests/*.test.js`.
