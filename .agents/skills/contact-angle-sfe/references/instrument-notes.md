# Optical Contact Angle Goniometer — Practical Instrument Notes

> **Scope note:** The core workbench and SFE algorithms are brand-neutral. The practical tips below apply to common optical drop-shape analyzers (such as Kyowa Interface Science DropMaster / FAMAS systems) and are kept separate for lab-bench convenience.

## 1. Needle & Syringe Pairing
- **General aqueous liquids:** `22G` stainless steel or PTFE-coated needle (`~0.4 mm` ID) with lock-type glass syringe.
- **Low surface tension liquids (e.g., ethanol ~22.3 mN/m):** `18G` PTFE-coated needle (`~0.8 mm` ID) prevents liquid from creeping up a metal needle wall.
- **High-viscosity liquids (e.g., glycerol):** `18G` PTFE-coated (or `15G`, `1.4 mm` ID) for stable drop formation.
- **Hydrophobic surfaces ($\theta > 95^\circ$, e.g., PTFE) or rapid-spreading ($\theta < 20^\circ$):** `28G` PTFE-coated needle (`~0.1 mm` ID) aids clean drop detachment on hydrophobic surfaces and allows small drop volumes on spreading surfaces.
- **Dilute acids/alkalis, oils, pigments:** Use a disposable polypropylene (PP) syringe (never mix oil/grease syringes with aqueous probe syringes).

## 2. Sample Mounting & Fitting Quality
- Tape thin polymer membranes flat onto the stage with double-sided adhesive tape so baseline curvature does not distort $\theta$.
- Keep clear reflective margin around the drop (`≥ 2 mm` on illumination side, `≥ 20 mm` on camera side).
- When comparing Circle vs. Ellipse least-squares profile fits, check the pixel fit residual ($\varepsilon \approx 0.3$ pixels is typical for sharp images); prefer Circle fitting when residuals are comparable because it has fewer free parameters and lower variance.

## 3. Software & Hardware Checklist (Optical Goniometer Suites, e.g. FAMAS)
- **Power sequence:** Power ON motorized hardware **before** launching acquisition software, and exit software **before** powering OFF hardware (otherwise serial/COM port settings may reset to `"None"`).
- **OS settings:** Disable sleep/standby mode; use standard display font scaling and `≥ 16-bit` color depth so overlay markers align with captured images.
- **Data integrity:** Never open and overwrite proprietary saved measurement files in a spreadsheet program—export or copy tabular values instead.
- **Conditioning threshold:** Some goniometer SFE add-ins (such as FAMAS) automatically disable 3-component SFE calculations when standardized `det' <= 0.05`.
- **Verification:** Periodically verify optical pixel calibration and pendant drop fitting with standard glass calibration silhouettes (cleaned gently with ethanol wiper only).
