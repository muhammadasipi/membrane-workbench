# Capillary Flow Porometry (CFP): Theory, Sample Prep & Curve Diagnostics

## 1. Governing Equations
- **Washburn / Capillary Equilibrium:**
  $$D\,(\mu\text{m}) = \frac{0.04\,\gamma\,(\text{mN/m})\,\cos\theta}{P\,(\text{bar})} = \frac{\text{Size Factor}}{P\,(\text{bar})}$$
  - Typical fluorinated wetting fluid ($\gamma \approx 16.0\text{ mN/m}, \theta = 0^\circ$): Size Factor = `0.64`.
  - Non-cylindrical pores: $P = \gamma\cos\theta\,(dS/dV)$ peaks at the **narrowest throat** along the pore path, so CFP measures **through-pore throat diameters** (unlike Mercury Intrusion Porosimetry, which also probes blind pores and total pore volume).
- **Key Metrics (ASTM F316 / ISO 4003 / ISO 4793):**
  1. **Bubble Point ($d_{\max}$):** Transition from diffusive transport to bulk flow. Automated analyzers detect the **peak of the second derivative** ($d^2Q/dP^2$), yielding area-independent Bubble Points.
  2. **Mean Flow Pore (MFP):** Diameter at the intersection of the Wet Flow curve and Half-Dry Flow curve ($Q_{\text{wet}} = 0.5\,Q_{\text{dry}}$). Half of total gas flow passes through pores larger than MFP.
  3. **Minimum Pore ($d_{\min}$):** Diameter where Wet Flow reaches **`98%` of Dry Flow** ($Q_{\text{wet}} = 0.98\,Q_{\text{dry}}$).
- **Distributions & Permeability:**
  - Cumulative Flow %: $F_{\text{cum}} = 100 \times Q_{\text{wet}} / Q_{\text{dry}}$.
  - Differential Flow Density: $f(D) = -dF_{\text{cum}}/dD$.
  - Hagen–Poiseuille Relative Number Distribution: $\Delta N_i \propto \frac{\Delta Q_i}{\Delta P_i D_i^4}$ (with pore length $l = t\cdot\tau$).
  - Gas Permeability: $Pe_G = Q / (A \cdot P)$ ($\text{L}\cdot\text{min}^{-1}\cdot\text{cm}^{-2}\cdot\text{bar}^{-1}$); Darcy $k = \frac{Q \eta t}{A \Delta P}$.
  - **LOWESS Smoothing:** Locally weighted polynomial regression (smoothing factor `0.01–1.0`) reduces transducer noise before differentiation.

## 2. Standard Sample Preparation (Public Methods)
- **Flat Sheets:** Cut cleanly with sharp punch or scissors while wearing gloves (avoid skin oils). Completely dry water-wet samples before immersing in low-surface-tension fluorinated wetting fluid. Install porous support plate cleanly (asymmetric plates place larger holes facing the sample/upstream side to minimize flow obscuration).
- **Hollow Fibers (Published Epoxy Potting Method):** Drill an `8 mm O.D. × 30 mm` acrylic tube to `1.5 mm` bore and countersink both ends; insert a PTFE-coated wire down the fiber lumen to keep it open while sealing the fiber into the acrylic tube (and sealing the distal fiber tip) with quick-drying epoxy resin; withdraw the wire after `2–3 min` as the epoxy sets, then mount onto an external manifold and compute radial wall area from internal fiber diameter ($A = \pi d_{\text{in}} L$).
- **In-Plane vs. Through-Plane Composites:** Through-plane tests layers in **series** (controlled by the finest barrier layer); clamping between non-porous plates forces **in-plane** flow through layers in **parallel** (resolving coarser support/electrode layers at low pressure).

## 3. Curve Quality Diagnostics & Troubleshooting

| Observed Curve Symptom | Diagnosis | Corrective Action |
| :--- | :--- | :--- |
| **Clean centered S-curve**, zero baseline, smooth convergence | **Ideal Run** | Valid run with high point density across active pore range. |
| **Wet curve rises immediately at start AND stays < 98% at end** | **Range Too Narrow** | Widen both limits: increase Max Pore Size (lower start pressure) and decrease Min Pore Size (higher end pressure). |
| **Wet flow fails to reach 98% of dry flow at max pressure** | **Min Pore Too Large** | Lower Minimum Pore Size setting and ensure inlet supply $\ge P_{\max} + 1\text{ bar}$. |
| **Long overlapping tail on right** (distribution squashed left) | **Min Pore Too Small** | Raise Minimum Pore Size closer to convergence to maximize resolution. |
| **Significant wet flow at very first data point** | **Max Pore Too Small** (or O-ring leak) | Increase Max Pore Size (lower start pressure) and inspect O-ring seating. |
| **Long zero-flow plateau on left**, coarse distribution peaks | **Max Pore Too Large** | Tighten start pressure to ~`70%` of Bubble Point pressure. |
| **Wet flow exceeds dry flow by > 5%** | **Stretching / Leak / Drift** | Reduce max pressure or use lower-$\gamma$ fluid; verify O-ring seal and dry sample before re-wetting. |
