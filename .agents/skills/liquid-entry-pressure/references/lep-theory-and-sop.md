# Liquid Entry Pressure (LEP) Theory, SOP & Reverse Porometry Estimation

## 1. Dead-End Hydrostatic LEP Measurement SOP (First-Droplet & Stepwise Ramp)
1. **Coupon Selection & Inspection:** Cut `≥ 3` defect-free fresh coupons from different regions of the membrane sheet (`25 mm` or `47 mm` active area). Reject samples with visible creases or pinholes.
2. **Cell Assembly:** Mount dry membrane cleanly on its porous support plate with the active hydrophobic skin facing the liquid feed chamber; seal with an elastomer O-ring.
3. **Degassed Liquid Loading:** Fill the upstream chamber with degassed DI water (or actual test feed) and purge any trapped air pockets above the membrane.
4. **Stepwise Pressurization:** Increment head pressure (`N₂` or oil-free compressed air) by **`0.1 bar`** steps below `2 bar` (or **`0.2 bar`** steps above `2 bar`), holding **`30–60 s`** at each step to allow capillary meniscus equilibration.
5. **Breakthrough Detection:** Record LEP as the lowest pressure at which:
   - The **first continuous liquid droplet** appears on the permeate face (visual cell), **OR**
   - Cumulative permeate mass rises steadily on an analytical balance, **OR**
   - Permeate-side electrical conductivity rises monotonically (saline feed against DI permeate).
6. **Replicate QC:** Compute Mean $\pm$ SD and Coefficient of Variation ($\text{CV} = 100 \times \text{SD} / \text{Mean}$). If $\text{CV} > 15\%$, check for localized pinholes, edge sealing leaks around the O-ring, or membrane thickness heterogeneity.

## 2. Temperature & Feed Chemistry Effects (IAPWS Water Surface Tension)
Water surface tension drops with temperature ($T_c = 647.096\text{ K}$):
$$\gamma_w(T) = 235.8 \left(1 - \frac{T}{T_c}\right)^{1.256}\left[1 - 0.625\left(1 - \frac{T}{T_c}\right)\right]\quad (\text{mN/m})$$

| Temperature (°C) | Pure Water $\gamma_w$ (mN/m) | Relative LEP Retention |
| :---: | :---: | :---: |
| 20 | 72.74 | 100.0% |
| 40 | 69.60 | 95.7% |
| 60 | 66.24 | 91.1% |
| 80 | 62.67 | 86.2% |

- **Low-surface-tension contaminants (surfactants, alcohols, oils):** Lower **both** $\gamma_L$ and $\cos\theta$ simultaneously, causing nonlinear wetting collapse. Always measure actual feed $\gamma_L$ and feed-on-membrane $\theta$ in Stage 1 (`contact-angle-sfe`).
- **Operational Safety Factor:** $\text{SF} = \text{LEP}_{\text{operating}} / \Delta P_{\text{transmembrane}}$. Target $\text{SF} \ge 2.0\times$ at actual operating temperature to prevent gradual long-term pore wetting.

## 3. Why Reverse Estimation from LEP is Conservative for Stage 3 Porometry
Using $d_{\max,\text{est}} = \frac{-0.04\,B\,\gamma_L\cos\theta}{\text{LEP}_{\text{exp}}}$:
- On rough/textured hydrophobic membranes, the Stage 1 sessile contact angle $\theta^*$ can exceed the intrinsic pore-wall Young angle $\theta_Y$ (Cassie–Baxter effect), which makes $-\cos\theta^*$ larger and **overestimates** $d_{\max,\text{est}}$.
- Similarly, if a small pinhole lowers $\text{LEP}_{\text{exp}}$, $d_{\max,\text{est}}$ becomes larger.
- Because a **larger** starting pore estimate produces a **lower** starting gas pressure in Capillary Flow Porometry ($P_{\text{start}} \propto 1/D_{\text{start}}$), Stage 3 begins safely below the true Bubble Point pressure rather than missing it—making `WCA → LEP → CFP` an ideal, fail-safe sequential workflow.
