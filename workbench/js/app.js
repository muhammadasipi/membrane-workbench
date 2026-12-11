/* ============================================================================
 * Membrane Distillation Characterisation and Performance Virtual Workbench — Main Application Orchestrator
 * Sequential Workflow: 01 WCA & SFE -> 02 LEP -> 03 Porometry -> 04 Correlation -> 05 Lab Tools
 * ============================================================================ */
(function (global) {
  "use strict";
  const MW = (global.MW = global.MW || {});
  const M = MW.math;
  const C = MW.charts;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const STORAGE_KEY = "mw_workbench_state_v2";
  const OVERLAY_COLORS = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#dc2626"];

  // ---- 1. Theme & Accessible Tablist ----
  const themeStates = ["auto", "light", "dark"];
  let themeIdx = 0;
  function applyTheme(mode) {
    const root = document.documentElement;
    if (mode === "auto") {
      root.removeAttribute("data-theme");
      $("#theme-icon").textContent = "◐";
      $("#theme-label").textContent = "Auto Theme";
    } else if (mode === "light") {
      root.setAttribute("data-theme", "light");
      $("#theme-icon").textContent = "☀";
      $("#theme-label").textContent = "Light";
    } else {
      root.setAttribute("data-theme", "dark");
      $("#theme-icon").textContent = "☾";
      $("#theme-label").textContent = "Dark";
    }
  }
  $("#theme-toggle").addEventListener("click", () => {
    themeIdx = (themeIdx + 1) % themeStates.length;
    applyTheme(themeStates[themeIdx]);
  });

  const tabs = $$('[role="tab"]');
  const panels = $$('[role="tabpanel"]');
  function selectTab(targetTab, shouldFocus = false) {
    tabs.forEach((t) => {
      const active = t === targetTab;
      t.setAttribute("aria-selected", String(active));
      t.tabIndex = active ? 0 : -1;
    });
    panels.forEach((p) => {
      if (p.id === targetTab.dataset.panel) p.hidden = false;
      else p.setAttribute("hidden", "until-found");
    });
    targetTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (targetTab.dataset.panel === "panel-tools") {
      ["#wgmd-iframe", "#espin-iframe"].forEach((sel) => {
        const frm = $(sel);
        if (frm && !frm.getAttribute("src") && frm.dataset.src) {
          frm.setAttribute("src", frm.dataset.src);
        }
      });
    }
    if (shouldFocus) targetTab.focus();
  }
  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => selectTab(tab, false));
    tab.addEventListener("keydown", (e) => {
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) { e.preventDefault(); selectTab(next, true); }
    });
  });
  panels.forEach((p) => p.addEventListener("beforematch", () => {
    const t = tabs.find((x) => x.dataset.panel === p.id);
    if (t) selectTab(t, false);
  }));

  // ---- 2. Shared Active Sample State & Persistence ----
  const DEFAULT_COHORT = [
    { sample: "PTFE-0.22 (Stretched)", dmax: 0.28, mfp: 0.21, theta: 138.0, sfe: 18.4, perm: 3.8, lepExp: 4.25, lepSd: 0.14 },
    { sample: "PTFE-0.45 (Stretched)", dmax: 0.56, mfp: 0.43, theta: 136.0, sfe: 19.1, perm: 9.4, lepExp: 2.15, lepSd: 0.08 },
    { sample: "PVDF-NIPS-A (Flat)", dmax: 0.42, mfp: 0.29, theta: 118.0, sfe: 28.5, perm: 5.2, lepExp: 1.85, lepSd: 0.09 },
    { sample: "PVDF-Fluorosilane", dmax: 0.44, mfp: 0.31, theta: 144.0, sfe: 14.2, perm: 5.5, lepExp: 3.15, lepSd: 0.11 },
    { sample: "PP-HollowFiber", dmax: 0.35, mfp: 0.22, theta: 122.0, sfe: 26.8, perm: 4.1, lepExp: 2.55, lepSd: 0.10 },
    { sample: "Electrospun-PVDF", dmax: 0.92, mfp: 0.65, theta: 134.0, sfe: 21.0, perm: 16.8, lepExp: 1.18, lepSd: 0.06 },
  ];

  const SFE_PRESETS = {
    pvdf_hydro: { water: [122.0, 2.2], diiodo: [72.0, 1.5], form: [94.0, 2.0], eg: [88.0, 1.8] },
    ptfe: { water: [136.0, 2.0], diiodo: [84.0, 1.8], form: [106.0, 2.0], eg: [98.0, 1.8] },
    pp_sep: { water: [108.0, 2.5], diiodo: [62.0, 1.6], form: [82.0, 2.0], eg: [75.0, 1.8] },
    plasma: { water: [42.0, 1.8], diiodo: [36.0, 1.4], form: [28.0, 1.5], eg: [24.0, 1.5] },
  };

  let state = {
    activeSampleId: "PVDF-NIPS-01",
    wca: { theta: 122.0, thetaSd: 2.2, gammaFeed: 72.74, sfeTotal: 22.8, sfeSd: 1.5 },
    lep: { reps: [1.82, 1.91, 1.86], unit: "bar", meanBar: 1.86, sdBar: 0.045, dmaxEst: 0.43, cfpStart: 1.0, cfpEnd: 0.06 },
    cfp: { dmax: null, mfp: null, dmin: null, gasPerm: null },
    cohort: DEFAULT_COHORT.map((s) => ({ ...s })),
  };

  function loadPersisted() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.activeSampleId) state.activeSampleId = saved.activeSampleId;
      if (Array.isArray(saved.cohort) && saved.cohort.length >= 2) state.cohort = saved.cohort;
      if (Array.isArray(saved.lepReps) && saved.lepReps.length >= 1) state.lep.reps = saved.lepReps;
    } catch { /* ignore storage errors */ }
  }

  function savePersisted() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        activeSampleId: state.activeSampleId,
        cohort: state.cohort,
        lepReps: state.lep.reps,
      }));
    } catch { /* ignore */ }
  }

  function refreshActiveBanner() {
    $("#active-sample-id").value = state.activeSampleId;
    $("#badge-wca").textContent = `WCA: ${state.wca.theta.toFixed(1)}±${state.wca.thetaSd.toFixed(1)}° · SFE ${state.wca.sfeTotal.toFixed(1)}`;
    $("#badge-lep").textContent = `LEP: ${state.lep.meanBar.toFixed(2)}±${state.lep.sdBar.toFixed(2)} bar (d_est ${state.lep.dmaxEst ? state.lep.dmaxEst.toFixed(2) : "—"} µm)`;
    $("#badge-cfp").textContent = state.cfp.dmax
      ? `CFP: d_max ${state.cfp.dmax.toFixed(3)} · MFP ${state.cfp.mfp ? state.cfp.mfp.toFixed(3) : "—"} µm`
      : "CFP: awaiting curve";
  }

  $("#active-sample-id").addEventListener("input", (e) => {
    state.activeSampleId = e.target.value.trim() || "Membrane-01";
    savePersisted();
  });

  // ---- 3. TAB 01: WCA & SFE STUDIO ----
  let probeEntries = [];
  let lastSfeResult = null;
  const modeForTheory = (th) => (th === "kitazaki_hata" ? "kh" : th === "acid_base" ? "ab" : "2c");

  function loadSfePreset() {
    const th = $("#sfe-theory").value;
    const mat = SFE_PRESETS[$("#sfe-preset").value];
    if (th === "kitazaki_hata") {
      probeEntries = [
        { id: "water_kh", theta: mat.water[0], sd: mat.water[1] },
        { id: "diiodomethane_kh", theta: mat.diiodo[0], sd: mat.diiodo[1] },
        { id: "formamide_kh", theta: mat.form[0], sd: mat.form[1] },
      ];
    } else if (th === "acid_base") {
      probeEntries = [
        { id: "water_ab", theta: mat.water[0], sd: mat.water[1] },
        { id: "diiodomethane_ab", theta: mat.diiodo[0], sd: mat.diiodo[1] },
        { id: "formamide_ab", theta: mat.form[0], sd: mat.form[1] },
      ];
    } else if (th === "wu") {
      probeEntries = [
        { id: "water_wu", theta: mat.water[0], sd: mat.water[1] },
        { id: "diiodomethane_wu", theta: mat.diiodo[0], sd: mat.diiodo[1] },
      ];
    } else if (th === "zisman") {
      probeEntries = [
        { id: "water_ow", theta: mat.water[0], sd: mat.water[1] },
        { id: "formamide_kaelble", theta: mat.form[0], sd: mat.form[1] },
        { id: "diiodomethane_ow", theta: mat.diiodo[0], sd: mat.diiodo[1] },
        { id: "ethylene_glycol_mw", theta: mat.eg[0], sd: mat.eg[1] },
      ];
    } else {
      probeEntries = [
        { id: "water_ow", theta: mat.water[0], sd: mat.water[1] },
        { id: "diiodomethane_ow", theta: mat.diiodo[0], sd: mat.diiodo[1] },
        { id: "formamide_kaelble", theta: mat.form[0], sd: mat.form[1] },
      ];
    }
    renderProbeRows();
    computeSfe();
  }

  function renderProbeRows() {
    const mode = modeForTheory($("#sfe-theory").value);
    const options = Object.entries(M.PROBE_DB)
      .filter(([, v]) => v.mode === mode)
      .map(([k, v]) => `<option value="${k}">${v.name} (${v.total})</option>`)
      .join("");
    const host = $("#probe-rows");
    host.innerHTML = probeEntries.map((e, idx) => `
      <div class="probe-row-sd">
        <select data-idx="${idx}" class="probe-sel" aria-label="Probe liquid ${idx + 1}">${options}</select>
        <input type="number" data-idx="${idx}" class="probe-th" value="${e.theta}" step="0.5" min="0.1" max="179.9" aria-label="Contact angle ${idx + 1}">
        <input type="number" data-idx="${idx}" class="probe-sd" value="${e.sd}" step="0.1" min="0" max="25" aria-label="SD ${idx + 1}" title="Standard deviation ± °">
        <button type="button" data-idx="${idx}" class="probe-del" title="Remove liquid">&times;</button>
      </div>
    `).join("");
    $$(".probe-sel", host).forEach((s, i) => {
      s.value = probeEntries[i].id;
      s.addEventListener("change", (ev) => { probeEntries[i].id = ev.target.value; computeSfe(); });
    });
    $$(".probe-th", host).forEach((inp, i) => inp.addEventListener("input", (ev) => { probeEntries[i].theta = Number(ev.target.value) || 0.1; computeSfe(); }));
    $$(".probe-sd", host).forEach((inp, i) => inp.addEventListener("input", (ev) => { probeEntries[i].sd = Math.max(0, Number(ev.target.value) || 0); computeSfe(); }));
    $$(".probe-del", host).forEach((btn, i) => btn.addEventListener("click", () => {
      if (probeEntries.length <= 2) return;
      probeEntries.splice(i, 1);
      renderProbeRows();
      computeSfe();
    }));
  }

  function computeSfe() {
    const th = $("#sfe-theory").value;
    const pairs = probeEntries.map((e) => ({ liq: M.PROBE_DB[e.id], theta: e.theta, sd: e.sd })).filter((p) => p.liq);
    const warnings = [];
    if ((th === "kitazaki_hata" || th === "acid_base") && pairs.length < 3) {
      warnings.push({ cls: "diag-err", txt: `${th} requires at least 3 probe liquids.` });
    } else if (pairs.length < 2) {
      warnings.push({ cls: "diag-err", txt: "Need at least 2 probe liquids." });
    }
    if (warnings.length) {
      $("#sfe-warnings").innerHTML = warnings.map((w) => `<div class="diag-banner ${w.cls}">${w.txt}</div>`).join("");
      return;
    }

    const res = M.computeSfeWithUncertainty(th, pairs);
    lastSfeResult = res;
    const fmtSd = (k) => (res.sds[k] !== undefined ? ` &plusmn; ${res.sds[k].toFixed(2)}` : "");
    let kpis = [], bars = [];

    if (th === "owrk" || th === "owens_wendt") {
      const lbl2 = th === "owens_wendt" ? "&gamma;<sub>S</sub><sup>h</sup>" : "&gamma;<sub>S</sub><sup>p</sup>";
      if (res.detP <= 0.1) warnings.push({ cls: "diag-warn", txt: `Low det' (${res.detP.toFixed(3)}): pair one polar + one dispersive liquid.` });
      kpis = [
        { l: "Total SFE (&gamma;<sub>S</sub>)", v: `${res.comps.total.toFixed(2)}${fmtSd("total")} mJ/m²`, s: `${th.toUpperCase()} · MC uncertainty`, accent: true },
        { l: "Dispersive (&gamma;<sub>S</sub><sup>d</sup>)", v: `${res.comps.gd.toFixed(2)}${fmtSd("gd")} mJ/m²`, s: `${res.comps.total > 0 ? ((100 * res.comps.gd) / res.comps.total).toFixed(0) : 0}% of total` },
        { l: `Polar (${lbl2})`, v: `${res.comps.gp.toFixed(2)}${fmtSd("gp")} mJ/m²`, s: `${res.comps.total > 0 ? ((100 * res.comps.gp) / res.comps.total).toFixed(0) : 0}% of total` },
        { l: "det' &amp; Residual", v: `${res.detP.toFixed(3)}`, s: `Resid: ${res.resid.toFixed(3)} mJ/m²` },
      ];
      bars = [
        { label: "Dispersive (γd)", val: res.comps.gd, sd: res.sds.gd || 0, color: "#2563eb" },
        { label: th === "owens_wendt" ? "H-bond (γh)" : "Polar (γp)", val: res.comps.gp, sd: res.sds.gp || 0, color: "#0d9488" },
        { label: "Total SFE (γS)", val: res.comps.total, sd: res.sds.total || 0, color: "#64748b" },
      ];
      renderOwrkPlot(pairs, res.sqrt[0], res.sqrt[1]);
    } else if (th === "wu") {
      const l1 = pairs[0].liq, l2 = pairs[1].liq;
      const inL1 = (l) => l.g1 >= 16 && l.g1 <= 36 && l.g2 >= 38 && l.g2 <= 58;
      const inL2 = (l) => l.g1 >= 36 && l.g1 <= 100 && l.g2 >= 0 && l.g2 <= 12;
      if (!((inL1(l1) && inL2(l2)) || (inL1(l2) && inL2(l1)))) {
        warnings.push({ cls: "diag-warn", txt: "Wu liquid-range warning: pair Water-like polar liquid with Diiodomethane-like dispersive liquid." });
      }
      kpis = [
        { l: "Total SFE (Wu)", v: `${res.comps.total.toFixed(2)}${fmtSd("total")} mJ/m²`, s: "Harmonic mean", accent: true },
        { l: "Dispersive (&gamma;<sub>S</sub><sup>d</sup>)", v: `${res.comps.gd.toFixed(2)}${fmtSd("gd")} mJ/m²`, s: "Non-polar" },
        { l: "Polar (&gamma;<sub>S</sub><sup>p</sup>)", v: `${res.comps.gp.toFixed(2)}${fmtSd("gp")} mJ/m²`, s: "Polar" },
        { l: "Residual", v: `${res.resid.toFixed(3)} mJ/m²`, s: "det' N/A for Wu" },
      ];
      bars = [
        { label: "Dispersive (γd)", val: res.comps.gd, sd: res.sds.gd || 0, color: "#2563eb" },
        { label: "Polar (γp)", val: res.comps.gp, sd: res.sds.gp || 0, color: "#0d9488" },
        { label: "Total SFE (γS)", val: res.comps.total, sd: res.sds.total || 0, color: "#64748b" },
      ];
      renderOwrkPlot(pairs, res.sqrt[0], res.sqrt[1]);
    } else if (th === "kitazaki_hata") {
      if (res.detP <= 0.05) warnings.push({ cls: "diag-err", txt: `Ill-conditioned 3-component matrix (det' = ${res.detP.toFixed(4)} ≤ 0.05). Choose more distinct probe liquids.` });
      kpis = [
        { l: "Total SFE (Kitazaki–Hata)", v: `${res.comps.total.toFixed(2)}${fmtSd("total")} mJ/m²`, s: "3-component", accent: true },
        { l: "Dispersive (&gamma;<sup>d</sup>)", v: `${res.comps.gd.toFixed(2)}${fmtSd("gd")} mJ/m²`, s: "Dispersion" },
        { l: "Polar &gamma;<sup>p</sup> / H-bond &gamma;<sup>h</sup>", v: `${res.comps.gp.toFixed(1)} / ${res.comps.gh.toFixed(1)}`, s: "mJ/m²" },
        { l: "det' &amp; Residual", v: `${res.detP.toFixed(4)}`, s: `Resid: ${res.resid.toFixed(3)} mJ/m²` },
      ];
      bars = [
        { label: "Dispersive (γd)", val: res.comps.gd, sd: res.sds.gd || 0, color: "#2563eb" },
        { label: "Polar (γp)", val: res.comps.gp, sd: res.sds.gp || 0, color: "#0d9488" },
        { label: "H-Bond (γh)", val: res.comps.gh, sd: res.sds.gh || 0, color: "#7c3aed" },
        { label: "Total SFE (γS)", val: res.comps.total, sd: res.sds.total || 0, color: "#64748b" },
      ];
      renderZismanPlot(pairs, null, null, null);
    } else if (th === "acid_base") {
      if (res.detP <= 0.05) warnings.push({ cls: "diag-err", txt: `Ill-conditioned Acid–Base matrix (det' = ${res.detP.toFixed(4)} ≤ 0.05).` });
      kpis = [
        { l: "Total SFE (vOCG)", v: `${res.comps.total.toFixed(2)}${fmtSd("total")} mJ/m²`, s: "LW + AB", accent: true },
        { l: "Lifshitz–vdW (&gamma;<sup>LW</sup>)", v: `${res.comps.glw.toFixed(2)}${fmtSd("glw")} mJ/m²`, s: "Apolar" },
        { l: "Acid &gamma;<sup>+</sup> / Base &gamma;<sup>&minus;</sup>", v: `${res.comps.gPlus.toFixed(2)} / ${res.comps.gMinus.toFixed(2)}`, s: `&gamma;<sup>AB</sup> = ${res.comps.gAb.toFixed(2)}` },
        { l: "det' &amp; Residual", v: `${res.detP.toFixed(4)}`, s: `Resid: ${res.resid.toFixed(3)} mJ/m²` },
      ];
      bars = [
        { label: "Lifshitz–vdW (γLW)", val: res.comps.glw, sd: res.sds.glw || 0, color: "#2563eb" },
        { label: "Lewis Acid (γ+)", val: res.comps.gPlus, sd: res.sds.gPlus || 0, color: "#d97706" },
        { label: "Lewis Base (γ−)", val: res.comps.gMinus, sd: res.sds.gMinus || 0, color: "#0d9488" },
        { label: "Acid–Base (γAB)", val: res.comps.gAb, sd: res.sds.gAb || 0, color: "#7c3aed" },
        { label: "Total SFE (γS)", val: res.comps.total, sd: res.sds.total || 0, color: "#64748b" },
      ];
      renderZismanPlot(pairs, null, null, null);
    } else {
      kpis = [
        { l: "Critical SFE (&gamma;<sub>c</sub>)", v: `${res.comps.gc.toFixed(2)} mN/m`, s: "Zisman cosθ = 1", accent: true },
        { l: "Linear Fit R²", v: `${res.r2.toFixed(4)}`, s: `${pairs.length} liquids` },
        { l: "Slope", v: `${res.slope.toFixed(4)}`, s: "d(cosθ)/dγL" },
        { l: "Intercept", v: `${res.intercept.toFixed(3)}`, s: "at γL = 0" },
      ];
      bars = [{ label: "Critical ST (γc)", val: res.comps.gc, sd: 0, color: "#0d9488" }];
      renderZismanPlot(pairs, res.slope, res.intercept, res.comps.gc);
    }

    if (res.sds.total && res.resid > res.sds.total * 2.5 && res.resid > 1.0) {
      warnings.push({ cls: "diag-warn", txt: `Residual (${res.resid.toFixed(2)} mJ/m²) exceeds propagated SFE SD (${res.sds.total.toFixed(2)} mJ/m²): check probe-liquid compatibility or model choice.` });
    }
    if (!warnings.length) {
      warnings.push({ cls: "diag-ok", txt: "Matrix conditioning & uncertainty propagation valid. Ready to hand off θ ± SD and SFE to Stage 2 (LEP)." });
    }

    $("#sfe-kpis").innerHTML = kpis.map((k) => `
      <div class="kpi-card ${k.accent ? "kpi-accent" : ""}">
        <span class="kpi-label">${k.l}</span>
        <strong class="kpi-value">${k.v}</strong>
        <span class="kpi-sub">${k.s}</span>
      </div>`).join("");
    $("#sfe-warnings").innerHTML = warnings.map((w) => `<div class="diag-banner ${w.cls}">${w.txt}</div>`).join("");

    // Bar chart with ± SD whiskers
    const w = 520, rowH = 38, padL = 135, padR = 88, padT = 16;
    const h = Math.max(150, padT + bars.length * rowH + 14);
    const maxV = Math.max(...bars.map((b) => b.val + (b.sd || 0)), 10) * 1.12;
    const rows = bars.map((b, i) => {
      const y = padT + i * rowH, bw = (b.val / maxV) * (w - padL - padR);
      const sdPx = ((b.sd || 0) / maxV) * (w - padL - padR);
      const whisker = b.sd > 0.01
        ? `<line x1="${Math.max(padL, padL + bw - sdPx).toFixed(1)}" y1="${y + 14}" x2="${(padL + bw + sdPx).toFixed(1)}" y2="${y + 14}" stroke="currentColor" stroke-width="1.5"/>
           <line x1="${(padL + bw + sdPx).toFixed(1)}" y1="${y + 10}" x2="${(padL + bw + sdPx).toFixed(1)}" y2="${y + 18}" stroke="currentColor" stroke-width="1.5"/>` : "";
      const tip = `${b.label}: ${b.val.toFixed(2)}${b.sd > 0 ? ` ± ${b.sd.toFixed(2)}` : ""} mJ/m²`;
      return `<text x="${padL - 10}" y="${y + 18}" text-anchor="end" font-size="11.5" fill="currentColor" opacity="0.85">${b.label}</text>
        <rect x="${padL}" y="${y + 4}" width="${w - padL - padR}" height="20" rx="5" fill="currentColor" fill-opacity="0.08"/>
        <rect x="${padL}" y="${y + 4}" width="${Math.max(2, bw).toFixed(1)}" height="20" rx="5" fill="${b.color}" data-tip="${tip}"/>
        ${whisker}
        <text x="${(padL + bw + sdPx + 7).toFixed(1)}" y="${y + 18}" font-size="11" font-weight="700" fill="currentColor">${b.val.toFixed(1)}${b.sd > 0 ? `±${b.sd.toFixed(1)}` : ""}</text>`;
    }).join("");
    C.renderSvg($("#sfe-bar-chart"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${rows}</svg>`);

    // Update shared Stage 1 state using water entry (or first entry)
    const waterEntry = probeEntries.find((p) => p.id.startsWith("water")) || probeEntries[0];
    if (waterEntry) {
      state.wca.theta = waterEntry.theta;
      state.wca.thetaSd = waterEntry.sd || 0;
    }
    state.wca.sfeTotal = res.comps.total;
    state.wca.sfeSd = res.sds.total || 0;
    refreshActiveBanner();
  }

  function renderOwrkPlot(pairs, sqrtGd, sqrtGp) {
    $("#sfe-plot-title").textContent = "OWRK Linearization Plot";
    $("#sfe-plot-sub").innerHTML = "Y = &gamma;<sub>L</sub>(1+cos&theta;)/2&radic;&gamma;<sub>L</sub><sup>d</sup> vs. X = &radic;(&gamma;<sub>L</sub><sup>p</sup>/&gamma;<sub>L</sub><sup>d</sup>)";
    const pts = pairs.map((p) => ({
      x: Math.sqrt(p.liq.g2 / Math.max(p.liq.g1, 1e-6)),
      y: (p.liq.total * (1 + Math.cos((p.theta * Math.PI) / 180))) / (2 * Math.sqrt(Math.max(p.liq.g1, 1e-6))),
      name: p.liq.name.split(" ")[0],
      theta: p.theta,
    }));
    const xMax = Math.max(...pts.map((p) => p.x), 1.6) * 1.15;
    const yMax = Math.max(...pts.map((p) => p.y), sqrtGd + sqrtGp * xMax, 5) * 1.15;
    const w = 520, h = 230, pL = 52, pR = 24, pT = 20, pB = 40;
    const xT = (v) => pL + (v / xMax) * (w - pL - pR);
    const yT = (v) => h - pB - (v / yMax) * (h - pT - pB);
    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const xv = (xMax * i) / 4, yv = (yMax * i) / 4;
      grid += `<line x1="${pL}" y1="${yT(yv).toFixed(1)}" x2="${w - pR}" y2="${yT(yv).toFixed(1)}" stroke="currentColor" stroke-opacity="0.10"/>`;
      grid += `<text x="${pL - 6}" y="${(yT(yv) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${yv.toFixed(1)}</text>`;
      grid += `<text x="${xT(xv).toFixed(1)}" y="${h - pB + 14}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">${xv.toFixed(2)}</text>`;
    }
    const lineSvg = `<line x1="${xT(0).toFixed(1)}" y1="${yT(sqrtGd).toFixed(1)}" x2="${xT(xMax).toFixed(1)}" y2="${yT(sqrtGd + sqrtGp * xMax).toFixed(1)}" stroke="#0d9488" stroke-width="2" stroke-dasharray="5 3"/>`;
    const dots = pts.map((p, idx) => {
      const dy = idx % 2 === 0 ? -10 : 16, anchor = p.x > xMax * 0.72 ? "end" : "start", dx = anchor === "end" ? -6 : 6;
      return `<circle cx="${xT(p.x).toFixed(1)}" cy="${yT(p.y).toFixed(1)}" r="5" fill="#2563eb" data-tip="${p.name}: θ=${p.theta}°"/>
              <text x="${(xT(p.x) + dx).toFixed(1)}" y="${(yT(p.y) + dy).toFixed(1)}" text-anchor="${anchor}" font-size="10" fill="currentColor">${p.name}</text>`;
    }).join("");
    C.renderSvg($("#sfe-reg-chart"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
      ${grid}<rect x="${pL}" y="${pT}" width="${w - pL - pR}" height="${h - pT - pB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      ${lineSvg}${dots}
      <text x="${(pL + w - pR) / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">√(γLp / γLd)</text>
      <text x="14" y="${(pT + h - pB) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 14 ${(pT + h - pB) / 2})">γL(1+cosθ) / 2√γLd</text>
    </svg>`);
  }

  function renderZismanPlot(pairs, slope, intercept, gc) {
    $("#sfe-plot-title").textContent = slope !== null ? "Zisman Critical Surface Tension Plot" : "cos(θ) vs. Probe Liquid Surface Tension";
    $("#sfe-plot-sub").textContent = slope !== null ? `Extrapolated γc = ${gc.toFixed(2)} mN/m` : "Probe wetting spectrum";
    const w = 520, h = 230, pL = 52, pR = 24, pT = 20, pB = 40;
    const xT = (v) => pL + ((v - 15) / 65) * (w - pL - pR);
    const yT = (v) => h - pB - ((v + 0.8) / 1.9) * (h - pT - pB);
    let grid = "";
    for (let v of [-0.5, 0.0, 0.5, 1.0]) {
      grid += `<line x1="${pL}" y1="${yT(v).toFixed(1)}" x2="${w - pR}" y2="${yT(v).toFixed(1)}" stroke="currentColor" stroke-opacity="0.10"/>`;
      grid += `<text x="${pL - 6}" y="${(yT(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${v.toFixed(1)}</text>`;
    }
    const fitLine = slope !== null ? `<line x1="${xT(15).toFixed(1)}" y1="${yT(slope * 15 + intercept).toFixed(1)}" x2="${xT(80).toFixed(1)}" y2="${yT(slope * 80 + intercept).toFixed(1)}" stroke="#0d9488" stroke-width="2"/>` : "";
    const dots = pairs.map((p) => {
      const cy = Math.cos((p.theta * Math.PI) / 180);
      return `<circle cx="${xT(p.liq.total).toFixed(1)}" cy="${yT(cy).toFixed(1)}" r="5" fill="#2563eb" data-tip="${p.liq.name}: γL=${p.liq.total}, θ=${p.theta}°"/>
              <text x="${(xT(p.liq.total) + 6).toFixed(1)}" y="${(yT(cy) - 5).toFixed(1)}" font-size="10" fill="currentColor">${p.liq.name.split(" ")[0]}</text>`;
    }).join("");
    C.renderSvg($("#sfe-reg-chart"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
      ${grid}<rect x="${pL}" y="${pT}" width="${w - pL - pR}" height="${h - pT - pB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      ${fitLine}${dots}
      <text x="${(pL + w - pR) / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">Probe Liquid γL (mN/m)</text>
      <text x="14" y="${(pT + h - pB) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 14 ${(pT + h - pB) / 2})">cos(θ)</text>
    </svg>`);
  }

  function updateMicroCalcs() {
    const vol = Number($("#sl-vol").value) || 20, rho = Number($("#sl-rho").value) || 0.998;
    const alpha = Number($("#sl-alpha").value) || 25, rMm = Math.max(0.1, Number($("#sl-r").value) || 2.0);
    const ta = Number($("#sl-ta").value) || 130, tr = Number($("#sl-tr").value) || 108;
    const massKg = vol * 1e-9 * (rho * 1000);
    const E = ((massKg * 9.80665 * Math.sin((alpha * Math.PI) / 180)) / (2 * Math.PI * rMm * 1e-3)) * 1000;
    $("#sl-result").innerHTML = `
      <div class="mini-stat"><span>Adhesive Energy E</span><strong>${E.toFixed(3)} mJ/m²</strong></div>
      <div class="mini-stat"><span>Hysteresis (&theta;<sub>a</sub> &minus; &theta;<sub>r</sub>)</span><strong>${(ta - tr).toFixed(1)}&deg;</strong></div>
      <div class="mini-stat"><span>Droplet Mass</span><strong>${(massKg * 1e6).toFixed(2)} mg</strong></div>`;
    const h = Math.max(0.01, Number($("#sd-h").value) || 0.8), r = Math.max(0.05, Number($("#sd-r").value) || 1.1);
    const thHalf = (2 * Math.atan2(h, r) * 180) / Math.PI;
    const volCap = ((Math.PI * h) / 6) * (3 * r * r + h * h);
    $("#sd-result").innerHTML = `
      <div class="mini-stat"><span>&theta;/2 Contact Angle</span><strong>${thHalf.toFixed(2)}&deg;</strong></div>
      <div class="mini-stat"><span>Cap Volume</span><strong>${volCap.toFixed(2)} &mu;L</strong></div>`;
  }

  $("#sfe-theory").addEventListener("change", loadSfePreset);
  $("#sfe-preset").addEventListener("change", loadSfePreset);
  $("#btn-add-probe").addEventListener("click", () => {
    const mode = modeForTheory($("#sfe-theory").value);
    const avail = Object.keys(M.PROBE_DB).filter((k) => M.PROBE_DB[k].mode === mode);
    const next = avail.find((k) => !probeEntries.some((p) => p.id === k)) || avail[0];
    probeEntries.push({ id: next, theta: 75.0, sd: 2.0 });
    renderProbeRows();
    computeSfe();
  });
  ["#sl-vol", "#sl-rho", "#sl-alpha", "#sl-r", "#sl-ta", "#sl-tr", "#sd-h", "#sd-r"].forEach((id) => $(id).addEventListener("input", updateMicroCalcs));
  $("#btn-wca-export-svg").addEventListener("click", () => C.downloadSvg($("#sfe-bar-chart svg"), `${state.activeSampleId}_sfe.svg`, `${state.activeSampleId} — Surface Free Energy`));
  $("#btn-wca-export-png").addEventListener("click", () => C.downloadPng300Dpi($("#sfe-bar-chart svg"), `${state.activeSampleId}_sfe_300dpi.png`, `${state.activeSampleId} — Surface Free Energy`));
  $("#btn-send-wca-to-lep").addEventListener("click", () => {
    $("#lep-theta-in").value = state.wca.theta.toFixed(1);
    $("#lep-theta-sd").value = state.wca.thetaSd.toFixed(1);
    updateLepStage();
    selectTab($("#tab-lep"), true);
  });

  // ---- 4. TAB 02: LEP STAGE (REPLICATES + REVERSE CFP WINDOW) ----
  let lepBreakthroughPts = null;

  function renderLepReplicates() {
    const host = $("#lep-rep-list");
    host.innerHTML = state.lep.reps.map((val, i) => `
      <div class="rep-chip">
        <label for="lep-rep-${i}">Rep ${i + 1}</label>
        <input type="number" id="lep-rep-${i}" data-idx="${i}" class="lep-rep-inp" value="${val}" step="0.02" min="0">
        <button type="button" class="probe-del lep-rep-del" data-idx="${i}" title="Remove replicate">&times;</button>
      </div>
    `).join("");
    $$(".lep-rep-inp", host).forEach((inp) => inp.addEventListener("input", (e) => {
      state.lep.reps[Number(e.target.dataset.idx)] = Math.max(0, Number(e.target.value) || 0);
      savePersisted();
      updateLepStage();
    }));
    $$(".lep-rep-del", host).forEach((btn) => btn.addEventListener("click", (e) => {
      if (state.lep.reps.length <= 1) return;
      state.lep.reps.splice(Number(e.target.dataset.idx), 1);
      renderLepReplicates();
      savePersisted();
      updateLepStage();
    }));
  }

  function updateLepStage() {
    const unit = $("#lep-rep-unit").value;
    const scale = unit === "psi" ? 0.06894757 : unit === "kpa" ? 0.01 : 1.0;
    const repsBar = state.lep.reps.map((v) => v * scale);
    const stats = M.replicateStats(repsBar);
    state.lep.meanBar = stats.mean;
    state.lep.sdBar = stats.sd;

    const feedMode = $("#lep-feed").value;
    const tempC = Number($("#lep-temp").value) || 20;
    const gwT = M.waterGammaIAPWS(tempC);
    $("#lep-temp-val").textContent = `${tempC} °C`;
    $("#lep-temp-gamma").textContent = `${gwT.toFixed(2)} mN/m`;
    if (feedMode === "water_t") $("#lep-gamma").value = gwT.toFixed(2);
    else if (feedMode !== "custom") $("#lep-gamma").value = feedMode;

    const theta = Math.min(175, Math.max(1, Number($("#lep-theta-in").value) || 122));
    const thetaSd = Math.max(0, Number($("#lep-theta-sd").value) || 0);
    const gamma = Math.max(5, Number($("#lep-gamma").value) || 72.74);
    const B = Math.min(1, Math.max(0.25, Number($("#lep-b").value) || 0.55));
    const opDp = Math.max(0.05, Number($("#lep-op-dp").value) || 1.0);
    const wetSf = Math.max(0.1, Number($("#lep-wet-sf").value) || 0.64);
    $("#lep-b-val").textContent = B.toFixed(2);

    const sfOp = stats.mean / opDp;
    const rev = M.reverseEstimateCfpWindow(stats.mean, stats.sd, theta, thetaSd, gamma, B, wetSf);
    state.lep.dmaxEst = rev ? rev.dNom : null;
    state.lep.cfpStart = rev ? rev.cfpStart : 2.0;
    state.lep.cfpEnd = rev ? rev.cfpEnd : 0.05;

    $("#kpi-lep-mean").textContent = `${stats.mean.toFixed(2)} ± ${stats.sd.toFixed(2)} bar`;
    $("#kpi-lep-cv").textContent = `n=${stats.n} · CV = ${stats.cv.toFixed(1)}% (${(stats.mean * 14.5038).toFixed(1)} psi)`;
    $("#kpi-lep-sf").textContent = `${sfOp.toFixed(2)}×`;
    $("#kpi-lep-sf-sub").textContent = `vs. ${opDp.toFixed(1)} bar ΔP at ${tempC}°C`;
    $("#kpi-lep-dest").textContent = rev ? `${rev.dNom.toFixed(3)} ± ${rev.dSd.toFixed(3)} µm` : "N/A (θ ≤ 90°)";
    $("#kpi-lep-drange").textContent = rev ? `B∈[0.40,0.65]: ${rev.dLowB.toFixed(2)}–${rev.dHighB.toFixed(2)} µm` : "Hydrophilic";
    $("#kpi-lep-win").textContent = rev ? `${rev.cfpStart.toFixed(2)} → ${rev.cfpEnd.toFixed(3)} µm` : "—";
    $("#kpi-lep-inlet").textContent = rev ? `P_bp ~${rev.pBpEst.toFixed(2)} bar · Inlet ≥ ${rev.pInletMin.toFixed(1)} bar` : "—";

    const diags = [];
    if (stats.n < 3) diags.push({ cls: "diag-info", txt: `Only ${stats.n} replicate(s) entered; recommend n ≥ 3 fresh coupons.` });
    if (stats.cv > 15) diags.push({ cls: "diag-warn", txt: `High replicate scatter (CV = ${stats.cv.toFixed(1)}% > 15%): check for localized pinholes or O-ring sealing leaks.` });
    if (sfOp < 1.5) diags.push({ cls: "diag-warn", txt: `Low Wetting Safety Margin (${sfOp.toFixed(2)}× < 1.5×): risk of operational wetting (target ≥ 2.0×).` });
    if (theta <= 90) diags.push({ cls: "diag-err", txt: `Contact angle θ = ${theta.toFixed(1)}° ≤ 90°: hydrophilic surface cannot sustain positive capillary LEP.` });
    if (!diags.length) diags.push({ cls: "diag-ok", txt: `Consistent LEP replicates (CV = ${stats.cv.toFixed(1)}%) with ${sfOp.toFixed(2)}× safety margin. Conservative CFP search window ready for Stage 3.` });
    $("#lep-diagnostics").innerHTML = diags.map((d) => `<div class="diag-banner ${d.cls}">${d.txt}</div>`).join("");

    // Chart 1: Thermal Derating (20-90°C)
    const temps = [], lepsT = [];
    for (let t = 20; t <= 90; t += 2) {
      temps.push(t);
      lepsT.push(stats.mean * (M.waterGammaIAPWS(t) / Math.max(gamma, 1)));
    }
    C.renderSvg($("#chart-lep-thermal"), C.buildLineSvg({
      xLabel: "Feed Temperature (°C) — IAPWS Surface Tension Scaling",
      yLabel: "Expected LEP (bar)",
      xMin: 20, xMax: 90, yMin: 0, yMax: Math.max(...lepsT, 1) * 1.15,
      series: [{ name: "LEP(T)", xs: temps, ys: lepsT, color: "#dc2626", width: 2.3, area: true }],
      markers: [{ x: tempC, color: "#0d9488", label: `T=${tempC}°C` }],
    }));

    // Chart 2: Reverse d_max vs B factor OR uploaded breakthrough curve
    if (lepBreakthroughPts) {
      $("#lep-right-title").textContent = "2. Uploaded LEP Breakthrough Ramp";
      const onset = M.detectBreakthrough(lepBreakthroughPts);
      C.renderSvg($("#chart-lep-reverse"), C.buildLineSvg({
        xLabel: "Applied Hydrostatic Pressure (bar)",
        yLabel: "Permeate Signal (Flux / Mass / Cond.)",
        xMin: Math.min(...lepBreakthroughPts.map((p) => p.p)),
        xMax: Math.max(...lepBreakthroughPts.map((p) => p.p)),
        yMin: 0,
        yMax: Math.max(...lepBreakthroughPts.map((p) => p.y), 1) * 1.15,
        series: [{ name: "Ramp", xs: lepBreakthroughPts.map((p) => p.p), ys: lepBreakthroughPts.map((p) => p.y), color: "#2563eb", width: 2.3 }],
        markers: onset ? [{ x: onset, color: "#dc2626", label: `Onset ${onset.toFixed(2)} bar` }] : [],
      }));
    } else if (rev) {
      $("#lep-right-title").textContent = "2. Reverse Pore-Size Sensitivity vs. Franken Factor B";
      const bs = [], ds = [];
      for (let b = 0.30; b <= 0.85; b += 0.02) {
        bs.push(b);
        ds.push((0.04 * b * gamma * (-Math.cos((theta * Math.PI) / 180))) / stats.mean);
      }
      C.renderSvg($("#chart-lep-reverse"), C.buildLineSvg({
        xLabel: "Assumed Franken Geometric Factor B",
        yLabel: "Estimated Max Pore d_max (µm)",
        xMin: 0.30, xMax: 0.85, yMin: 0, yMax: Math.max(...ds, 0.2) * 1.18,
        series: [{ name: "d_max_est", xs: bs, ys: ds, color: "#0d9488", width: 2.3, area: true }],
        markers: [{ x: B, color: "#2563eb", label: `B=${B.toFixed(2)} (${rev.dNom.toFixed(2)} µm)` }],
      }));
    }

    refreshActiveBanner();
  }

  $("#btn-lep-pull-wca").addEventListener("click", () => {
    $("#lep-theta-in").value = state.wca.theta.toFixed(1);
    $("#lep-theta-sd").value = state.wca.thetaSd.toFixed(1);
    updateLepStage();
  });
  $("#btn-lep-add-rep").addEventListener("click", () => {
    state.lep.reps.push(Number((state.lep.reps[state.lep.reps.length - 1] || 2.0).toFixed(2)));
    renderLepReplicates();
    savePersisted();
    updateLepStage();
  });
  $("#btn-lep-template").addEventListener("click", () => {
    const csv = "pressure_bar,permeate_flux_LMH\n0.2,0.0\n0.5,0.0\n0.8,0.1\n1.2,0.1\n1.6,0.2\n1.85,4.5\n2.1,18.2\n2.4,39.0\n";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "lep_breakthrough_template.csv";
    a.click();
  });
  $("#lep-bt-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const pts = [];
      lines.forEach((l) => {
        const c = l.split(/[,;\t\s]+/).map(Number);
        if (c.length >= 2 && Number.isFinite(c[0]) && Number.isFinite(c[1])) pts.push({ p: c[0], y: c[1] });
      });
      if (pts.length >= 4) {
        lepBreakthroughPts = pts;
        const onset = M.detectBreakthrough(pts);
        if (onset) {
          state.lep.reps = [Number(onset.toFixed(3))];
          $("#lep-rep-unit").value = "bar";
          renderLepReplicates();
        }
        updateLepStage();
      }
    };
    reader.readAsText(file);
  });
  ["#lep-rep-unit", "#lep-theta-in", "#lep-theta-sd", "#lep-feed", "#lep-gamma", "#lep-temp", "#lep-b", "#lep-op-dp", "#lep-wet-sf"].forEach((id) => {
    $(id).addEventListener("input", updateLepStage);
    $(id).addEventListener("change", updateLepStage);
  });
  $("#btn-send-lep-to-cfp").addEventListener("click", () => {
    renderCfpExpectedBanner();
    selectTab($("#tab-porometer"), true);
  });

  // ---- 5. TAB 03: POROMETRY (CFP) WITH MULTI-SAMPLE OVERLAY ----
  let cfpSamples = []; // [{ id, name, color, visible, p, wet, dry }]
  let activeCfpId = null;
  let lastCfpAnalyzed = [];

  function makePresetRaw(key) {
    const p = [], wet = [], dry = [], n = 128;
    const meta = {
      ref1um: { name: "1.0 µm Reference", fn: (pr) => [18.5 * pr + 1.2 * pr * pr, pr < 0.42 ? 0.0008 * (pr / 0.42) : 0.5 * (1 + M.erf((Math.log(pr) - Math.log(0.64)) / 0.16 / Math.SQRT2))], p0: 0.25, p1: 1.45 },
      liion: { name: "Li-ion Separator (~0.045 µm)", fn: (pr) => [0.42 * pr + 0.008 * pr * pr, pr < 10.2 ? 0.001 : 0.5 * (1 + M.erf((Math.log(pr) - Math.log(14.2)) / 0.13 / Math.SQRT2))], p0: 7.5, p1: 23.0 },
      hollow: { name: "Hollow Fiber Wall (~0.24 µm)", fn: (pr) => [2.45 * pr + 0.04 * pr * pr, pr < 0.48 ? 0.001 : 0.96 * 0.5 * (1 + M.erf((Math.log(pr) - Math.log(2.68)) / 0.22 / Math.SQRT2)) + 0.02 * (1 + M.erf((Math.log(pr) - Math.log(0.85)) / 0.28 / Math.SQRT2))], p0: 0.35, p1: 5.2 },
      bimodal: { name: "Bimodal Filter (0.6 & 2.8 µm)", fn: (pr) => [26 * pr + 1.5 * pr * pr, pr < 0.17 ? 0.001 : 0.42 * 0.5 * (1 + M.erf((Math.log(pr) - Math.log(0.24)) / 0.14 / Math.SQRT2)) + 0.58 * 0.5 * (1 + M.erf((Math.log(pr) - Math.log(1.07)) / 0.16 / Math.SQRT2))], p0: 0.12, p1: 1.85 },
      pvdf_03: { name: "PVDF-NIPS-01 (~0.30 µm MFP)", fn: (pr) => [4.1 * pr + 0.08 * pr * pr, pr < 1.1 ? 0.001 : 0.5 * (1 + M.erf((Math.log(pr) - Math.log(2.13)) / 0.19 / Math.SQRT2))], p0: 0.70, p1: 4.5 },
      narrow_err: { name: "Faulty Narrow Range", fn: (pr) => [18.5 * pr + 1.2 * pr * pr, 0.5 * (1 + M.erf((Math.log(pr) - Math.log(0.64)) / 0.24 / Math.SQRT2))], p0: 0.55, p1: 0.85 },
    }[key];
    for (let i = 0; i < n; i++) {
      const pr = meta.p0 + ((meta.p1 - meta.p0) * i) / (n - 1);
      const [qd, cdf] = meta.fn(pr);
      p.push(pr); dry.push(qd); wet.push(qd * Math.min(1, Math.max(0, cdf)));
    }
    return { name: meta.name, p, wet, dry };
  }

  function addCfpSample(name, p, wet, dry, meta = null) {
    const id = `cfp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const color = OVERLAY_COLORS[cfpSamples.length % OVERLAY_COLORS.length];
    cfpSamples.push({ id, name, color, visible: true, p, wet, dry, meta });
    activeCfpId = id;
    if (cfpSamples.length > 5) cfpSamples.shift();
    renderCfpOverlayList();
    runCfpAnalysis();
  }

  function renderCfpOverlayList() {
    const host = $("#cfp-overlay-list");
    host.innerHTML = cfpSamples.map((s) => `
      <div class="overlay-chip ${s.id === activeCfpId ? "active" : ""}">
        <label class="overlay-chk">
          <input type="checkbox" class="ov-vis" data-id="${s.id}" ${s.visible ? "checked" : ""}>
          <i class="dot" style="background:${s.color}"></i>
        </label>
        <button type="button" class="ov-focus" data-id="${s.id}" title="Focus KPIs on this sample">${s.name}</button>
        ${cfpSamples.length > 1 ? `<button type="button" class="probe-del ov-del" data-id="${s.id}" title="Remove">&times;</button>` : ""}
      </div>
    `).join("");
    $$(".ov-vis", host).forEach((chk) => chk.addEventListener("change", (e) => {
      const item = cfpSamples.find((x) => x.id === e.target.dataset.id);
      if (item) { item.visible = e.target.checked; runCfpAnalysis(); }
    }));
    $$(".ov-focus", host).forEach((btn) => btn.addEventListener("click", () => {
      activeCfpId = btn.dataset.id;
      renderCfpOverlayList();
      runCfpAnalysis();
    }));
    $$(".ov-del", host).forEach((btn) => btn.addEventListener("click", (e) => {
      cfpSamples = cfpSamples.filter((x) => x.id !== e.target.dataset.id);
      if (!cfpSamples.some((x) => x.id === activeCfpId)) activeCfpId = cfpSamples[0]?.id;
      renderCfpOverlayList();
      runCfpAnalysis();
    }));
  }

  function renderCfpExpectedBanner() {
    const el = $("#cfp-lep-handoff");
    if (!state.lep.dmaxEst) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<strong>Stage 2 LEP Pre-Run Estimate (${state.activeSampleId}):</strong> Expected d<sub>max</sub> &approx; <strong>${state.lep.dmaxEst.toFixed(3)} &mu;m</strong> &rarr; Recommended CFP search window: <strong>${state.lep.cfpStart.toFixed(2)} &rarr; ${state.lep.cfpEnd.toFixed(3)} &mu;m</strong>.`;
  }

  function runCfpAnalysis() {
    const opts = {
      pUnit: $("#poro-punit").value,
      gamma: Math.max(0.5, Number($("#poro-gamma").value) || 16.0),
      theta: Math.min(89, Math.max(0, Number($("#poro-theta").value) || 0)),
      areaCm2: Number($("#poro-holder").value) || 3.1416,
      thicknessUm: Math.max(1, Number($("#poro-thickness").value) || 100),
      smoothFrac: Number($("#poro-smooth").value) || 0,
      psdSmoothFrac: Number($("#poro-psd-smooth")?.value) || 0,
    };
    $("#poro-smooth-val").textContent = opts.smoothFrac.toFixed(2);
    if ($("#poro-psd-smooth-val")) $("#poro-psd-smooth-val").textContent = opts.psdSmoothFrac.toFixed(2);
    const sf = 0.04 * opts.gamma * Math.cos((opts.theta * Math.PI) / 180);
    $("#washburn-factor-display").innerHTML = `Washburn Size Factor: <strong>${sf.toFixed(4)}</strong> &mu;m&middot;bar &nbsp;|&nbsp; D = ${sf.toFixed(3)} / P`;

    const visibleRaw = cfpSamples.filter((s) => s.visible);
    if (!visibleRaw.length && cfpSamples.length) visibleRaw.push(cfpSamples[0]);
    lastCfpAnalyzed = visibleRaw.map((s) => M.analyzePorometrySample(s, opts));
    const focus = lastCfpAnalyzed.find((a) => a.id === activeCfpId) || lastCfpAnalyzed[0];
    if (!focus) return;

    state.cfp = { dmax: focus.dBp, mfp: focus.dMfp, dmin: focus.dMin, gasPerm: focus.gasPerm };
    refreshActiveBanner();

    $("#kpi-bp").textContent = focus.dBp ? `${focus.dBp.toFixed(3)} µm` : "Not detected";
    $("#kpi-bp-sub").textContent = focus.pBp ? `${focus.name} · P_bp=${focus.pBp.toFixed(3)} bar` : focus.name;
    $("#kpi-mfp").textContent = focus.dMfp ? `${focus.dMfp.toFixed(3)} µm` : "Not reached";
    $("#kpi-mfp-sub").textContent = focus.ratioBpMfp ? `d_max/MFP = ${focus.ratioBpMfp.toFixed(2)}×` : "Wet ∩ Half-Dry";
    $("#kpi-min").textContent = focus.dMin ? `${focus.dMin.toFixed(3)} µm` : "Not converged";
    $("#kpi-min-sub").textContent = focus.pMin ? `P_98% = ${focus.pMin.toFixed(3)} bar` : "Wet < 98% dry";
    $("#kpi-perm").textContent = `${focus.gasPerm.toFixed(2)}`;
    $("#kpi-darcy-sub").textContent = `L/(min·cm²·bar) · k=${focus.kDarcyUm2.toExponential(2)} µm²`;

    $("#poro-diagnostics").innerHTML = focus.diags.map((d) => `<div class="diag-banner ${d.cls}">${d.txt}</div>`).join("");

    // Render 3 Overlay SVG Charts
    const logX = $("#poro-log-x").checked;
    const rangeMode = $("#poro-range-mode")?.value || "original";
    const customBox = $("#poro-custom-range");
    if (customBox) customBox.hidden = rangeMode !== "custom";

    const allP = lastCfpAnalyzed.flatMap((a) => a.pBar);
    const allQ = lastCfpAnalyzed.flatMap((a) => [...a.dryS, ...a.wetS]);
    const allD = lastCfpAnalyzed.flatMap((a) => a.diams);
    const dMinFull = Math.min(...allD), dMaxFull = Math.max(...allD);
    const pMinFull = Math.min(...allP), pMaxFull = Math.max(...allP);

    let dMinPlot = dMinFull, dMaxPlot = dMaxFull;
    if (rangeMode === "zoom") {
      const actD = [];
      lastCfpAnalyzed.forEach((a) => {
        a.diams.forEach((d, i) => {
          if (a.diffFlow[i] > 0.2 || a.diffNum[i] > 0.2) actD.push(d);
        });
      });
      if (actD.length >= 2) {
        const lo = Math.min(...actD), hi = Math.max(...actD);
        const span = Math.max(0.15 * hi, hi - lo);
        dMinPlot = Math.max(dMinFull, lo - 0.35 * span);
        dMaxPlot = Math.min(dMaxFull, hi + 0.35 * span);
      }
      if ($("#poro-dmin")) $("#poro-dmin").value = dMinPlot.toFixed(2);
      if ($("#poro-dmax")) $("#poro-dmax").value = dMaxPlot.toFixed(2);
    } else if (rangeMode === "custom") {
      const uMin = Number($("#poro-dmin")?.value);
      const uMax = Number($("#poro-dmax")?.value);
      if (Number.isFinite(uMin) && Number.isFinite(uMax) && uMax > uMin && uMin > 0) {
        dMinPlot = uMin;
        dMaxPlot = uMax;
      }
    } else {
      if ($("#poro-dmin")) $("#poro-dmin").value = dMinFull.toFixed(2);
      if ($("#poro-dmax")) $("#poro-dmax").value = dMaxFull.toFixed(2);
    }

    let pMinPlot = pMinFull, pMaxPlot = pMaxFull;
    if (rangeMode !== "original") {
      pMinPlot = Math.max(pMinFull, sf / Math.max(dMaxPlot, 1e-6));
      pMaxPlot = Math.min(pMaxFull, sf / Math.max(dMinPlot, 1e-6));
      if (pMaxPlot <= pMinPlot) { pMinPlot = pMinFull; pMaxPlot = pMaxFull; }
    }
    const visQ = lastCfpAnalyzed.flatMap((a) =>
      a.pBar.reduce((acc, p, i) => {
        if (p >= pMinPlot && p <= pMaxPlot) acc.push(a.dryS[i], a.wetS[i]);
        return acc;
      }, []),
    );
    let flowYMax = Math.max(1e-3, ...(visQ.length ? visQ : allQ)) * 1.10;
    if (rangeMode === "custom") {
      const uQ = Number($("#poro-qmax")?.value);
      if (Number.isFinite(uQ) && uQ > 0) flowYMax = uQ;
    } else if ($("#poro-qmax")) {
      $("#poro-qmax").value = flowYMax.toFixed(1);
    }

    const flowSeries = [];
    lastCfpAnalyzed.forEach((a) => {
      flowSeries.push({ name: `${a.name} Dry`, xs: a.pBar, ys: a.dryS, color: a.color, width: 1.4, dash: "4 3", opacity: 0.6 });
      flowSeries.push({ name: `${a.name} Wet`, xs: a.pBar, ys: a.wetS, color: a.color, width: 2.3 });
    });
    if (lastCfpAnalyzed.length === 1) {
      flowSeries.push({ name: "Half-Dry", xs: focus.pBar, ys: focus.halfDry, color: "#94a3b8", width: 1.5, dash: "5 4" });
    }
    C.renderSvg($("#chart-flow"), C.buildLineSvg({
      xLabel: "Applied Pressure (bar) — solid: Wet, dashed: Dry",
      yLabel: "Gas Flow Rate (L/min)",
      xMin: pMinPlot, xMax: pMaxPlot, yMin: 0, yMax: flowYMax,
      series: flowSeries,
      markers: [
        { x: focus.pBp, color: "#d97706", label: `BP ${focus.dBp ? focus.dBp.toFixed(2) : ""}µm` },
        { x: focus.pMfp, color: "#0d9488", label: `MFP ${focus.dMfp ? focus.dMfp.toFixed(2) : ""}µm` },
      ],
    }));

    const distSeries = [], numSeries = [];
    let maxDF = 1, maxDN = 1;
    lastCfpAnalyzed.forEach((a) => {
      const ds = a.psdD || a.diams;
      const df = a.psdDiffFlow || a.diffFlow;
      const dn = a.psdDiffNum || a.diffNum;
      ds.forEach((d, k) => {
        if (d >= dMinPlot && d <= dMaxPlot) {
          maxDF = Math.max(maxDF, df[k]);
          maxDN = Math.max(maxDN, dn[k]);
        }
      });
      distSeries.push({ name: `${a.name} Diff%`, xs: ds, ys: df, color: a.color, width: 2.2, area: lastCfpAnalyzed.length === 1 });
      numSeries.push({ name: `${a.name} Num%`, xs: ds, ys: dn, color: a.color, width: 2.2, area: lastCfpAnalyzed.length === 1 });
    });

    let distYMax = maxDF * 1.15;
    let numYMax = maxDN * 1.15;
    if (rangeMode === "custom") {
      const uY = Number($("#poro-ymax")?.value);
      if (Number.isFinite(uY) && uY > 0) {
        distYMax = uY;
        numYMax = uY;
      }
    } else if ($("#poro-ymax")) {
      $("#poro-ymax").value = Math.max(distYMax, numYMax).toFixed(1);
    }

    C.renderSvg($("#chart-dist"), C.buildLineSvg({
      xLabel: `Pore Throat Diameter (µm)${logX ? " — Log Scale" : ""}`,
      yLabel: "Differential Flow (%)",
      xMin: dMinPlot, xMax: dMaxPlot, yMin: 0, yMax: distYMax, logX,
      series: distSeries,
      markers: [{ x: focus.dMfp, color: focus.color, label: `MFP ${focus.dMfp ? focus.dMfp.toFixed(3) : ""}µm` }],
    }));

    C.renderSvg($("#chart-num"), C.buildLineSvg({
      width: 960, height: 215,
      xLabel: `Pore Throat Diameter (µm)${logX ? " — Log Scale" : ""}`,
      yLabel: "Relative Pore Number (%)",
      xMin: dMinPlot, xMax: dMaxPlot, yMin: 0, yMax: numYMax, logX,
      series: numSeries,
      markers: [{ x: focus.dMfp, color: focus.color, label: `MFP ${focus.dMfp ? focus.dMfp.toFixed(3) : ""}µm` }],
    }));

    // Multi-sample summary table
    $("#cfp-compare-tbody").innerHTML = lastCfpAnalyzed.map((a) => `
      <tr>
        <th scope="row"><i class="dot" style="background:${a.color}"></i> ${a.name}</th>
        <td>${a.dBp ? a.dBp.toFixed(3) : "—"}</td>
        <td>${a.dMfp ? a.dMfp.toFixed(3) : "—"}</td>
        <td>${a.dMin ? a.dMin.toFixed(3) : "—"}</td>
        <td>${a.ratioBpMfp ? a.ratioBpMfp.toFixed(2) : "—"}</td>
        <td>${a.gasPerm.toFixed(2)}</td>
      </tr>
    `).join("");
  }

  $("#btn-cfp-add-preset").addEventListener("click", () => {
    const p = makePresetRaw($("#poro-preset").value);
    addCfpSample(p.name, p.p, p.wet, p.dry);
  });
  $("#btn-cfp-replace-preset").addEventListener("click", () => {
    const p = makePresetRaw($("#poro-preset").value);
    cfpSamples = [];
    addCfpSample(p.name, p.p, p.wet, p.dry);
  });
  $("#btn-cfp-template").addEventListener("click", () => {
    const p = makePresetRaw("ref1um");
    const lines = ["pressure_bar,wet_flow_Lmin,dry_flow_Lmin", ...p.p.map((pr, i) => `${pr.toFixed(4)},${p.wet[i].toFixed(4)},${p.dry[i].toFixed(4)}`)];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "cfp_porometry_template.csv";
    a.click();
  });
  $("#poro-file").addEventListener("change", (e) => {
    Array.from(e.target.files || []).forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result);
        const baseName = file.name.replace(/\.[^.]+$/, "");
        if (/\.por$/i.test(file.name) || text.includes("[#RawFlowWet]")) {
          const parsed = M.parsePorFile(text, baseName);
          if (parsed) {
            $("#poro-punit").value = "bar";
            if (parsed.meta.gamma) {
              $("#poro-fluid").value = "custom";
              $("#poro-gamma").value = parsed.meta.gamma.toFixed(2);
            }
            if (parsed.meta.theta !== null) $("#poro-theta").value = parsed.meta.theta.toFixed(1);
            if (parsed.meta.thicknessUm) $("#poro-thickness").value = Math.round(parsed.meta.thicknessUm);
            if (parsed.meta.smoothPoreSize && $("#poro-psd-smooth")) {
              $("#poro-psd-smooth").value = Math.min(0.25, parsed.meta.smoothPoreSize).toFixed(2);
            }
            addCfpSample(parsed.name, parsed.p, parsed.wet, parsed.dry, parsed.meta);
            return;
          }
        }
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        const rows = [];
        lines.forEach((l) => {
          const c = l.split(/[,;\t\s]+/).map(Number);
          if (c.length >= 3 && c.slice(0, 3).every(Number.isFinite) && c[0] > 0) rows.push([c[0], Math.max(0, c[1]), Math.max(0, c[2])]);
        });
        if (rows.length >= 5) {
          rows.sort((a, b) => a[0] - b[0]);
          addCfpSample(baseName, rows.map((r) => r[0]), rows.map((r) => r[1]), rows.map((r) => r[2]));
        }
      };
      reader.readAsText(file);
    });
  });
  $("#poro-fluid").addEventListener("change", (e) => {
    if (e.target.value !== "custom") {
      $("#poro-gamma").value = e.target.value;
      $("#poro-theta").value = e.target.value === "72.8" ? "45.0" : "0.0";
      runCfpAnalysis();
    }
  });
  ["#poro-punit", "#poro-gamma", "#poro-theta", "#poro-holder", "#poro-thickness", "#poro-smooth", "#poro-psd-smooth", "#poro-log-x", "#poro-range-mode", "#poro-dmin", "#poro-dmax", "#poro-qmax", "#poro-ymax"].forEach((id) => {
    $(id)?.addEventListener("input", runCfpAnalysis);
    $(id)?.addEventListener("change", runCfpAnalysis);
  });
  $("#btn-export-svg").addEventListener("click", () => C.downloadSvg($("#chart-flow svg"), `${state.activeSampleId}_cfp_flow.svg`, `${state.activeSampleId} — Capillary Flow Porometry`));
  $("#btn-export-png").addEventListener("click", () => C.downloadPng300Dpi($("#chart-dist svg"), `${state.activeSampleId}_cfp_dist_300dpi.png`, `${state.activeSampleId} — Pore Size Distribution`));
  $("#btn-export-csv").addEventListener("click", () => {
    const f = lastCfpAnalyzed[0];
    if (!f) return;
    const lines = ["pressure_bar,pore_diameter_um,wet_flow_Lmin,dry_flow_Lmin,cum_flow_pct,diff_flow_pct,diff_number_pct"];
    for (let i = 0; i < f.pBar.length; i++) {
      lines.push([f.pBar[i].toFixed(5), f.diams[i].toFixed(5), f.wetS[i].toFixed(5), f.dryS[i].toFixed(5), f.cumMono[i].toFixed(3), f.diffFlow[i].toFixed(3), f.diffNum[i].toFixed(3)].join(","));
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = `${f.name}_processed.csv`;
    a.click();
  });
  $("#btn-copy-methods").addEventListener("click", async () => {
    const f = lastCfpAnalyzed[0];
    if (!f) return;
    const txt = `Through-pore size distributions and dry gas permeability were characterized by capillary flow porometry (ASTM F316) using a wetting liquid (γ = ${$("#poro-gamma").value} mN/m, θ = ${$("#poro-theta").value}°). Sample ${f.name} exhibited a bubble point (d_max) of ${f.dBp ? f.dBp.toFixed(3) : "N/A"} µm, mean flow pore (MFP) of ${f.dMfp ? f.dMfp.toFixed(3) : "N/A"} µm, minimum pore size (98% convergence) of ${f.dMin ? f.dMin.toFixed(3) : "N/A"} µm, and dry gas permeability of ${f.gasPerm.toFixed(2)} L·min⁻¹·cm⁻²·bar⁻¹ (Darcy k = ${f.kDarcyUm2.toExponential(2)} µm²).`;
    try { await navigator.clipboard.writeText(txt); $("#poro-copy-status").textContent = "Copied Methods & Results text!"; } catch { $("#poro-copy-status").textContent = txt; }
  });
  $("#btn-save-active-to-corr").addEventListener("click", () => {
    const dmax = state.cfp.dmax || state.lep.dmaxEst || 0.42;
    const mfp = state.cfp.mfp || Number((dmax * 0.72).toFixed(3));
    const perm = state.cfp.gasPerm || 5.2;
    const idx = state.cohort.findIndex((c) => c.sample === state.activeSampleId);
    const entry = {
      sample: state.activeSampleId,
      dmax: Number(dmax.toFixed(3)),
      mfp: Number(mfp.toFixed(3)),
      theta: Number(state.wca.theta.toFixed(1)),
      sfe: Number(state.wca.sfeTotal.toFixed(1)),
      perm: Number(perm.toFixed(2)),
      lepExp: Number(state.lep.meanBar.toFixed(2)),
      lepSd: Number(state.lep.sdBar.toFixed(2)),
    };
    if (idx >= 0) state.cohort[idx] = entry;
    else state.cohort.push(entry);
    savePersisted();
    updateCorrelationStudio();
    selectTab($("#tab-corr"), true);
  });

  // ---- 6. TAB 04: TRI-CORRELATION STUDIO (WCA × LEP × CFP) ----
  let lastCorrStats = null;
  function updateCorrelationStudio() {
    const gamma = Math.max(5, Number($("#corr-gamma").value) || 72.74);
    const cohort = state.cohort;
    const cyl = cohort.map((s) => M.predictLepBar(s.dmax, s.theta, gamma, 1.0));
    const exp = cohort.map((s) => s.lepExp);
    const scc = cyl.reduce((a, c) => a + c * c, 0), sce = cyl.reduce((a, c, i) => a + c * exp[i], 0);
    const bFit = scc > 1e-12 ? sce / scc : 0.55;
    const preds = cyl.map((c) => c * bFit);
    const meanE = exp.reduce((a, b) => a + b, 0) / Math.max(1, exp.length);
    const ssTot = exp.reduce((a, e) => a + (e - meanE) ** 2, 0);
    const ssRes = exp.reduce((a, e, i) => a + (e - preds[i]) ** 2, 0);
    const r2 = ssTot > 1e-12 ? 1 - ssRes / ssTot : 1;
    const rmse = Math.sqrt(ssRes / Math.max(1, exp.length));
    const rPerm = M.pearsonR(cohort.map((s) => s.perm), exp);
    const rSfe = M.pearsonR(cohort.map((s) => s.sfe), exp);

    $("#kpi-corr-bfit").textContent = `B = ${bFit.toFixed(3)}`;
    $("#kpi-corr-n").textContent = `Across n = ${cohort.length} membranes`;
    $("#kpi-corr-r2").textContent = `R² = ${r2.toFixed(3)}`;
    $("#kpi-corr-rmse").textContent = `RMSE = ${rmse.toFixed(2)} bar`;
    $("#kpi-corr-perm").textContent = rPerm !== null ? `r = ${rPerm.toFixed(2)}` : "N/A";
    $("#kpi-corr-sfe").textContent = rSfe !== null ? `SFE vs LEP: r = ${rSfe.toFixed(2)}` : "Need ≥ 3 samples";
    $("#corr-parity-sub").textContent = `Global B_fit = ${bFit.toFixed(3)} · Hover points for details`;

    const flags = [];
    cohort.forEach((s) => {
      const c = Math.cos((s.theta * Math.PI) / 180);
      if (c < -1e-6) {
        const bEmp = (s.lepExp * s.dmax) / (-0.04 * gamma * c);
        if (bEmp > 1.0) flags.push({ cls: "diag-warn", txt: `${s.sample}: Empirical B = ${bEmp.toFixed(2)} > 1.0 — apparent surface θ (${s.theta}°) likely reflects Cassie–Baxter roughness exceeding intrinsic pore-wall θ_Y.` });
        else if (bEmp < 0.3) flags.push({ cls: "diag-warn", txt: `${s.sample}: Empirical B = ${bEmp.toFixed(2)} < 0.30 — suspect pinhole defect, pore stretching, or internal pore-wall wetting.` });
      }
    });
    if (!flags.length) flags.push({ cls: "diag-ok", txt: `All ${cohort.length} samples lie within healthy porous-membrane Franken bounds (0.30 ≤ B_emp ≤ 1.00) with cohort parity R² = ${r2.toFixed(3)}.` });
    $("#corr-diagnostics").innerHTML = flags.map((f) => `<div class="diag-banner ${f.cls}">${f.txt}</div>`).join("");

    // Chart 1: Parity Plot with SD bars
    const w = 520, h = 250, pL = 52, pR = 24, pT = 20, pB = 40;
    const lMax = Math.max(...exp, ...preds, 1) * 1.18;
    const x1 = (v) => pL + (v / lMax) * (w - pL - pR), y1 = (v) => h - pB - (v / lMax) * (h - pT - pB);
    let g1 = "";
    for (let i = 0; i <= 4; i++) {
      const v = (lMax * i) / 4;
      g1 += `<line x1="${pL}" y1="${y1(v).toFixed(1)}" x2="${w - pR}" y2="${y1(v).toFixed(1)}" stroke="currentColor" stroke-opacity="0.10"/>`;
      g1 += `<text x="${pL - 6}" y="${(y1(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${v.toFixed(1)}</text>`;
      g1 += `<text x="${x1(v).toFixed(1)}" y="${h - pB + 14}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">${v.toFixed(1)}</text>`;
    }
    const pts1 = cohort.map((s, i) => {
      const xp = x1(preds[i]), yp = y1(s.lepExp), sdPx = s.lepSd ? Math.abs(y1(s.lepExp - s.lepSd) - yp) : 0;
      const anc = xp > w - 125 ? "end" : "start", dx = anc === "end" ? -7 : 7;
      const errBar = sdPx > 1 ? `<line x1="${xp.toFixed(1)}" y1="${(yp - sdPx).toFixed(1)}" x2="${xp.toFixed(1)}" y2="${(yp + sdPx).toFixed(1)}" stroke="#2563eb" stroke-width="1.3"/>` : "";
      return `${errBar}<circle cx="${xp.toFixed(1)}" cy="${yp.toFixed(1)}" r="5" fill="#2563eb" data-tip="${s.sample}: Exp ${s.lepExp.toFixed(2)} vs Pred ${preds[i].toFixed(2)} bar"/>
              <text x="${(xp + dx).toFixed(1)}" y="${(yp - 5).toFixed(1)}" text-anchor="${anc}" font-size="9.5" fill="currentColor">${s.sample.split(" ")[0]}</text>`;
    }).join("");
    C.renderSvg($("#chart-corr-parity"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
      ${g1}<rect x="${pL}" y="${pT}" width="${w - pL - pR}" height="${h - pT - pB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      <line x1="${pL}" y1="${h - pB}" x2="${w - pR}" y2="${pT}" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.5"/>
      ${pts1}
      <text x="${(pL + w - pR) / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">Franken Predicted LEP (bar) [B_fit = ${bFit.toFixed(3)}]</text>
      <text x="14" y="${(pT + h - pB) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 14 ${(pT + h - pB) / 2})">Experimental LEP (bar)</text>
    </svg>`);

    // Chart 2: Design Map
    const dMin = 0.08, dMaxAx = Math.max(1.15, ...cohort.map((s) => s.dmax * 1.15));
    const thMin = 95, thMax = 155;
    const x2 = (d) => pL + ((d - dMin) / (dMaxAx - dMin)) * (w - pL - pR - 8);
    const y2 = (t) => h - pB - ((t - thMin) / (thMax - thMin)) * (h - pT - pB);
    let g2 = "", contours = "";
    for (let i = 0; i <= 4; i++) {
      const dv = dMin + ((dMaxAx - dMin) * i) / 4, tv = thMin + ((thMax - thMin) * i) / 4;
      g2 += `<line x1="${pL}" y1="${y2(tv).toFixed(1)}" x2="${w - pR - 8}" y2="${y2(tv).toFixed(1)}" stroke="currentColor" stroke-opacity="0.09"/>`;
      g2 += `<text x="${pL - 6}" y="${(y2(tv) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${tv.toFixed(0)}°</text>`;
      g2 += `<text x="${x2(dv).toFixed(1)}" y="${h - pB + 14}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">${dv.toFixed(2)}</text>`;
    }
    [{ lep: 1.0, col: "#dc2626" }, { lep: 2.0, col: "#d97706" }, { lep: 3.0, col: "#0d9488" }, { lep: 4.5, col: "#2563eb" }].forEach(({ lep, col }) => {
      const pts = [];
      for (let k = 0; k <= 50; k++) {
        const th = thMin + ((thMax - thMin) * k) / 50, dIso = (-0.04 * bFit * gamma * Math.cos((th * Math.PI) / 180)) / lep;
        if (dIso >= dMin && dIso <= dMaxAx) pts.push([x2(dIso), y2(th)]);
      }
      if (pts.length > 2) {
        const last = pts[pts.length - 1];
        contours += `<polyline fill="none" stroke="${col}" stroke-width="1.5" stroke-dasharray="4 3" points="${pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")}"/>
                     <text x="${Math.min(w - pR - 4, last[0] + 3).toFixed(1)}" y="${Math.max(pT + 10, last[1] + 3).toFixed(1)}" font-size="9" font-weight="600" fill="${col}">${lep}b</text>`;
      }
    });
    const pts2 = cohort.map((s) => {
      const xp = x2(Math.min(dMaxAx, Math.max(dMin, s.dmax))), yp = y2(Math.min(thMax, Math.max(thMin, s.theta)));
      const anc = xp > w - 140 ? "end" : "start", dx = anc === "end" ? -7 : 7;
      return `<circle cx="${xp.toFixed(1)}" cy="${yp.toFixed(1)}" r="5" fill="#0d9488" stroke="#ffffff" stroke-width="1.2" data-tip="${s.sample}: d_max=${s.dmax} µm, θ=${s.theta}°, LEP=${s.lepExp} bar"/>
              <text x="${(xp + dx).toFixed(1)}" y="${(yp - 5).toFixed(1)}" text-anchor="${anc}" font-size="9" fill="currentColor">${s.sample.split(" ")[0]}</text>`;
    }).join("");
    C.renderSvg($("#chart-corr-map"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
      ${g2}<rect x="${pL}" y="${pT}" width="${w - pL - pR - 8}" height="${h - pT - pB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      ${contours}${pts2}
      <text x="${(pL + w - pR - 8) / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">CFP Max Pore d_max (µm) &larr; Higher LEP</text>
      <text x="14" y="${(pT + h - pB) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 14 ${(pT + h - pB) / 2})">WCA Contact Angle θ (°)</text>
    </svg>`);

    // Chart 3: Pearson Heatmap
    const vars = [
      { k: "d_max", arr: cohort.map((s) => s.dmax) },
      { k: "MFP", arr: cohort.map((s) => s.mfp) },
      { k: "Perm", arr: cohort.map((s) => s.perm) },
      { k: "θ (CA)", arr: cohort.map((s) => s.theta) },
      { k: "SFE γS", arr: cohort.map((s) => s.sfe) },
      { k: "LEP", arr: cohort.map((s) => s.lepExp) },
    ];
    const m = vars.length, cellW = 56, cellH = 32, mL = 74, mT = 32;
    let heat = "";
    for (let i = 0; i < m; i++) {
      heat += `<text x="${mL + i * cellW + cellW / 2}" y="${mT - 10}" text-anchor="middle" font-size="10.5" font-weight="600" fill="currentColor">${vars[i].k}</text>`;
      heat += `<text x="${mL - 8}" y="${mT + i * cellH + cellH / 2 + 4}" text-anchor="end" font-size="10.5" font-weight="600" fill="currentColor">${vars[i].k}</text>`;
      for (let j = 0; j < m; j++) {
        const r = i === j ? 1.0 : (M.pearsonR(vars[i].arr, vars[j].arr) ?? 0);
        const alpha = Math.min(0.85, Math.abs(r) * 0.78 + 0.08);
        const col = r >= 0 ? `rgba(13,148,136,${alpha.toFixed(2)})` : `rgba(220,38,38,${alpha.toFixed(2)})`;
        const txtCol = Math.abs(r) > 0.55 ? "#ffffff" : "currentColor";
        heat += `<rect x="${mL + j * cellW + 2}" y="${mT + i * cellH + 2}" width="${cellW - 4}" height="${cellH - 4}" rx="5" fill="${col}" data-tip="r(${vars[i].k}, ${vars[j].k}) = ${r.toFixed(3)}"/>
                 <text x="${mL + j * cellW + cellW / 2}" y="${mT + i * cellH + cellH / 2 + 4}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${txtCol}">${r.toFixed(2)}</text>`;
      }
    }
    C.renderSvg($("#chart-corr-heat"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${mL + m * cellW + 16} ${mT + m * cellH + 14}">${heat}</svg>`);

    // Chart 4: Permeability–LEP Trade-Off
    const pMax = Math.max(...cohort.map((s) => s.perm), 10) * 1.18;
    const x4 = (v) => pL + (v / pMax) * (w - pL - pR), y4 = (v) => h - pB - (v / lMax) * (h - pT - pB);
    let g4 = "";
    for (let i = 0; i <= 4; i++) {
      const xv = (pMax * i) / 4, yv = (lMax * i) / 4;
      g4 += `<line x1="${pL}" y1="${y4(yv).toFixed(1)}" x2="${w - pR}" y2="${y4(yv).toFixed(1)}" stroke="currentColor" stroke-opacity="0.10"/>`;
      g4 += `<text x="${pL - 6}" y="${(y4(yv) + 3.5).toFixed(1)}" text-anchor="end" font-size="9.5" fill="currentColor" opacity="0.65">${yv.toFixed(1)}</text>`;
      g4 += `<text x="${x4(xv).toFixed(1)}" y="${h - pB + 14}" text-anchor="middle" font-size="9.5" fill="currentColor" opacity="0.65">${xv.toFixed(1)}</text>`;
    }
    const idealZone = `<rect x="${x4(pMax * 0.45).toFixed(1)}" y="${pT}" width="${(w - pR - x4(pMax * 0.45)).toFixed(1)}" height="${(y4(lMax * 0.45) - pT).toFixed(1)}" fill="#0d9488" fill-opacity="0.08"/>
                       <text x="${w - pR - 6}" y="${pT + 14}" text-anchor="end" font-size="9.5" font-weight="600" fill="#0d9488">Ideal High-Flux / High-LEP</text>`;
    const pts4 = cohort.map((s) => {
      const xp = x4(s.perm), yp = y4(s.lepExp), rad = 4 + Math.max(0, (s.theta - 105) / 10);
      const anc = xp > w - 150 ? "end" : "start", dx = anc === "end" ? -(rad + 4) : (rad + 4);
      return `<circle cx="${xp.toFixed(1)}" cy="${yp.toFixed(1)}" r="${rad.toFixed(1)}" fill="#7c3aed" fill-opacity="0.78" stroke="#ffffff" stroke-width="1" data-tip="${s.sample}: Perm=${s.perm}, LEP=${s.lepExp} bar, θ=${s.theta}°"/>
              <text x="${(xp + dx).toFixed(1)}" y="${(yp - 4).toFixed(1)}" text-anchor="${anc}" font-size="9.2" fill="currentColor">${s.sample.split(" ")[0]} (${s.theta}°)</text>`;
    }).join("");
    C.renderSvg($("#chart-corr-trade"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">
      ${g4}${idealZone}<rect x="${pL}" y="${pT}" width="${w - pL - pR}" height="${h - pT - pB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      ${pts4}
      <text x="${(pL + w - pR) / 2}" y="${h - 7}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8">Dry Gas Permeability (L·min⁻¹·cm⁻²·bar⁻¹) · Size = θ</text>
      <text x="14" y="${(pT + h - pB) / 2}" text-anchor="middle" font-size="10.5" fill="currentColor" opacity="0.8" transform="rotate(-90 14 ${(pT + h - pB) / 2})">Experimental LEP (bar)</text>
    </svg>`);

    // Cohort Table
    const tbody = $("#cohort-tbody");
    tbody.innerHTML = cohort.map((s, idx) => {
      const c = Math.cos((s.theta * Math.PI) / 180);
      const bEmp = c < -1e-6 ? ((s.lepExp * s.dmax) / (-0.04 * gamma * c)).toFixed(3) : "—";
      return `<tr>
        <th scope="row">${s.sample}</th>
        <td><input type="number" data-i="${idx}" data-f="dmax" value="${s.dmax}" step="0.01" min="0.01"></td>
        <td><input type="number" data-i="${idx}" data-f="mfp" value="${s.mfp}" step="0.01" min="0.01"></td>
        <td><input type="number" data-i="${idx}" data-f="theta" value="${s.theta}" step="0.5" min="1" max="175"></td>
        <td><input type="number" data-i="${idx}" data-f="sfe" value="${s.sfe}" step="0.5" min="1"></td>
        <td><input type="number" data-i="${idx}" data-f="perm" value="${s.perm}" step="0.2" min="0"></td>
        <td><input type="number" data-i="${idx}" data-f="lepExp" value="${s.lepExp}" step="0.05" min="0"></td>
        <td><input type="number" data-i="${idx}" data-f="lepSd" value="${s.lepSd || 0}" step="0.01" min="0"></td>
        <td><strong>${preds[idx].toFixed(2)}</strong></td>
        <td>${bEmp}</td>
        <td><button type="button" class="probe-del cohort-del" data-i="${idx}" title="Remove">&times;</button></td>
      </tr>`;
    }).join("");
    $$("input", tbody).forEach((inp) => inp.addEventListener("change", (e) => {
      state.cohort[Number(e.target.dataset.i)][e.target.dataset.f] = Number(e.target.value) || 0;
      savePersisted();
      updateCorrelationStudio();
    }));
    $$(".cohort-del", tbody).forEach((btn) => btn.addEventListener("click", (e) => {
      if (state.cohort.length <= 2) return;
      state.cohort.splice(Number(e.target.dataset.i), 1);
      savePersisted();
      updateCorrelationStudio();
    }));
    lastCorrStats = { bFit, r2, rmse, rPerm, rSfe, preds };
  }

  $("#corr-gamma").addEventListener("input", updateCorrelationStudio);
  $("#btn-reset-cohort").addEventListener("click", () => {
    state.cohort = DEFAULT_COHORT.map((s) => ({ ...s }));
    savePersisted();
    updateCorrelationStudio();
  });
  $("#btn-corr-template").addEventListener("click", () => {
    const lines = ["sample,dmax_um,mfp_um,theta_deg,sfe_mJ,perm,lep_exp_bar,lep_sd_bar", ...DEFAULT_COHORT.map((s) => `${s.sample},${s.dmax},${s.mfp},${s.theta},${s.sfe},${s.perm},${s.lepExp},${s.lepSd}`)];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "tri_correlation_cohort_template.csv";
    a.click();
  });
  $("#corr-file").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const parsed = [];
      for (let i = 1; i < lines.length; i++) {
        const c = lines[i].split(/[,;\t]+/);
        if (c.length >= 7 && Number.isFinite(Number(c[1]))) {
          parsed.push({ sample: c[0].trim(), dmax: Number(c[1]), mfp: Number(c[2]), theta: Number(c[3]), sfe: Number(c[4]), perm: Number(c[5]), lepExp: Number(c[6]), lepSd: Number(c[7]) || 0 });
        }
      }
      if (parsed.length >= 2) { state.cohort = parsed; savePersisted(); updateCorrelationStudio(); }
    };
    reader.readAsText(file);
  });
  $("#btn-export-corr-csv").addEventListener("click", () => {
    if (!lastCorrStats) return;
    const lines = ["sample,dmax_um,mfp_um,theta_deg,sfe_mJ,perm,lep_exp_bar,lep_sd_bar,lep_pred_bar"];
    state.cohort.forEach((s, i) => lines.push([s.sample, s.dmax, s.mfp, s.theta, s.sfe, s.perm, s.lepExp, s.lepSd || 0, lastCorrStats.preds[i].toFixed(3)].join(",")));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
    a.download = "tri_correlation_results.csv";
    a.click();
  });
  $("#btn-corr-svg").addEventListener("click", () => C.downloadSvg($("#chart-corr-parity svg"), "tri_correlation_parity.svg", "WCA × LEP × CFP — Franken Parity"));
  $("#btn-corr-png").addEventListener("click", () => C.downloadPng300Dpi($("#chart-corr-parity svg"), "tri_correlation_parity_300dpi.png", "WCA × LEP × CFP — Franken Parity"));
  $("#btn-copy-corr-text").addEventListener("click", async () => {
    if (!lastCorrStats) return;
    const st = lastCorrStats;
    const txt = `Liquid entry pressure (LEP) values across n = ${state.cohort.length} hydrophobic membranes were correlated with capillary flow porometry maximum through-pore diameters (d_max) and water contact angles (θ) via the Franken–Cantor–Laplace relation LEP = −4Bγ_L cos(θ)/d_max. Regression yielded a geometric pore factor B = ${st.bFit.toFixed(3)} (R² = ${st.r2.toFixed(3)}, RMSE = ${st.rmse.toFixed(2)} bar), capturing the permeability–LEP trade-off (r = ${st.rPerm !== null ? st.rPerm.toFixed(2) : "N/A"}).`;
    try { await navigator.clipboard.writeText(txt); $("#corr-copy-status").textContent = "Copied Discussion text!"; } catch { $("#corr-copy-status").textContent = txt; }
  });

  // ---- 7. Initial Boot ----
  const wgmdFrame = $("#wgmd-iframe");
  const mdWgmdBtn = $("#md-mod-wgmd");
  const mdAgmdBtn = $("#md-mod-agmd");
  const mdPmdBtn = $("#md-mod-pmd");
  const wgmdFigBtn = $("#wgmd-mode-fig");
  const wgmdSheetBtn = $("#wgmd-mode-sheet");
  const mdOpenFull = $("#md-open-full");
  let activeMdMod = "wgmd";
  let activeMdLayout = "figure";

  function updateMdFrame() {
    if (!wgmdFrame) return;
    const isSheet = activeMdLayout === "sheet";
    wgmdFrame.classList.toggle("sheet-mode", isSheet);
    [
      [mdWgmdBtn, activeMdMod === "wgmd"],
      [mdAgmdBtn, activeMdMod === "agmd"],
      [mdPmdBtn, activeMdMod === "pmd"],
    ].forEach(([btn, on]) => {
      btn?.classList.toggle("btn-primary", on);
      btn?.classList.toggle("btn-ghost", !on);
    });
    wgmdFigBtn?.classList.toggle("btn-primary", !isSheet);
    wgmdFigBtn?.classList.toggle("btn-ghost", isSheet);
    wgmdSheetBtn?.classList.toggle("btn-primary", isSheet);
    wgmdSheetBtn?.classList.toggle("btn-ghost", !isSheet);
    const url = `./wgmd/?m=${activeMdMod}&layout=${activeMdLayout}`;
    wgmdFrame.setAttribute("src", url);
    if (mdOpenFull) mdOpenFull.setAttribute("href", `./wgmd/?m=${activeMdMod}&layout=sheet`);
  }
  mdWgmdBtn?.addEventListener("click", () => { activeMdMod = "wgmd"; updateMdFrame(); });
  mdAgmdBtn?.addEventListener("click", () => { activeMdMod = "agmd"; updateMdFrame(); });
  mdPmdBtn?.addEventListener("click", () => { activeMdMod = "pmd"; updateMdFrame(); });
  wgmdFigBtn?.addEventListener("click", () => { activeMdLayout = "figure"; updateMdFrame(); });
  wgmdSheetBtn?.addEventListener("click", () => { activeMdLayout = "sheet"; updateMdFrame(); });

  const espinFrame = $("#espin-iframe");
  const espinFigBtn = $("#espin-mode-fig");
  const espinSheetBtn = $("#espin-mode-sheet");
  let activeEspinLayout = "figure";
  function updateEspinFrame() {
    if (!espinFrame) return;
    const isSheet = activeEspinLayout === "sheet";
    espinFrame.classList.toggle("sheet-mode", isSheet);
    espinFigBtn?.classList.toggle("btn-primary", !isSheet);
    espinFigBtn?.classList.toggle("btn-ghost", isSheet);
    espinSheetBtn?.classList.toggle("btn-primary", isSheet);
    espinSheetBtn?.classList.toggle("btn-ghost", !isSheet);
    espinFrame.setAttribute("src", `./wgmd/?m=espin&layout=${activeEspinLayout}`);
  }
  espinFigBtn?.addEventListener("click", () => { activeEspinLayout = "figure"; updateEspinFrame(); });
  espinSheetBtn?.addEventListener("click", () => { activeEspinLayout = "sheet"; updateEspinFrame(); });

  loadPersisted();
  loadSfePreset();
  updateMicroCalcs();
  renderLepReplicates();
  updateLepStage();
  const initPoro = makePresetRaw("ref1um");
  addCfpSample(initPoro.name, initPoro.p, initPoro.wet, initPoro.dry);
  renderCfpExpectedBanner();
  updateCorrelationStudio();
  MW.simulators.initLabTools();
  refreshActiveBanner();
})(window);
