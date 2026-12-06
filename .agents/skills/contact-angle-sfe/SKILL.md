---
name: contact-angle-sfe
description: >-
  Brand-neutral scientific guide, ISO 19403 SOP advisor, and Python Surface Free Energy (SFE)
  and wettability analyzer (Stage 1 of the WCA → LEP → CFP membrane characterization workflow).
  Covers sessile drop contact angle, pendant drop surface/interfacial tension, dynamic advancing
  and receding contact angle hysteresis, tilting-stage sliding adhesive energy, and six SFE
  theories (OWRK / Kaelble–Uy, Owens–Wendt, Wu harmonic mean, Kitazaki–Hata, Acid–Base vOCG,
  Zisman) with Monte Carlo uncertainty propagation (± SD). Use whenever analyzing contact angle
  or surface tension measurements, selecting probe liquids, auditing matrix conditioning, or
  generating wetting inputs (θ ± SD, γ_L, γ_S) for Liquid Entry Pressure (LEP) and porometry.
---

# Contact Angle & Surface Free Energy (WCA / SFE) Skill — Stage 1

This skill is **Stage 1** of the sequential membrane characterization workflow:
`WCA & SFE (θ, γ_L, γ_S)` → `LEP (breakthrough pressure)` → `Capillary Flow Porometry (d_max, MFP)` → `Tri-Correlation`.

Because optical contact angle measurement is non-destructive and touches only the top surface, perform WCA/SFE **first** to establish surface hydrophobicity ($\theta$, ideally advancing angle $\theta_a$ for LEP) and feed surface tension ($\gamma_L$) before wetting pores in LEP or porometry tests.

## Core Workflows

### 1. Measurement Methods & ISO 19403 Standards
Read [references/methods-and-sfe-theory.md](./references/methods-and-sfe-theory.md) for:
- **Sessile Drop:** $\theta/2$ ($2\arctan(h/r)$), Tangent, and Circle/Ellipse least-squares profile fitting, surface roughness (Wenzel trend), thin-film taping, and standardized delay timing for spreading droplets.
- **Pendant Drop (ISO 19403-3):** $d_s/d_e$ vs. full Young–Laplace profile fitting ($\beta = \Delta\rho g b^2 / \gamma$) for measuring actual feed or wetting-liquid surface tension $\gamma_L$.
- **Dynamic Contact Angle — Extension & Contraction (ISO 19403-6):** Advancing ($\theta_a$), receding ($\theta_r$), and hysteresis ($\Delta\theta = \theta_a - \theta_r$). Note: $\theta_a$ is physically closest to liquid intrusion onset in LEP.
- **Tilting / Sliding Method (ISO 19403-7):** Sliding angle ($\alpha$) and adhesive energy $E = m g \sin\alpha / (2\pi r)$.
- **SFE Theories & Probe Liquid Database:** Owens–Wendt, OWRK / Kaelble–Uy, Wu harmonic mean (including liquid polarity pairing rules), Kitazaki–Hata (3-component $d, p, h$), Acid–Base / van Oss–Chaudhury–Good ($LW, +, -$), Zisman critical surface tension, and standardized probe-matrix conditioning (`det'`).

### 2. Automated SFE Calculation with Uncertainty Propagation ($\pm$ SD)
Run [scripts/analyze_sfe.py](./scripts/analyze_sfe.py):
```bash
# Built-in demonstration across OWRK, Wu, Kitazaki-Hata, Acid-Base, and Sliding
python3 .agents/skills/contact-angle-sfe/scripts/analyze_sfe.py --demo

# OWRK with contact angle ± SD (liquid_id:mean_deg:sd_deg)
python3 .agents/skills/contact-angle-sfe/scripts/analyze_sfe.py \
  --theory owrk --pair water_ow:126.0:2.5 --pair diiodomethane_ow:74.0:1.8
```
- Reports component means, Monte Carlo standard deviations ($\pm\text{SD}$), matrix conditioning index `det'`, and non-negative optimization `Residual (mJ/m²)`.
- Compare `Residual` against component SD: if `Residual` $\gg$ SD, the selected model is inconsistent with the data or probe measurements have systematic bias.

### 3. Practical Instrument Notes (Optional Reference)
For instrument-specific needle/syringe tips, optical goniometer software diagnostics, and calibration checklists (e.g., Kyowa DropMaster / FAMAS series), consult [references/instrument-notes.md](./references/instrument-notes.md).

## Handoff to Stage 2 (`liquid-entry-pressure`)
Pass the measured feed surface tension $\gamma_L$ (mN/m), membrane water/feed contact angle $\theta \pm \text{SD}$ (° — preferably $\theta_a$), and solid SFE ($\gamma_S, \gamma_S^p$) into the `liquid-entry-pressure` skill to interpret experimental LEP and estimate the pore-size search window for Stage 3 porometry.
