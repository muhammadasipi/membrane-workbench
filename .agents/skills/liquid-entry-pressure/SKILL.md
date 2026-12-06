---
name: liquid-entry-pressure
description: >-
  Brand-neutral Liquid Entry Pressure (LEP) SOP, replicate breakthrough analyzer, thermal/feed
  derating calculator, and reverse pore-size window estimator (Stage 2 of the WCA → LEP → CFP
  membrane characterization workflow). Takes contact angle (θ ± SD) and surface tension (γ_L)
  from Stage 1, computes replicate Mean LEP ± SD and CV%, detects breakthrough pressure from
  optional flux/mass/conductivity ramps, evaluates safety factors and IAPWS water thermal derating,
  and reverse-estimates the conservative pore-size search window for Stage 3 Capillary Flow Porometry.
---

# Liquid Entry Pressure (LEP) Skill — Stage 2

This skill is **Stage 2** of the sequential membrane characterization workflow:
`WCA & SFE (θ, γ_L, γ_S)` → **`LEP (breakthrough pressure)`** → `Capillary Flow Porometry (d_max, MFP)` → `Tri-Correlation`.

Because LEP measurement wets only the largest breakthrough pores (and leaves the membrane wet with water afterwards), run LEP **after** non-destructive WCA/SFE and **before** Capillary Flow Porometry (use a fresh coupon from the same sheet for Stage 3, or dry thoroughly before applying low-surface-tension fluorinated fluid).

## Core Equations

### 1. Franken / Cantor–Laplace Equation
$$\text{LEP}\,(\text{bar}) = \frac{-0.04 \, B \, \gamma_L\,(\text{mN/m}) \, \cos\theta}{d_{\max}\,(\mu\text{m})} \qquad (\theta > 90^\circ)$$

### 2. Reverse Pore-Size Estimation for Stage 3 Porometry (WCA + LEP → CFP)
Given measured contact angle $\theta$ (preferably advancing $\theta_a$), feed $\gamma_L$, and replicate mean $\text{LEP}_{\text{exp}}$:
$$d_{\max,\text{est}}\,(\mu\text{m}) = \frac{-0.04 \, B \, \gamma_L \cos\theta}{\text{LEP}_{\text{exp}}}$$
Because irregular membrane pores typically span $B \in [0.40, 0.65]$ (nominal $B = 0.55$) and surface roughness can make apparent $\theta$ higher than intrinsic pore-wall $\theta_Y$, reverse estimation is **conservatively biased toward larger $d_{\max}$**:
- **Recommended CFP Start Pore (Upper Bound):** $2 \times d_{\max,\text{est}}(B=0.65)$ (ensures starting pressure is safely below the Bubble Point so the largest pore is never missed).
- **Recommended CFP End Pore (Lower Bound):** $d_{\max,\text{est}}(B=0.40) / 5$ (or the instrument pressure ceiling).
- **Required Inlet Gas Supply:** $P_{\text{inlet}} \ge P_{\max} + 1.0\text{ bar}$ (minimum `3.0 bar`).

## Workflows

### 1. Replicate First-Droplet & Breakthrough Analysis
Run [scripts/analyze_lep.py](./scripts/analyze_lep.py):
```bash
# Built-in demo (replicates + thermal derating + reverse CFP window)
python3 .agents/skills/liquid-entry-pressure/scripts/analyze_lep.py --demo

# Replicate first-droplet LEP pressures (bar) + Stage 1 WCA (θ ± SD)
python3 .agents/skills/liquid-entry-pressure/scripts/analyze_lep.py \
  --replicates 2.30 2.45 2.28 --unit bar --theta-deg 126 --theta-sd 2.5 --gamma-mn 72.75 --op-dp 1.0

# Auto-detect breakthrough from stepwise pressure vs permeate mass/flux/conductivity CSV
python3 .agents/skills/liquid-entry-pressure/scripts/analyze_lep.py \
  --breakthrough-csv lep_ramp.csv --theta-deg 126 --gamma-mn 72.75
```
Read [references/lep-theory-and-sop.md](./references/lep-theory-and-sop.md) for the dead-end LEP SOP, IAPWS thermal derating (`20–90 °C`), surfactant/alcohol wetting collapse, and replicate QC criteria (`CV > 15%` heterogeneity flag). For instrument-specific setup notes (dead-end cells vs. automated porometer liquid accessories), see [references/instrument-notes.md](./references/instrument-notes.md).
