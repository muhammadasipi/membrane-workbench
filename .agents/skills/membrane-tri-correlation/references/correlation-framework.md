# Tri-Instrument Correlation Framework (WCA × LEP × CFP)

## 1. Unified Physical Equations

| Stage | Measurands | Governing Relation | Physical Meaning |
| :--- | :--- | :--- | :--- |
| **1. WCA & SFE** | $\theta$ (or $\theta_a$), $\gamma_L$, $\gamma_S$ | $W_{SL} = \gamma_L(1 + \cos\theta)$ | Controls surface repulsion ($\theta > 90^\circ$) and polar SFE minimization ($\gamma_S^p \to 0$). |
| **2. LEP** | $\text{LEP}_{\text{exp}} \pm \text{SD}$ | $\text{LEP} = \frac{-0.04\,B\,\gamma_L\cos\theta}{d_{\max}}$ | Minimum pressure forcing liquid entry into the largest through-pore; predicts $d_{\max,\text{est}}$ prior to CFP. |
| **3. CFP** | $d_{\max}$, $\text{MFP}$, $Pe_G$ | $d = \frac{0.04\,\gamma_{\text{wet}}\cos\theta_{\text{wet}}}{P}$ | Directly resolves true maximum throat $d_{\max}$, mean flow pore $\text{MFP}$, and dry gas permeability. |

## 2. Interpreting Empirical $B$ Factor Regimes
- **$B_{\text{emp}} \approx 1.0$:** Straight cylindrical pores (e.g., track-etched polycarbonate/PET).
- **$B_{\text{emp}} \in [0.40, 0.70]$:** Interconnected, tortuous, or slit-like pores in stretched PTFE/PP, NIPS/TIPS PVDF, and electrospun membranes (Franken et al., *J. Membr. Sci.* 33, 1987, 315–328).
- **$B_{\text{emp}} < 0.30$:** Experimental LEP is much lower than predicted from $d_{\max}$ and $\theta$. Check for:
  1. Pinholes or macro-void tears outside the CFP start-pressure window.
  2. Pore deformation/stretching under hydraulic pressure on thin unsupported membranes.
  3. Asymmetric internal chemistry (hydrophobic surface coating over a less hydrophobic bulk).
- **$B_{\text{emp}} > 1.0$:** Experimental LEP exceeds the cylindrical limit using surface $\theta$. Usually caused by a superhydrophobic Cassie–Baxter apparent angle ($\theta^* = 140^\circ\text{–}155^\circ$) that overestimates the intrinsic pore-wall Young angle ($\theta_Y \approx 105^\circ\text{–}115^\circ$), or re-entrant overhanging fibers.

## 3. Overcoming the Permeability–LEP Trade-Off
- Gas/vapor permeability scales roughly with $\text{MFP}^2 \varepsilon / (\tau t)$, whereas $\text{LEP} \propto 1/d_{\max}$.
- Across typical membrane series, Permeability and LEP therefore exhibit a **negative correlation** ($r < -0.5$).
- **Design levers to break the trade-off:**
  1. **Tighten pore size uniformity** ($d_{\max} / \text{MFP} \to 1.0$): achieves high MFP (high flux) without large outlier throats that lower LEP.
  2. **Lower polar SFE ($\gamma_S^p \to 0$)** to increase $\theta$ without shrinking pore size.
