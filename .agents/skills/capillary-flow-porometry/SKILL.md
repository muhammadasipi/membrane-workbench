---
name: capillary-flow-porometry
description: >-
  Brand-neutral Capillary Flow Porometry (CFP) guide, curve troubleshooter, and multi-sample
  Python data analyzer (Stage 3 of the WCA → LEP → CFP membrane characterization workflow).
  Takes the conservative pore-size search window estimated from WCA + LEP, converts wet/dry
  gas flow vs. pressure curves via the Washburn equation (D = 0.04·γ·cosθ/P), computes
  2nd-derivative Bubble Point (d_max), Mean Flow Pore (MFP), Minimum Pore (98%), Hagen–Poiseuille
  pore number distribution, and Darcy permeability, and performs automated curve diagnostics
  and multi-sample overlay comparisons.
---

# Capillary Flow Porometry (CFP) Skill — Stage 3

This skill is **Stage 3** of the sequential membrane characterization workflow:
`WCA & SFE (θ, γ_L, γ_S)` → `LEP (breakthrough pressure)` → **`Capillary Flow Porometry (d_max, MFP)`** → `Tri-Correlation`.

Because CFP floods all accessible through-pores with a low-surface-tension wetting liquid (typically a fluorinated liquid, $\gamma \approx 16.0\text{ mN/m}$, $\theta \approx 0^\circ$), run CFP **last** on a fresh coupon (or thoroughly dried membrane—low-surface-tension fluorinated fluids do not readily displace water trapped inside pores).

## Core Workflows

### 1. Pre-Run Range Setup (Using Stage 2 LEP Output)
- Use the conservative pore window from `liquid-entry-pressure`:
  - **Start Pore (Max):** $\approx 2 \times d_{\max,\text{est}}(B=0.65)$ (or set starting pressure at ~`70%` of expected Bubble Point pressure once initial screening is complete).
  - **End Pore (Min):** $\approx d_{\max,\text{est}}(B=0.40) / 5$ (within the instrument's max pressure rating).
  - **Inlet Supply Rule:** $P_{\text{inlet}} \ge P_{\max} + 1.0\text{ bar}$ (minimum `3.0 bar`).
- Read [references/cfp-theory-and-diagnostics.md](./references/cfp-theory-and-diagnostics.md) for Washburn equations, ASTM F316 / ISO 4003 / ISO 4793 principles, Bubble Point / MFP / Min Pore definitions, curve troubleshooting, flat-sheet & published epoxy hollow-fiber prep, and CFP vs. MIP vs. Gurley comparisons.

### 2. Multi-Sample Data Analysis & Overlay Plotting
Run [scripts/analyze_porometry.py](./scripts/analyze_porometry.py):
```bash
# Built-in 1 µm reference membrane demonstration
python3 .agents/skills/capillary-flow-porometry/scripts/analyze_porometry.py --demo --out-dir ./cfp_demo

# Single or multi-sample overlay comparison
python3 .agents/skills/capillary-flow-porometry/scripts/analyze_porometry.py \
  sample_A.csv sample_B.csv --gamma 16.0 --theta 0.0 --area-cm2 3.1416 --out-dir ./cfp_out
```
- Supports `bar`, `psi`, `kpa`, `mpa`, `pa` input pressure units.
- Outputs `summary.json`, per-sample `*_processed.csv`, and an explicit-background `porometry_report.svg` (overlaying all input samples cleanly).

### 3. Practical Instrument Notes (Optional Reference)
For model-specific pressure/flow ratings, O-ring/holder part numbers, support-screen orientation, serial settings, and system file extensions (e.g., Quantachrome Porometer 3G / 3GWin series), consult [references/instrument-notes.md](./references/instrument-notes.md).

## Handoff to Stage 4 (`membrane-tri-correlation`)
Pass validated $d_{\max}$ (Bubble Point), $\text{MFP}$, $d_{\max}/\text{MFP}$ ratio, and dry gas permeability into `membrane-tri-correlation` alongside Stage 1 ($\theta, \gamma_L, \gamma_S$) and Stage 2 ($\text{LEP}_{\text{exp}}$) to fit the Franken geometric pore factor $B$ and evaluate cross-instrument correlations.
