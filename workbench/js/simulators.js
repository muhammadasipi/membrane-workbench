/* ============================================================================
 * Membrane Distillation Characterisation and Performance Virtual Workbench — Lab Tools (Advisors, Simulators, Finder & Quiz)
 * Brand-neutral primary copy; equipment tips separated into Instrument Notes
 * ============================================================================ */
(function (global) {
  "use strict";
  const MW = (global.MW = global.MW || {});

  function initLabTools() {
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

    // ---- 1. Pre-Run Setup Advisors ----
    function updatePorometryAdvisor() {
      const dMax = Math.max(0.02, Number($("#wiz-dmax").value) || 1.5);
      const dMin = Math.min(dMax, Math.max(0.013, Number($("#wiz-dmin").value) || 0.1));
      const gamma = Number($("#wiz-fluid").value) || 16.0;
      const geom = $("#wiz-geom").value;
      const sf = 0.04 * gamma;
      const pBp = sf / dMax;
      const pStartRec = pBp * 0.7;
      const pMax = sf / dMin;
      const pInlet = Math.max(3.0, pMax + 1.0);

      let capability = "Standard benchtop unit (up to 7 bar)";
      if (pMax > 17.0) capability = "Ultra-high-pressure unit required (up to 35 bar)";
      else if (pMax > 6.94) capability = "High-pressure unit required (up to 17 bar)";
      if (pMax > 35.0) capability = "Exceeds 35 bar — switch to lower-γ wetting fluid";

      const holderMap = {
        flat_std: "Standard 25 mm cell (active Ø 20 mm, 3.14 cm²)",
        flat_high: "Small-area 18 mm cell (active Ø 13 mm, 1.33 cm²) to keep flow within sensor range",
        flat_low: "Large-area 37 mm or 47 mm cell (8.04 or 13.85 cm²) to boost low-permeability signal",
        flat_thick: "Deep thick-sample cell (for membranes/mats > 4 mm thick)",
        hollow: "External manifold with epoxy-potted acrylic tube holder (radial lumen-to-wall flow)",
        inplane: "In-plane / through-plane compression holder (isolates parallel vs. series layers)",
      };

      $("#wiz-poro-output").innerHTML = `
        <div class="wizard-row"><span>Expected Bubble Point (P<sub>bp</sub>)</span><strong>${pBp.toFixed(3)} bar (${(pBp * 14.5038).toFixed(1)} psi)</strong></div>
        <div class="wizard-row"><span>Optimal Start Pressure (70% P<sub>bp</sub>)</span><strong>${pStartRec.toFixed(3)} bar &rarr; Max Pore ~${(sf / pStartRec).toFixed(2)} &mu;m</strong></div>
        <div class="wizard-row"><span>Max Analysis Pressure (at D<sub>min</sub> = ${dMin} &mu;m)</span><strong>${pMax.toFixed(2)} bar (${(pMax * 14.5038).toFixed(0)} psi)</strong></div>
        <div class="wizard-row"><span>Min Inlet Gas Supply (P<sub>max</sub> + 1 bar, min 3 bar)</span><strong>${pInlet.toFixed(1)} bar (${(pInlet * 14.5038).toFixed(0)} psig)</strong></div>
        <div class="wizard-row"><span>Instrument Pressure Class</span><strong>${capability}</strong></div>
        <div class="wizard-row"><span>Recommended Sample Holder</span><strong>${holderMap[geom]}</strong></div>`;
    }

    function updateWcaAdvisor() {
      const method = $("#fw-method").value;
      const liq = $("#fw-liquid").value;
      const ca = $("#fw-ca").value;
      const solid = $("#fw-solid").value;

      let needle = "22G stainless steel or PTFE-coated (~0.4 mm ID)";
      let syringe = "Lock-type glass syringe (ultrasonic washable)";
      if (liq === "low_st") needle = "18G PTFE-coated needle (~0.8 mm ID) — prevents liquid creeping up metal wall";
      else if (liq === "viscous") needle = "18G PTFE-coated (~0.8 mm ID) or 15G (1.4 mm) for high viscosity";
      else if (liq === "acid") { syringe = "Disposable polypropylene (PP) syringe"; needle = "Chemically resistant disposable / PTFE needle"; }
      else if (liq === "oil") { syringe = "Disposable PP syringe (keep separate from water syringes)"; needle = "Disposable stainless needle"; }
      else if (ca === "high" || ca === "low") needle = "28G PTFE-coated needle (~0.1 mm ID) — easy detachment on hydrophobic / tiny drop on spreading surfaces";

      const isoMap = {
        sessile: "Use Circle least-squares fit (prefer over Ellipse when pixel residual ε ≈ 0.3 px). Standardize wait time (e.g. 1.0 s) on porous membranes.",
        pendant: "ISO 19403-3: Prefer full Young–Laplace profile fit over 5-point ds/de. Enter accurate Δρ (g/cm³).",
        extcont: "ISO 19403-6: Dispense/aspirate slowly (~10 µL/min, 3 µL base drop); average stable θ_a and θ_r plateaus across ≥ 3 fresh spots.",
        sliding: "ISO 19403-7: Tilt continuously from 0° reference using 5–50 µL drops; record sliding angle α at 1.0 mm displacement across ≥ 3 fresh spots.",
      };

      const solidTip = solid === "film"
        ? "Mount thin membrane flat with double-sided tape so baseline curvature does not skew θ."
        : solid === "rough"
        ? "Use Tangent method to inspect Left vs. Right asymmetry; roughness lowers θ if <90° and raises θ if >90°."
        : "Ensure level stage and clear illumination/camera reflection margins around the needle tip.";

      $("#wiz-famas-output").innerHTML = `
        <div class="wizard-row"><span>Recommended Needle</span><strong>${needle}</strong></div>
        <div class="wizard-row"><span>Recommended Syringe</span><strong>${syringe}</strong></div>
        <div class="wizard-row"><span>Method &amp; ISO 19403 Guidance</span><strong>${isoMap[method]}</strong></div>
        <div class="wizard-row"><span>Sample Mounting Tip</span><strong>${solidTip}</strong></div>`;
    }

    ["#wiz-dmax", "#wiz-dmin", "#wiz-fluid", "#wiz-geom"].forEach((id) => $(id).addEventListener("input", updatePorometryAdvisor));
    ["#fw-method", "#fw-liquid", "#fw-ca", "#fw-solid"].forEach((id) => $(id).addEventListener("change", updateWcaAdvisor));

    // ---- 2. Simulator 1: WCA, Wenzel Roughness & Sliding Tilt ----
    function renderDropSim() {
      const thY = Number($("#ca-theta").value);
      const rw = Number($("#ca-rough").value);
      const alpha = Number($("#ca-tilt").value);
      $("#ca-theta-val").textContent = `${thY}°`;
      $("#ca-rough-val").textContent = rw.toFixed(2);
      $("#ca-tilt-val").textContent = `${alpha}°`;

      const cosApp = Math.max(-0.985, Math.min(0.985, rw * Math.cos((thY * Math.PI) / 180)));
      const thApp = (Math.acos(cosApp) * 180) / Math.PI;
      const delta = Math.min(28, alpha * 0.65 * rw);
      const thA = Math.min(172, thApp + delta * 0.55);
      const thR = Math.max(8, thApp - delta * 0.45);
      const slidingThreshold = Math.max(8, 38 - (thApp - 90) * 0.25 + (rw - 1) * 20);
      const isSliding = alpha >= slidingThreshold;

      const w = 520, h = 230, cx = 260, cy = 152;
      const baseR = 54 * (1 - (thApp - 90) / 260);
      const apexH = Math.max(12, baseR * Math.tan(((thApp / 2) * Math.PI) / 180));
      const skew = Math.sin((alpha * Math.PI) / 180) * 26;
      const shiftX = isSliding ? 24 : skew * 0.25;
      const xL = cx - baseR + shiftX, xR = cx + baseR + shiftX;
      const c1x = xL + skew * 0.4 - (thApp > 90 ? (thApp - 90) * 0.45 : -10);
      const c2x = xR + skew * 1.1 + (thApp > 90 ? (thApp - 90) * 0.55 : -6);
      const topY = cy - Math.min(98, apexH);

      let roughPath = "";
      if (rw > 1.02) {
        const amp = (rw - 1) * 7;
        let d = `M 90 ${cy}`;
        for (let x = 96; x <= 430; x += 8) d += ` L ${x - 4} ${cy - amp} L ${x} ${cy}`;
        roughPath = `<path d="${d}" fill="none" stroke="#64748b" stroke-width="1.5"/>`;
      }

      $("#sim-drop-svg").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
        <g transform="rotate(${alpha} ${cx} ${cy})">
          <rect x="90" y="${cy}" width="340" height="22" rx="4" fill="#64748b" fill-opacity="0.35" stroke="currentColor" stroke-opacity="0.35"/>
          ${roughPath}
          <path d="M ${xL.toFixed(1)} ${cy} C ${c1x.toFixed(1)} ${(topY - 8).toFixed(1)}, ${c2x.toFixed(1)} ${(topY - 8).toFixed(1)}, ${xR.toFixed(1)} ${cy} Z"
                fill="#0284c7" fill-opacity="0.38" stroke="#0284c7" stroke-width="2.4"/>
          <text x="${(xL - 12).toFixed(1)}" y="${cy - 8}" text-anchor="end" font-size="11" font-weight="600" fill="#0d9488">θ_r ${thR.toFixed(0)}°</text>
          <text x="${(xR + 12).toFixed(1)}" y="${cy - 8}" text-anchor="start" font-size="11" font-weight="600" fill="#2563eb">θ_a ${thA.toFixed(0)}°</text>
          ${isSliding ? `<text x="${cx}" y="${topY - 12}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#dc2626">SLIDING! (α ≥ ${slidingThreshold.toFixed(0)}°)</text>` : ""}
        </g>
        <text x="18" y="22" font-size="11" fill="currentColor" opacity="0.75">Regime: ${thApp < 90 ? "Hydrophilic (θ < 90°)" : thApp > 140 ? "Superhydrophobic" : "Hydrophobic (θ ≥ 90°)"}</text>
      </svg>`;

      $("#sim-drop-readout").innerHTML = `
        <div class="mini-stat"><span>Wenzel Apparent &theta;*</span><strong>${thApp.toFixed(1)}&deg;</strong></div>
        <div class="mini-stat"><span>Advancing / Receding</span><strong>${thA.toFixed(1)}&deg; / ${thR.toFixed(1)}&deg;</strong></div>
        <div class="mini-stat"><span>Hysteresis &Delta;&theta;</span><strong>${(thA - thR).toFixed(1)}&deg;</strong></div>
        <div class="mini-stat"><span>State</span><strong>${isSliding ? "Sliding" : "Pinned"}</strong></div>`;
    }
    ["#ca-theta", "#ca-rough", "#ca-tilt"].forEach((id) => $(id).addEventListener("input", renderDropSim));

    // ---- 3. Simulator 2: Liquid Entry Pressure (LEP) Breakthrough ----
    let lepSimTimer = null;
    const LEP_MEMBRANES = {
      ptfe_040:    { label: "PTFE 0.40 µm",            dmax: 0.40, thetaBase: 136, B: 0.55, pinhole: false },
      pvdf_022:    { label: "PVDF 0.22 µm",            dmax: 0.22, thetaBase: 124, B: 0.55, pinhole: false },
      pvdf_045:    { label: "PVDF 0.45 µm",            dmax: 0.45, thetaBase: 122, B: 0.55, pinhole: false },
      pvdf_080:    { label: "PVDF 0.80 µm",            dmax: 0.80, thetaBase: 121, B: 0.55, pinhole: false },
      pvdf_100:    { label: "PVDF 1.0 µm",             dmax: 1.00, thetaBase: 120, B: 0.55, pinhole: false },
      pvdf_200:    { label: "PVDF 2.0 µm",             dmax: 2.00, thetaBase: 125, B: 0.50, pinhole: false },
      pvdf_300:    { label: "PVDF 3.0 µm",             dmax: 3.00, thetaBase: 125, B: 0.50, pinhole: false },
      pinhole:     { label: "PVDF 0.45 µm + Pinhole",  dmax: 0.45, thetaBase: 122, B: 0.55, pinhole: true },
      hydrophilic: { label: "Hydrophilic 0.45 µm",     dmax: 0.45, thetaBase: 75,  B: 0.55, pinhole: false },
    };
    const LEP_FEEDS = {
      water_20:   { label: "Water 20 °C",        gamma: 72.8, thetaDelta: 0 },
      water_60:   { label: "Water 60 °C",        gamma: 66.2, thetaDelta: -2 },
      water_80:   { label: "Water 80 °C",        gamma: 62.7, thetaDelta: -4 },
      brine_high: { label: "3.5M NaCl Brine",    gamma: 78.0, thetaDelta: 2 },
      surfactant: { label: "Surfactant Feed",    gamma: 42.0, thetaDelta: -28 },
      ethanol_20: { label: "20% Ethanol–Water",  gamma: 38.0, thetaDelta: -34 },
    };

    function fmtFlux(v) {
      if (v >= 1e6) return `${(v / 1e6).toFixed(1)}M`;
      if (v >= 1e3) return `${(v / 1e3).toFixed(1)}k`;
      return v.toFixed(0);
    }

    function renderLepSim() {
      const P = Number($("#lep-sim-p").value) || 0;
      const dmax = Number($("#lep-sim-dmax").value) || 0.40;
      const theta = Number($("#lep-sim-theta").value) || 136;
      const gamma = Number($("#lep-sim-gamma").value) || 72.8;
      const B = Number($("#lep-sim-b").value) || 0.55;
      const isPinhole = Boolean(LEP_MEMBRANES[$("#lep-sim-membrane").value]?.pinhole);
      const pores = [1.0, 0.88, 0.78, 0.70, 0.62, 0.54, 0.46].map((r, i) => ({
        d: isPinhole && i === 0 ? Math.max(1.8, dmax * 4.0) : dmax * r,
        isDefect: isPinhole && i === 0,
      }));

      $("#lep-sim-p-val").textContent = `${P.toFixed(2)} bar`;
      $("#lep-sim-dmax-val").textContent = `${dmax.toFixed(2)} µm`;
      $("#lep-sim-theta-val").textContent = `${theta.toFixed(0)}°`;
      $("#lep-sim-gamma-val").textContent = `${gamma.toFixed(1)} mN/m`;
      $("#lep-sim-b-val").textContent = B.toFixed(2);

      const cosT = Math.cos((theta * Math.PI) / 180);
      const isHydrophilic = cosT >= 0;
      const poreLeps = pores.map((p) => (isHydrophilic ? 0 : (-0.04 * B * gamma * cosT) / p.d));
      const effLep = Math.min(...poreLeps);
      const wetFlags = poreLeps.map((lp) => isHydrophilic || (P > 0 && P >= lp));
      const wetCount = wetFlags.filter(Boolean).length;

      const fluxAt = (pr) => pores.reduce((q, p, idx) => {
        const lp = poreLeps[idx];
        if (isHydrophilic) return q + 42 * Math.pow(p.d / 0.4, 4) * (pr + 0.08);
        if (pr >= lp && pr > 0) return q + 42 * Math.pow(p.d / 0.4, 4) * (pr - lp * 0.72);
        return q;
      }, 0);
      const curFlux = fluxAt(P);

      const w = 940, h = 268, memX = 30, memY = 98, memW = 405, memH = 76, waterTop = 44;
      const poreEls = pores.map((p, i) => {
        const cx = 66 + i * 55;
        const pw = Math.max(7, Math.min(38, 22 + 12 * Math.log10(Math.max(0.08, p.d))));
        const lp = poreLeps[i];
        const lpTxt = lp < 1 ? lp.toFixed(2) : lp.toFixed(1);
        const ratio = isHydrophilic ? 1 : Math.min(1, P / Math.max(lp, 0.01));
        if (wetFlags[i]) {
          const dropY1 = memY + memH + 14 + ((Math.round(P * 50) + i * 7) % 16);
          const dropY2 = memY + memH + 34 + ((Math.round(P * 50) + i * 11) % 14);
          return `<rect x="${(cx - pw / 2).toFixed(1)}" y="${memY}" width="${pw.toFixed(1)}" height="${memH}" fill="#0284c7" fill-opacity="0.78"/>
            <line x1="${cx}" y1="${memY + 4}" x2="${cx}" y2="${memY + memH + 8}" stroke="#ffffff" stroke-width="1.6" stroke-dasharray="4 3"/>
            <path d="M ${cx} ${dropY1} C ${cx + 5} ${dropY1 + 7}, ${cx + 4} ${dropY1 + 12}, ${cx} ${dropY1 + 12} C ${cx - 4} ${dropY1 + 12}, ${cx - 5} ${dropY1 + 7}, ${cx} ${dropY1} Z" fill="#0284c7"/>
            <circle cx="${cx}" cy="${dropY2}" r="2.8" fill="#0284c7" fill-opacity="0.7"/>
            <text x="${cx}" y="${memY + memH + 62}" text-anchor="middle" font-size="9.5" font-weight="${p.isDefect ? "700" : "500"}" fill="${p.isDefect ? "#dc2626" : "currentColor"}">${p.d.toFixed(2)}µm</text>
            <text x="${cx}" y="${memY + memH + 74}" text-anchor="middle" font-size="8.5" fill="#dc2626">${lpTxt}b</text>`;
        }
        const bulge = 3 + ratio * 22, xL = cx - pw / 2, xR = cx + pw / 2;
        return `<rect x="${xL.toFixed(1)}" y="${memY}" width="${pw.toFixed(1)}" height="${memH}" fill="#f8fafc" stroke="${p.isDefect ? "#dc2626" : "currentColor"}" stroke-opacity="0.25"/>
          <path d="M ${xL.toFixed(1)} ${memY} Q ${cx.toFixed(1)} ${(memY + bulge * 1.45).toFixed(1)}, ${xR.toFixed(1)} ${memY} Z" fill="#0284c7" fill-opacity="0.75"/>
          <path d="M ${xL.toFixed(1)} ${memY} Q ${cx.toFixed(1)} ${(memY + bulge * 1.45).toFixed(1)}, ${xR.toFixed(1)} ${memY}" fill="none" stroke="#0369a1" stroke-width="2"/>
          ${P > 0.05 ? `<line x1="${cx}" y1="${(memY + bulge + 18).toFixed(1)}" x2="${cx}" y2="${(memY + bulge + 6).toFixed(1)}" stroke="#0d9488" stroke-width="1.5"/>
          <polygon points="${cx - 3},${(memY + bulge + 9).toFixed(1)} ${cx + 3},${(memY + bulge + 9).toFixed(1)} ${cx},${(memY + bulge + 3).toFixed(1)}" fill="#0d9488"/>` : ""}
          <text x="${cx}" y="${memY + memH + 62}" text-anchor="middle" font-size="9.5" font-weight="${p.isDefect ? "700" : "500"}" fill="${p.isDefect ? "#dc2626" : "currentColor"}">${p.d.toFixed(2)}µm</text>
          <text x="${cx}" y="${memY + memH + 74}" text-anchor="middle" font-size="8.5" fill="currentColor" opacity="0.65">${lpTxt}b</text>`;
      }).join("");

      const gx0 = 515, gx1 = 912, gy0 = 36, gy1 = 216, pMaxPlot = 5.0;
      const maxFluxPlot = Math.max(60, fluxAt(pMaxPlot) * 1.08);
      const xT = (pr) => gx0 + (Math.min(pr, pMaxPlot) / pMaxPlot) * (gx1 - gx0);
      const yT = (fl) => gy1 - (Math.min(fl, maxFluxPlot) / maxFluxPlot) * (gy1 - gy0);
      let grid = "";
      for (let i = 0; i <= 5; i++) {
        grid += `<line x1="${xT(i).toFixed(1)}" y1="${gy0}" x2="${xT(i).toFixed(1)}" y2="${gy1}" stroke="currentColor" stroke-opacity="0.09"/>`;
        grid += `<text x="${xT(i).toFixed(1)}" y="${gy1 + 14}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">${i}.0</text>`;
      }
      for (let i = 0; i <= 4; i++) {
        const fv = (maxFluxPlot * i) / 4;
        grid += `<line x1="${gx0}" y1="${yT(fv).toFixed(1)}" x2="${gx1}" y2="${yT(fv).toFixed(1)}" stroke="currentColor" stroke-opacity="0.10"/>`;
        grid += `<text x="${gx0 - 6}" y="${(yT(fv) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${fmtFlux(fv)}</text>`;
      }
      const fullPts = [], livePts = [];
      for (let k = 0; k <= 100; k++) {
        const pr = (pMaxPlot * k) / 100, fl = fluxAt(pr);
        fullPts.push(`${xT(pr).toFixed(1)},${yT(fl).toFixed(1)}`);
        if (pr <= P + 0.01) livePts.push(`${xT(pr).toFixed(1)},${yT(fl).toFixed(1)}`);
      }
      const lepMarker = !isHydrophilic && effLep <= pMaxPlot
        ? `<line x1="${xT(effLep).toFixed(1)}" y1="${gy0}" x2="${xT(effLep).toFixed(1)}" y2="${gy1}" stroke="#dc2626" stroke-dasharray="4 3" stroke-width="1.5"/>
           <text x="${Math.min(gx1 - 65, xT(effLep) + 5).toFixed(1)}" y="${gy0 + 14}" font-size="10.5" font-weight="700" fill="#dc2626">LEP = ${effLep.toFixed(2)} bar</text>`
        : "";
      const headColor = wetCount > 0 ? "#dc2626" : "#0284c7";

      $("#sim-lep-svg").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
        <text x="${memX + memW / 2}" y="22" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">Hydrophobic Membrane Cross-Section (&Delta;P = ${P.toFixed(2)} bar)</text>
        <rect x="${memX}" y="${waterTop}" width="${memW}" height="${memY - waterTop}" rx="5" fill="#0284c7" fill-opacity="0.28" stroke="#0284c7" stroke-opacity="0.6"/>
        <text x="${memX + memW / 2}" y="${waterTop + 22}" text-anchor="middle" font-size="10.5" font-weight="600" fill="#0369a1">&#8595; Liquid Feed (&gamma;L = ${gamma.toFixed(1)} mN/m, &theta; = ${theta}°) &middot; &Delta;P = ${P.toFixed(2)} bar &#8595;</text>
        <rect x="${memX}" y="${memY}" width="${memW}" height="${memH}" rx="4" fill="#64748b" fill-opacity="0.38" stroke="currentColor" stroke-opacity="0.35"/>
        ${poreEls}
        <text x="${memX + memW / 2}" y="${h - 4}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">Pore throats &amp; entry thresholds (bar) &middot; Green arrows = capillary repulsion</text>
        <text x="${(gx0 + gx1) / 2}" y="22" text-anchor="middle" font-size="12" font-weight="700" fill="currentColor">Live LEP Breakthrough Curve (Flux vs. &Delta;P)</text>
        ${grid}<rect x="${gx0}" y="${gy0}" width="${gx1 - gx0}" height="${gy1 - gy0}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
        <polyline fill="none" stroke="#94a3b8" stroke-width="1.5" stroke-dasharray="4 3" points="${fullPts.join(" ")}"/>
        ${livePts.length > 1 ? `<polyline fill="none" stroke="${headColor}" stroke-width="2.6" points="${livePts.join(" ")}"/>` : ""}
        ${lepMarker}
        <circle cx="${xT(P).toFixed(1)}" cy="${yT(curFlux).toFixed(1)}" r="5.2" fill="${headColor}" stroke="#ffffff" stroke-width="1.3"/>
        <text x="${(gx0 + gx1) / 2}" y="${h - 14}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">Applied Hydrostatic Pressure &Delta;P (bar)</text>
        <text x="472" y="${(gy0 + gy1) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 472 ${(gy0 + gy1) / 2})">Liquid Permeate Flux (LMH)</text>
      </svg>`;

      const stateLabel = isHydrophilic ? "SPONTANEOUS WETTING (θ ≤ 90°)" : wetCount === 0 ? "DRY / SAFE (Non-Wetting)" : wetCount === pores.length ? "FULL PORE FLOODING" : `BREAKTHROUGH (${wetCount}/${pores.length} pores wet)`;
      $("#sim-lep-readout").innerHTML = `
        <div class="mini-stat"><span>Effective LEP Threshold</span><strong>${effLep.toFixed(2)} bar (${(effLep * 14.5038).toFixed(0)} psi)</strong></div>
        <div class="mini-stat"><span>Wetted Pores</span><strong>${wetCount} / ${pores.length}</strong></div>
        <div class="mini-stat"><span>Liquid Permeate Flux</span><strong>${curFlux >= 1000 ? fmtFlux(curFlux) : curFlux.toFixed(1)} LMH</strong></div>
        <div class="mini-stat"><span>Membrane Status</span><strong style="color:${wetCount > 0 ? "var(--danger)" : "var(--ok)"}">${stateLabel}</strong></div>`;
      $("#sim-lep-caption").textContent = isHydrophilic
        ? `Because θ = ${theta}° ≤ 90°, capillary forces pull water into the membrane spontaneously (LEP = 0 bar).`
        : wetCount === 0
        ? `At ΔP = ${P.toFixed(2)} bar (< LEP ${effLep.toFixed(2)} bar), convex menisci hold back water. Largest pore (${pores[0].d.toFixed(2)} µm) bulges deepest.`
        : `Breakthrough! Feed pressure (${P.toFixed(2)} bar) exceeded the largest pore's entry barrier (${effLep.toFixed(2)} bar), flooding ${wetCount}/${pores.length} pores.`;
    }

    function applyLepSelection({ updateMembrane, updateFeed }) {
      const mem = LEP_MEMBRANES[$("#lep-sim-membrane").value] || LEP_MEMBRANES.ptfe_040;
      const feed = LEP_FEEDS[$("#lep-sim-feed").value] || LEP_FEEDS.water_20;
      const effTheta = mem.thetaBase <= 90
        ? Math.min(89, Math.max(60, mem.thetaBase + Math.min(0, feed.thetaDelta)))
        : Math.min(155, Math.max(60, mem.thetaBase + feed.thetaDelta));
      if (updateMembrane) {
        $("#lep-sim-dmax").value = mem.dmax;
        $("#lep-sim-b").value = mem.B;
        $("#lep-sim-theta").value = effTheta;
      }
      if (updateFeed) {
        $("#lep-sim-gamma").value = feed.gamma;
        $("#lep-sim-theta").value = effTheta;
      }
      renderLepSim();
    }

    $("#lep-sim-membrane").addEventListener("change", () => applyLepSelection({ updateMembrane: true, updateFeed: false }));
    $("#lep-sim-feed").addEventListener("change", () => applyLepSelection({ updateMembrane: false, updateFeed: true }));
    ["#lep-sim-p", "#lep-sim-dmax", "#lep-sim-theta", "#lep-sim-gamma", "#lep-sim-b"].forEach((id) => $(id).addEventListener("input", renderLepSim));
    $("#lep-sim-play").addEventListener("click", () => {
      if (lepSimTimer) { clearInterval(lepSimTimer); lepSimTimer = null; $("#lep-sim-play").textContent = "▶ Ramp ΔP"; return; }
      $("#lep-sim-play").textContent = "❚❚ Pause";
      lepSimTimer = setInterval(() => {
        const inp = $("#lep-sim-p");
        let v = Number(inp.value) + 0.05;
        if (v > 5.0) v = 0;
        inp.value = v.toFixed(2);
        renderLepSim();
      }, 65);
    });
    $("#lep-sim-reset").addEventListener("click", () => {
      if (lepSimTimer) { clearInterval(lepSimTimer); lepSimTimer = null; $("#lep-sim-play").textContent = "▶ Ramp ΔP"; }
      $("#lep-sim-p").value = "0.00";
      renderLepSim();
    });

    // ---- 4. Simulator 3: Capillary Flow Porometry Sweep ----
    const SIM_PORES = {
      ideal: [1.45, 1.18, 1.05, 1.00, 0.96, 0.90, 0.82, 0.70, 0.56],
      pinhole: [4.20, 1.15, 1.02, 0.98, 0.94, 0.88, 0.80, 0.68, 0.55],
      narrow: [1.35, 1.12, 0.96, 0.85, 0.72, 0.60, 0.48, 0.36, 0.28],
    };
    let simTimer = null;
    function renderPorometerSim() {
      const P = Number($("#sim-pressure").value);
      const mode = $("#sim-mode").value;
      const pores = SIM_PORES[mode];
      const sf = 0.64;
      const curD = P > 0.005 ? sf / P : Infinity;
      $("#sim-p-label").textContent = `${P.toFixed(2)} bar`;
      $("#sim-d-label").textContent = Number.isFinite(curD) ? `D_throat = ${curD.toFixed(2)} µm` : "All pores liquid-filled";

      const w = 560, h = 250;
      const openCount = pores.filter((d) => P >= sf / d).length;
      const poreCols = pores.map((d, i) => {
        const cx = 36 + i * 25.5, pw = Math.max(4, Math.min(18, d * 8.5));
        const pOpen = sf / d, isOpen = P >= pOpen;
        const fillFrac = isOpen ? 0 : Math.max(0.15, 1 - (P / pOpen) * 0.7);
        const memTop = 84, memH = 88, liqH = memH * fillFrac;
        return `<rect x="${(cx - pw / 2).toFixed(1)}" y="${memTop}" width="${pw.toFixed(1)}" height="${memH}" fill="${isOpen ? "#e0f2fe" : "#dbeafe"}"/>
          ${!isOpen ? `<rect x="${(cx - pw / 2).toFixed(1)}" y="${(memTop + memH - liqH).toFixed(1)}" width="${pw.toFixed(1)}" height="${liqH.toFixed(1)}" fill="#0284c7" fill-opacity="0.82"/>`
          : `<line x1="${cx}" y1="${memTop - 16}" x2="${cx}" y2="${memTop + memH + 22}" stroke="#2563eb" stroke-width="1.6" stroke-dasharray="3 2"/>
             <polygon points="${cx - 3.5},${memTop + memH + 18} ${cx + 3.5},${memTop + memH + 18} ${cx},${memTop + memH + 25}" fill="#2563eb"/>`}
          <text x="${cx}" y="${memTop + memH + 38}" text-anchor="middle" font-size="8.5" fill="currentColor" opacity="0.7">${d.toFixed(1)}</text>`;
      }).join("");

      const x0 = 315, x1 = 542, y0 = 36, y1 = 205, pMaxPlot = mode === "narrow" ? 1.15 : 1.6;
      const dryAt = (pr) => 16 * pr;
      const wetAt = (pr) => {
        const tot = pores.reduce((s, d) => s + Math.pow(d, 4), 0);
        const opn = pores.reduce((s, d) => s + (pr >= sf / d ? Math.pow(d, 4) : 0), 0);
        return dryAt(pr) * (opn / tot);
      };
      const qMax = dryAt(pMaxPlot) * 1.08;
      const xT = (pr) => x0 + (Math.min(pr, pMaxPlot) / pMaxPlot) * (x1 - x0);
      const yT = (q) => y1 - (q / qMax) * (y1 - y0);
      const ptsDry = [], ptsHalf = [], ptsWet = [];
      for (let k = 0; k <= 64; k++) {
        const pr = (pMaxPlot * k) / 64;
        ptsDry.push(`${xT(pr).toFixed(1)},${yT(dryAt(pr)).toFixed(1)}`);
        ptsHalf.push(`${xT(pr).toFixed(1)},${yT(0.5 * dryAt(pr)).toFixed(1)}`);
        if (pr <= P + 0.005) ptsWet.push(`${xT(pr).toFixed(1)},${yT(wetAt(pr)).toFixed(1)}`);
      }
      $("#sim-poro-svg").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
        <text x="142" y="22" text-anchor="middle" font-size="11.5" font-weight="700" fill="currentColor">Gas Pressure P = ${P.toFixed(2)} bar (${openCount}/${pores.length} open)</text>
        <text x="142" y="54" text-anchor="middle" font-size="10" fill="#2563eb">&#8595; Dry Air / N₂ Supply &#8595;</text>
        <rect x="18" y="84" width="248" height="88" rx="6" fill="#64748b" fill-opacity="0.35" stroke="currentColor" stroke-opacity="0.35"/>
        ${poreCols}
        <text x="142" y="232" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">Throat diameters (µm) · Blue = Wetting liquid</text>
        <rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
        <polyline fill="none" stroke="#dc2626" stroke-width="1.8" points="${ptsDry.join(" ")}"/>
        <polyline fill="none" stroke="#94a3b8" stroke-width="1.4" stroke-dasharray="4 3" points="${ptsHalf.join(" ")}"/>
        ${ptsWet.length > 1 ? `<polyline fill="none" stroke="#2563eb" stroke-width="2.4" points="${ptsWet.join(" ")}"/>` : ""}
        <circle cx="${xT(Math.min(P, pMaxPlot)).toFixed(1)}" cy="${yT(wetAt(Math.min(P, pMaxPlot))).toFixed(1)}" r="4.5" fill="#0d9488"/>
        <text x="${(x0 + x1) / 2}" y="22" text-anchor="middle" font-size="11.5" font-weight="700" fill="currentColor">Live Wet vs. Dry Flow Curve</text>
        <text x="${(x0 + x1) / 2}" y="${y1 + 20}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.75">Pressure (0 – ${pMaxPlot.toFixed(2)} bar)</text>
      </svg>`;
      $("#sim-poro-caption").textContent = mode === "ideal"
        ? `At ${P.toFixed(2)} bar, ${openCount}/${pores.length} pores are open. Largest pore (1.45 µm) opens at 0.44 bar (Bubble Point).`
        : mode === "pinhole"
        ? `Pinhole defect (4.2 µm) causes an immediate early Bubble Point at 0.15 bar before the main 1.0 µm body opens.`
        : `End pressure stops at 1.15 bar before small pores (0.28–0.48 µm) open (Min Pore setting too large).`;
    }
    $("#sim-pressure").addEventListener("input", renderPorometerSim);
    $("#sim-mode").addEventListener("change", renderPorometerSim);
    $("#sim-play").addEventListener("click", () => {
      if (simTimer) { clearInterval(simTimer); simTimer = null; $("#sim-play").textContent = "▶ Sweep Pressure"; return; }
      $("#sim-play").textContent = "❚❚ Pause";
      simTimer = setInterval(() => {
        const inp = $("#sim-pressure");
        let v = Number(inp.value) + 0.02;
        if (v > 1.6) v = 0;
        inp.value = v.toFixed(2);
        renderPorometerSim();
      }, 60);
    });
    $("#sim-reset").addEventListener("click", () => {
      if (simTimer) { clearInterval(simTimer); simTimer = null; $("#sim-play").textContent = "▶ Sweep Pressure"; }
      $("#sim-pressure").value = "0.00";
      renderPorometerSim();
    });

    // ---- 5. Brand-Neutral & NDA-Free Troubleshooting Finder ----
    const TS_ITEMS = [
      { cat: "wca", title: "Droplet fails to detach cleanly from needle on hydrophobic membrane", fix: "Switch to a finer PTFE-coated needle (28G, ~0.1 mm ID) and minimize drop volume (1–2 µL) or advance stage smoothly." },
      { cat: "wca", title: "3-component SFE calculation unstable or ill-conditioned (low det')", fix: "Pair one purely dispersive liquid (Diiodomethane or 1-Bromonaphthalene) with two complementary polar liquids (Water + Formamide/Glycerol), or use a 2-component model (OWRK) if no H-bonding exists." },
      { cat: "wca", title: "High SFE Residual compared with contact-angle SD", fix: "Check whether probe liquids swell/dissolve the polymer, standardize measurement delay (e.g. 1 s), or verify smooth baseline taping." },
      { cat: "lep", title: "High replicate LEP scatter (CV > 15%) across membrane coupons", fix: "Inspect for localized pinholes, creases, or edge leakage around the O-ring. Test ≥ 3 fresh defect-free coupons with 30–60 s equilibration per step." },
      { cat: "lep", title: "Empirical Franken factor B < 0.30 (LEP much lower than predicted)", fix: "Re-run CFP starting at lower pressure to catch hidden pinholes, check for mechanical pore stretching under hydraulic load, or verify internal pore-wall chemistry vs. top coating." },
      { cat: "lep", title: "Empirical Franken factor B > 1.0 (measured LEP exceeds cylindrical limit)", fix: "Surface roughness on textured/electrospun membranes gives a Cassie–Baxter apparent angle θ* higher than the intrinsic pore-wall Young angle θ_Y, or re-entrant fiber curvature resists intrusion." },
      { cat: "cfp", title: "Wet curve rises immediately at first pressure point (Bubble Point missed)", fix: "Start pressure is too high (Max Pore setting too small) or there is an O-ring / hollow-fiber seal leak. Increase Max Pore setting (~2 × d_max_est from LEP) and inspect O-ring seating." },
      { cat: "cfp", title: "Wet curve never reaches 98% of dry flow at end of run", fix: "End pressure is too low (Min Pore setting too large) or inlet air pressure is below P_max + 1 bar. Lower Min Pore setting and verify gas supply pressure." },
      { cat: "cfp", title: "Wet flow exceeds dry flow / curves fail to converge", fix: "Sample may be stretching under high pressure, still holding trapped water (fluorinated fluid cannot displace trapped water—dry thoroughly first), or leaking at edges." },
    ];
    let tsCat = "all";
    function renderTroubleshooting() {
      const q = $("#ts-search").value.trim().toLowerCase();
      const filtered = TS_ITEMS.filter((it) => (tsCat === "all" || it.cat === tsCat) && (!q || it.title.toLowerCase().includes(q) || it.fix.toLowerCase().includes(q)));
      $("#ts-list").innerHTML = filtered.length
        ? filtered.map((it) => `
          <details class="ts-item">
            <summary><span class="ts-tag">${it.cat.toUpperCase()}</span>${it.title}</summary>
            <p>${it.fix}</p>
          </details>`).join("")
        : `<p class="hint">No matching troubleshooting items found.</p>`;
    }
    $$("#ts-filters .pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#ts-filters .pill").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        tsCat = btn.dataset.cat;
        renderTroubleshooting();
      });
    });
    $("#ts-search").addEventListener("input", renderTroubleshooting);

    // ---- 6. Brand-Neutral & NDA-Free 7-Question Quiz ----
    const QUIZ_DATA = [
      {
        q: "1. Why is the WCA → LEP → CFP characterization order preferred on membrane samples?",
        opts: [
          "WCA is non-destructive, LEP wets only breakthrough pores, and CFP floods all pores with low-surface-tension fluid",
          "CFP is completely dry and leaves no fluid in pores",
          "LEP requires fluorinated fluid first",
        ],
        ans: 0,
        exp: "Running non-destructive surface WCA first, then LEP, and finally CFP prevents residual wetting liquid from altering contact angles or LEP.",
      },
      {
        q: "2. Why is reverse pore-size estimation from WCA + LEP conservative for setting CFP start pressure?",
        opts: [
          "Roughness (Cassie–Baxter) or pinholes bias d_max_est upward, yielding a safely low CFP start pressure",
          "It always underestimates d_max so Bubble Point is skipped",
          "CFP ignores starting pressure",
        ],
        ans: 0,
        exp: "A larger d_max_est gives a lower starting gas pressure (P = SF / D), ensuring the porometer starts safely below the true Bubble Point.",
      },
      {
        q: "3. Using a fluorinated wetting fluid (Size Factor = 0.64 µm·bar), what inlet supply is required to probe down to 0.1 µm?",
        opts: ["3.0 bar", "6.4 bar", "7.4 bar (P_max + 1 bar)"],
        ans: 2,
        exp: "P_max = 0.64 / 0.1 = 6.4 bar, and regulated inlet supply should be at least 1 bar above P_max (7.4 bar).",
      },
      {
        q: "4. Which way must an asymmetric porous support plate face beneath a flat membrane in CFP?",
        opts: ["Large holes facing UP toward the sample", "Small holes facing UP", "Orientation does not affect flow"],
        ans: 0,
        exp: "Placing the large-hole / polished side upward toward the membrane minimizes flow obscuration and artificial pressure drop.",
      },
      {
        q: "5. How does automated Capillary Flow Porometry define Minimum Pore Size?",
        opts: ["Wet flow reaches 50% of dry flow", "Wet flow reaches 98% of dry flow", "Peak of second derivative of flow"],
        ans: 1,
        exp: "50% wet/dry defines Mean Flow Pore (MFP), 2nd derivative peak identifies Bubble Point, and 98% wet/dry defines Minimum Pore Size.",
      },
      {
        q: "6. In Franken's LEP equation (LEP = −4Bγ_L cosθ / d_max), which pore parameter governs first liquid breakthrough?",
        opts: ["Minimum pore size", "Mean Flow Pore (MFP)", "Maximum through-pore throat diameter (d_max)"],
        ans: 2,
        exp: "The largest through-pore throat has the lowest capillary entry barrier and therefore breaches first.",
      },
      {
        q: "7. If empirical Franken B exceeds 1.0 on a textured nanofiber membrane, what is the most likely physical cause?",
        opts: [
          "Apparent surface contact angle θ* (Cassie–Baxter) overestimates intrinsic pore-wall Young angle θ_Y",
          "The membrane has large pinhole defects",
          "Gas permeability was too high",
        ],
        ans: 0,
        exp: "Surface roughness inflates surface θ* relative to smooth pore walls (or re-entrant fibers add entry curvature), raising apparent B above 1.0.",
      },
    ];
    let quizAnswers = new Array(QUIZ_DATA.length).fill(null);
    function renderQuiz() {
      const score = quizAnswers.filter((a, i) => a === QUIZ_DATA[i].ans).length;
      $("#quiz-score").textContent = `${score} / ${QUIZ_DATA.length}`;
      $("#quiz-container").innerHTML = QUIZ_DATA.map((item, qi) => {
        const picked = quizAnswers[qi];
        return `<div class="quiz-q">
          <p>${item.q}</p>
          <div class="quiz-opts">${item.opts.map((opt, oi) => {
            let cls = "quiz-opt";
            if (picked !== null) cls += oi === item.ans ? " correct" : oi === picked ? " wrong" : "";
            return `<button type="button" class="${cls}" data-q="${qi}" data-o="${oi}">${opt}</button>`;
          }).join("")}</div>
          ${picked !== null ? `<div class="quiz-exp">${item.exp}</div>` : ""}
        </div>`;
      }).join("");
      $$("#quiz-container .quiz-opt").forEach((btn) => {
        btn.addEventListener("click", () => {
          quizAnswers[Number(btn.dataset.q)] = Number(btn.dataset.o);
          renderQuiz();
        });
      });
    }
    $("#quiz-reset").addEventListener("click", () => { quizAnswers.fill(null); renderQuiz(); });

    updatePorometryAdvisor();
    updateWcaAdvisor();
    renderDropSim();
    renderLepSim();
    renderPorometerSim();
    renderTroubleshooting();
    renderQuiz();
  }

  MW.simulators = { initLabTools };
})(window);
