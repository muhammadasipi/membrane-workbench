---
name: membrane-tri-correlation
description: >-
  Brand-neutral tri-instrument synthesis and regression analyzer (Stage 4 of the WCA → LEP → CFP
  membrane characterization workflow). Combines Stage 1 Contact Angle & Surface Free Energy (θ, γ_L, γ_S),
  Stage 2 Liquid Entry Pressure (LEP_exp), and Stage 3 Capillary Flow Porometry (d_max / Bubble Point,
  MFP, gas permeability) to fit the Franken geometric pore factor B, audit physical discrepancies
  (Cassie–Baxter overestimation vs. pinhole defects), quantify the permeability–LEP trade-off, and
  generate parity plots and iso-LEP design maps.
---

# Membrane Tri-Correlation Skill (WCA × LEP × CFP) — Stage 4

This skill is **Stage 4** of the sequential characterization pipeline:
`1. WCA & SFE` → `2. LEP` → `3. Capillary Flow Porometry (CFP)` → **`4. Tri-Correlation`**.

Once Stage 1–3 measurements are completed on a membrane series, this skill closes the loop by validating whether observed LEP matches capillary theory given the measured maximum throat diameter ($d_{\max}$) and surface wettability ($\theta, \gamma_L$).

## Key Analytical Outputs
1. **Empirical Franken Pore Factor ($B_{\text{emp}}$) per Sample:**
   $$B_{\text{emp}} = \frac{\text{LEP}_{\text{exp}} \cdot d_{\max}}{-0.04 \, \gamma_L \cos\theta}$$
   - `0.40 – 0.65`: Typical for irregular stretched PTFE/PP, NIPS/TIPS PVDF, and electrospun fibrous membranes.
   - `B > 1.0`: Apparent surface angle $\theta^*$ (Cassie–Baxter) likely overestimates the intrinsic pore-wall Young angle $\theta_Y$, or re-entrant fiber curvature increases breakthrough resistance.
   - `B < 0.30`: Suspect localized pinholes missed by CFP start pressure, mechanical pore stretching under pressure, surfactant contamination, or hydrophilic internal pore walls.
2. **Global Cohort Parity ($B_{\text{fit}}$, $R^2$, RMSE):** Linear fit through the origin $\text{LEP}_{\text{exp}} = B_{\text{fit}} \cdot \text{LEP}_{\text{cylindrical}}$.
3. **Pearson Correlation Matrix & Trade-Offs:** Quantifies correlations across $d_{\max}$, $1/d_{\max}$, $\text{MFP}$, $d_{\max}/\text{MFP}$, $\theta$, $-\cos\theta$, $\gamma_S$, Gas Permeability, and $\text{LEP}_{\text{exp}}$.

Read [references/correlation-framework.md](./references/correlation-framework.md) for physical interpretation rules and strategies to overcome the permeability–LEP trade-off.

## CLI Workflow
Run [scripts/analyze_correlation.py](./scripts/analyze_correlation.py):
```bash
# Built-in 6-membrane demonstration
python3 .agents/skills/membrane-tri-correlation/scripts/analyze_correlation.py --demo --out-dir ./corr_demo

# Custom multi-sample cohort CSV (columns: sample, dmax_um, mfp_um, theta_deg, sfe_mJ, perm, lep_exp_bar)
python3 .agents/skills/membrane-tri-correlation/scripts/analyze_correlation.py \
  --csv membranes.csv --out-dir ./corr_out
```
