# Membrane Distillation Characterisation and Performance Virtual Workbench

[![Live Demo](https://img.shields.io/badge/Live%20Workbench-GitHub%20Pages-0b6b63?style=flat-square)](https://muhammadasipi.github.io/membrane-workbench/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

Offline-first scientific web suite and reproducible Python analysis skills implementing the sequential membrane characterization workflow: **Contact Angle & Surface Free Energy (`WCA & SFE`) → Liquid Entry Pressure (`LEP`) → Capillary Flow Porometry (`CFP`) → Tri-Instrument `Correlation`**.

---

## Characterization Workflow Architecture

```
[ 01 WCA & SFE ] ──(θ ± SD, γL, γS)──▶ [ 02 LEP ] ──(Reverse d_max & CFP Window)──▶ [ 03 Porometry (CFP) ]
        │                                    │                                                 │
        └──────────────────────────────┬─────┴─────────────────────────────────────────────────┘
                                       ▼
                        [ 04 Correlation (WCA × LEP × CFP) ]
```

1. **01 WCA & SFE (`contact-angle-sfe`)** — Computes Water Contact Angle (`θ ± SD`) and Surface Free Energy (`γS = γd + γp`, `γ+/γ-`) across 6 thermodynamic models (OWRK / Kaelble–Uy, Owens–Wendt, Wu Harmonic Mean, Kitazaki–Hata, Acid–Base vOCG, Zisman) with Monte Carlo ± SD propagation, standardized determinant (`det'`) conditioning checks, and sliding Type-B adhesion analysis. Passes `θ ± SD` and `SFE` directly to Stage 2.
2. **02 LEP (`liquid-entry-pressure`)** — Accepts replicate first-droplet pressure readings (and optional pressure-vs-flux CSV logs) to compute Mean ± SD LEP, CV%, wetting safety factor, IAPWS water thermal derating (`20–90 °C`), and **reverse-estimates the conservative pore-size search window** (`d_max,est = -0.04 · B · γL · cosθ / LEP`) to guide Stage 3 CFP run planning.
3. **03 Porometry / CFP (`capillary-flow-porometry`)** — Implements the Washburn equation (`D = 4γ cosθ / P`), LOWESS smoothing, 2nd-derivative Bubble Point (`d_max`), Mean Flow Pore (`MFP`), 98% Minimum Pore, Hagen–Poiseuille number distribution, Darcy permeability, **multi-sample overlay (up to 5 curves)**, curve quality diagnostics, and publication-ready **SVG + 300 DPI PNG** export.
4. **04 Correlation (`membrane-tri-correlation`)** — Unifies all three measurements (`WCA × LEP × CFP`) in a dedicated cohort workspace with automatic `localStorage` persistence, Franken parity fitting (`LEP = -4BγLcosθ / d_max`), iso-LEP wetting safety contours, 6×6 Pearson correlation heatmap, permeability–LEP trade-off plot, and CSV/paper-discussion export.
5. **05 Lab Tools, 3D Fabrication & 3D MD Cutaways** — Interactive pre-run Setup Advisor, three live physics simulators (Wenzel/Cassie & sliding tilt, LEP breakthrough, CFP sweep), interactive **3D Water Gap Membrane Distillation (WGMD)**, **3D Air Gap Membrane Distillation (AGMD)**, and **3D Photothermal Membrane Distillation (PMD)** cutaways, a dedicated **3D Electrospinning (Membrane Fabrication)** simulation with switchable Rotating Drum & Flat Plate collectors (`workbench/wgmd/`), searchable method troubleshooting guide, and a 7-question operator check. Instrument-specific lab hardware reminders are tucked inside collapsible **Instrument Notes** accordions so the core methodology stays brand-neutral.

---

## Screenshots

| 02 LEP & Reverse Pore Estimator | 03 Porometry (CFP) Multi-Sample Overlay |
| :---: | :---: |
| ![Stage 2 LEP & Reverse Pore Estimator](docs/images/tab-lep.png) | ![Stage 3 CFP Multi-Sample Overlay](docs/images/tab-cfp.png) |

| 04 Tri-Instrument Correlation (`WCA × LEP × CFP`) |
| :---: |
| ![Stage 4 Tri-Instrument Correlation](docs/images/tab-corr.png) |

---

## Quick Start

### Web Workbench (Offline or Live)

- **Live:** https://muhammadasipi.github.io/membrane-workbench/
- **3D MD Cutaways:** WGMD (`./workbench/wgmd/?m=wgmd`) · Photothermal MD (`./workbench/wgmd/?m=pmd`)
- **Local:** Double-click `workbench/index.html` directly in any modern browser (uses classic `<script defer>` scripts — no build step or local server required), or serve with:

```bash
python3 -m http.server 8765 --bind 127.0.0.1 --directory workbench
```

### AI Agent Skills & Python CLI (`.agents/skills/`)

Zero-dependency Python 3.10+ analysis scripts accompany the four modular skills:

- [`contact-angle-sfe`](.agents/skills/contact-angle-sfe/SKILL.md) — WCA, ISO 19403 SFE models, and Monte Carlo ± SD propagation
- [`liquid-entry-pressure`](.agents/skills/liquid-entry-pressure/SKILL.md) — First-droplet replicate statistics, breakthrough CSV detection, IAPWS thermal derating, reverse CFP bounds
- [`capillary-flow-porometry`](.agents/skills/capillary-flow-porometry/SKILL.md) — Washburn CFP parser, multi-sample overlay, diagnostics, and SVG/CSV output
- [`membrane-tri-correlation`](.agents/skills/membrane-tri-correlation/SKILL.md) — Franken parity fit, Pearson matrix, iso-LEP contour analysis

```bash
python3 .agents/skills/contact-angle-sfe/scripts/analyze_sfe.py --demo
python3 .agents/skills/liquid-entry-pressure/scripts/analyze_lep.py --demo
python3 .agents/skills/capillary-flow-porometry/scripts/analyze_porometry.py --demo --out-dir ./demo_cfp
python3 .agents/skills/membrane-tri-correlation/scripts/analyze_correlation.py --demo --out-dir ./demo_corr
```

### Run Verification Tests

```bash
python3 -m unittest discover -s tests -v
```

---

## Citation & License

- Released under the [MIT License](LICENSE).
- Citation metadata is provided in [`CITATION.cff`](CITATION.cff) (ORCID: [0009-0005-7295-2267](https://orcid.org/0009-0005-7295-2267)).
