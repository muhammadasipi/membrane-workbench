# Contact Angle, Interfacial Tension & Surface Free Energy Theory

## 1. Fundamental Wetting & SFE Equations
- **Young Equation:** $\gamma_S = \gamma_L \cos\theta + \gamma_{SL}$
- **Young–Dupré Work of Adhesion:** $W_{SL} = \gamma_L (1 + \cos\theta) = \gamma_S + \gamma_L - \gamma_{SL}$
- **Wenzel Roughness Trend:** $\cos\theta^* = r_w \cos\theta_Y$ ($r_w \ge 1$). Increasing roughness decreases apparent $\theta$ when smooth $\theta_Y < 90^\circ$ and increases apparent $\theta$ when smooth $\theta_Y > 90^\circ$.
- **Sessile $\theta/2$ Approximation:** $\theta = 2\arctan(h/r)$ (valid for small droplets where gravity distortion is negligible).
- **Pendant Drop (ISO 19403-3):** Full Young–Laplace profile fitting with Bond/form factor $\beta = \Delta\rho g b^2 / \gamma$ is preferred over 5-point $d_s/d_e$ ($\gamma = \Delta\rho g d_e^2 / H$).
- **Dynamic Advancing / Receding (ISO 19403-6):** Dispense and aspirate slowly (e.g., `10 µL/min`, `~3 µL` base drop) and average stable plateau angles across $\ge 3$ fresh spots. Hysteresis $\Delta\theta = \theta_a - \theta_r$ reflects surface roughness and chemical heterogeneity.
- **Tilting / Sliding Method (ISO 19403-7):** Tilt stage at `0°` reference until droplet advances `≥ 1.0 mm` (`5–50 µL` droplet, $\ge 3$ spots). Adhesive energy:
  $$E = \frac{m g \sin\alpha}{2 \pi r}$$

## 2. Surface Free Energy (SFE) Models

| Model | Components | $W_{SL}$ Expression | Min Liquids | Practical Guidance |
| :--- | :--- | :--- | :---: | :--- |
| **Owens–Wendt / OWRK / Kaelble–Uy** | $\gamma^d, \gamma^p$ (or $\gamma^h$) | $2\sqrt{\gamma_S^d\gamma_L^d} + 2\sqrt{\gamma_S^p\gamma_L^p}$ | 2 | Standard 2-component geometric mean. Pair one polar (e.g., Water) + one dispersive liquid (e.g., Diiodomethane). |
| **Wu (Harmonic Mean)** | $\gamma^d, \gamma^p$ | $\frac{4\gamma_S^d\gamma_L^d}{\gamma_S^d+\gamma_L^d} + \frac{4\gamma_S^p\gamma_L^p}{\gamma_S^p+\gamma_L^p}$ | 2 | Suited for low-energy polymers. Pair Liquid 1 ($16\le\gamma^d\le 36, 38\le\gamma^p\le 58$) with Liquid 2 ($36\le\gamma^d\le 100, 0\le\gamma^p\le 12$) to avoid ambiguous quadratic roots. |
| **Kitazaki–Hata** | $\gamma^d, \gamma^p, \gamma^h$ | $2\sqrt{\gamma_S^d\gamma_L^d} + 2\sqrt{\gamma_S^p\gamma_L^p} + 2\sqrt{\gamma_S^h\gamma_L^h}$ | 3 | 3-component geometric mean; avoid 3-component models if the polymer lacks hydrogen-bonding groups. |
| **Acid–Base (van Oss–Chaudhury–Good)** | $\gamma^{LW}, \gamma^+, \gamma^-$ ($\gamma^{AB} = 2\sqrt{\gamma^+\gamma^-}$) | $2\sqrt{\gamma_S^{LW}\gamma_L^{LW}} + 2\sqrt{\gamma_S^+\gamma_L^-} + 2\sqrt{\gamma_S^-\gamma_L^+}$ | 3 | Separates Lifshitz–van der Waals from Lewis acid ($\gamma^+$) and base ($\gamma^-$). Pair 1 apolar + 2 complementary polar liquids. |
| **Zisman Plot** | $\gamma_c$ | Linear regression of $\cos\theta$ vs. $\gamma_L$ extrapolated to $\cos\theta = 1$ | ≥ 3 | Empirical wetting limit for low-energy surfaces. |

## 3. Matrix Conditioning (`det'`), Non-Negative Optimization & Uncertainty
- **Matrix Conditioning (`det'`):** Row-normalized determinant of the probe-liquid square-root matrix ($\in [0, 1]$). Very small `det'` strongly amplifies contact-angle errors; for 3-component models, avoid liquid combinations with `det' <= 0.05`.
- **Non-Negative Least Squares (NNLS) & `Residual`:** Constraining $\sqrt{\gamma_S^i} \ge 0$ prevents unphysical negative components. The fitting discrepancy (`Residual`, mJ/m²) should be compared with propagated measurement uncertainty ($\pm\text{SD}$): if `Residual` $\gg$ SD, reconsider the SFE model or check for surface swelling/contamination.
- **Corroboration:** SFE components depend on probe-liquid choice and theory; corroborate surface-chemistry conclusions with orthogonal techniques (e.g., XPS or FTIR).

## 4. Published Literature Probe Liquid Parameters (20 °C, mJ/m²)

| ID | Probe Liquid | Model | $\gamma_1$ | $\gamma_2$ | $\gamma_3$ | Total | Reference |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `water_ow` | Water | 2c ($d, p$) | 21.8 | 51.0 | — | 72.8 | Owens & Wendt (1969) / Kaelble (1971) |
| `water_wu` | Water | 2c ($d, p$) | 22.1 | 50.7 | — | 72.8 | S. Wu (1971) |
| `diiodomethane_ow` | Diiodomethane | 2c ($d, p$) | 49.5 | 1.3 | — | 50.8 | Owens & Wendt (1969) |
| `diiodomethane_kaelble` | Diiodomethane | 2c ($d, p$) | 48.5 | 2.3 | — | 50.8 | Kaelble (1971) |
| `diiodomethane_wu` | Diiodomethane | 2c ($d, p$) | 44.1 | 6.7 | — | 50.8 | S. Wu (1971) |
| `formamide_kaelble` | Formamide | 2c ($d, p$) | 39.5 | 18.7 | — | 58.2 | Kaelble (1971) |
| `ethylene_glycol_mw` | Ethylene Glycol | 2c ($d, p$) | 29.0 | 19.0 | — | 48.0 | Mantel & Wightman (1994) |
| `glycerol_kaelble` | Glycerol | 2c ($d, p$) | 37.0 | 26.4 | — | 63.4 | Kaelble (1971) |
| `bromonaphthalene_mw` | 1-Bromonaphthalene | 2c ($d, p$) | 44.6 | 0.0 | — | 44.6 | Mantel & Wightman (1994) |
| `hexadecane_kh` | n-Hexadecane | 2c ($d, p$) | 27.6 | 0.0 | — | 27.6 | Kitazaki & Hata (1972) |
| `water_kh` | Water | K–H ($d, p, h$) | 29.1 | 1.3 | 42.4 | 72.8 | Kitazaki & Hata (1972) |
| `diiodomethane_kh` | Diiodomethane | K–H ($d, p, h$) | 46.8 | 4.0 | 0.0 | 50.8 | Kitazaki & Hata (1972) |
| `formamide_kh` | Formamide | K–H ($d, p, h$) | 35.1 | 1.6 | 21.5 | 58.2 | Kitazaki & Hata (1972) |
| `ethylene_glycol_kh` | Ethylene Glycol | K–H ($d, p, h$) | 30.1 | 0.0 | 17.6 | 47.7 | Kitazaki & Hata (1972) |
| `glycerol_kh` | Glycerol | K–H ($d, p, h$) | 37.4 | 0.2 | 25.8 | 63.4 | Kitazaki & Hata (1972) |
| `water_ab` | Water | vOCG ($LW, +, -$) | 21.8 | 25.5 | 25.5 | 72.8 | van Oss / Good (1993) |
| `diiodomethane_ab` | Diiodomethane | vOCG ($LW, +, -$) | 50.8 | 0.0 | 0.0 | 50.8 | Lee (1996) |
| `formamide_ab` | Formamide | vOCG ($LW, +, -$) | 39.0 | 2.3 | 39.6 | 58.0 | Lee (1996) |
| `ethylene_glycol_ab` | Ethylene Glycol | vOCG ($LW, +, -$) | 29.0 | 1.9 | 47.0 | 48.0 | Lee (1996) |
| `glycerol_ab` | Glycerol | vOCG ($LW, +, -$) | 34.0 | 3.9 | 57.4 | 64.0 | Lee (1996) |
| `bromonaphthalene_ab` | 1-Bromonaphthalene | vOCG ($LW, +, -$) | 43.5 | 0.0 | 0.0 | 44.4 | Lee (1996) |
