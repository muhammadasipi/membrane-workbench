/* ============================================================================
 * Membrane Distillation Characterisation and Performance Virtual Workbench — Scientific Math Core (Brand-Neutral)
 * Shared via window.MW.math for offline file:// and static hosting compatibility
 * ============================================================================ */
(function (global) {
  "use strict";
  const MW = (global.MW = global.MW || {});

  const PROBE_DB = {
    // 2-component (d, p / d, h)
    water_ow: { name: "Water (Owens–Wendt / Kaelble)", mode: "2c", g1: 21.8, g2: 51.0, total: 72.8 },
    water_wu: { name: "Water (Wu 1971)", mode: "2c", g1: 22.1, g2: 50.7, total: 72.8 },
    diiodomethane_ow: { name: "Diiodomethane (Owens–Wendt)", mode: "2c", g1: 49.5, g2: 1.3, total: 50.8 },
    diiodomethane_kaelble: { name: "Diiodomethane (Kaelble)", mode: "2c", g1: 48.5, g2: 2.3, total: 50.8 },
    diiodomethane_wu: { name: "Diiodomethane (Wu 1971)", mode: "2c", g1: 44.1, g2: 6.7, total: 50.8 },
    formamide_kaelble: { name: "Formamide (Kaelble)", mode: "2c", g1: 39.5, g2: 18.7, total: 58.2 },
    ethylene_glycol_mw: { name: "Ethylene Glycol (Mantel–Wightman)", mode: "2c", g1: 29.0, g2: 19.0, total: 48.0 },
    glycerol_kaelble: { name: "Glycerol (Kaelble)", mode: "2c", g1: 37.0, g2: 26.4, total: 63.4 },
    bromonaphthalene_mw: { name: "1-Bromonaphthalene (M&W)", mode: "2c", g1: 44.6, g2: 0.0, total: 44.6 },
    hexadecane_kh: { name: "n-Hexadecane (Kitazaki–Hata)", mode: "2c", g1: 27.6, g2: 0.0, total: 27.6 },
    // Kitazaki-Hata (3-comp)
    water_kh: { name: "Water (Kitazaki–Hata)", mode: "kh", g1: 29.1, g2: 1.3, g3: 42.4, total: 72.8 },
    diiodomethane_kh: { name: "Diiodomethane (Kitazaki–Hata)", mode: "kh", g1: 46.8, g2: 4.0, g3: 0.0, total: 50.8 },
    formamide_kh: { name: "Formamide (Kitazaki–Hata)", mode: "kh", g1: 35.1, g2: 1.6, g3: 21.5, total: 58.2 },
    ethylene_glycol_kh: { name: "Ethylene Glycol (Kitazaki–Hata)", mode: "kh", g1: 30.1, g2: 0.0, g3: 17.6, total: 47.7 },
    glycerol_kh: { name: "Glycerol (Kitazaki–Hata)", mode: "kh", g1: 37.4, g2: 0.2, g3: 25.8, total: 63.4 },
    bromonaphthalene_kh: { name: "1-Bromonaphthalene (Kitazaki–Hata)", mode: "kh", g1: 44.4, g2: 0.2, g3: 0.0, total: 44.6 },
    hexadecane_kh3: { name: "n-Hexadecane (Kitazaki–Hata)", mode: "kh", g1: 27.6, g2: 0.0, g3: 0.0, total: 27.6 },
    // Acid-Base (vOCG / Lee)
    water_ab: { name: "Water (vOCG standard)", mode: "ab", g1: 21.8, g2: 25.5, g3: 25.5, total: 72.8 },
    diiodomethane_ab: { name: "Diiodomethane (vOCG)", mode: "ab", g1: 50.8, g2: 0.0, g3: 0.0, total: 50.8 },
    formamide_ab: { name: "Formamide (vOCG)", mode: "ab", g1: 39.0, g2: 2.3, g3: 39.6, total: 58.0 },
    ethylene_glycol_ab: { name: "Ethylene Glycol (vOCG)", mode: "ab", g1: 29.0, g2: 1.9, g3: 47.0, total: 48.0 },
    glycerol_ab: { name: "Glycerol (vOCG)", mode: "ab", g1: 34.0, g2: 3.9, g3: 57.4, total: 64.0 },
    bromonaphthalene_ab: { name: "1-Bromonaphthalene (vOCG)", mode: "ab", g1: 43.5, g2: 0.0, g3: 0.0, total: 44.4 },
  };

  function erf(x) {
    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x);
    const t = 1.0 / (1.0 + 0.3275911 * x);
    const y = 1.0 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-x * x);
    return sign * y;
  }

  function waterGammaIAPWS(tempC) {
    const tau = Math.max(1e-6, 1 - (tempC + 273.15) / 647.096);
    return 235.8 * Math.pow(tau, 1.256) * (1 - 0.625 * tau);
  }

  // Deterministic PRNG (Mulberry32) + Box-Muller for reproducible Monte Carlo ± SD
  function makeRng(seed) {
    let a = seed >>> 0;
    const next = () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
      gauss(mean, sd) {
        if (!sd || sd <= 0) return mean;
        const u1 = Math.max(1e-12, next());
        const u2 = next();
        return mean + sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      },
    };
  }

  // ---- SFE & Contact Angle Core ----
  function solveLinearSmall(A, b) {
    const k = b.length;
    const M = A.map((r, i) => [...r, b[i]]);
    for (let col = 0; col < k; col++) {
      let piv = col;
      for (let r = col + 1; r < k; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
      if (Math.abs(M[piv][col]) < 1e-12) return null;
      [M[col], M[piv]] = [M[piv], M[col]];
      const div = M[col][col];
      for (let j = col; j <= k; j++) M[col][j] /= div;
      for (let r = 0; r < k; r++) {
        if (r !== col) {
          const f = M[r][col];
          for (let j = col; j <= k; j++) M[r][j] -= f * M[col][j];
        }
      }
    }
    return M.map((r) => r[k]);
  }

  function nnlsSmall(A, b) {
    const m = A.length, n = A[0].length;
    let bestX = new Array(n).fill(0);
    let bestErr = b.reduce((s, bi) => s + bi * bi, 0);
    for (let mask = 1; mask < (1 << n); mask++) {
      const cols = [];
      for (let c = 0; c < n; c++) if (mask & (1 << c)) cols.push(c);
      const r = cols.length;
      const ATA = Array.from({ length: r }, () => new Array(r).fill(0));
      const ATb = new Array(r).fill(0);
      for (let i = 0; i < m; i++) {
        for (let p = 0; p < r; p++) {
          ATb[p] += A[i][cols[p]] * b[i];
          for (let q = 0; q < r; q++) ATA[p][q] += A[i][cols[p]] * A[i][cols[q]];
        }
      }
      const sol = solveLinearSmall(ATA, ATb);
      if (!sol || sol.some((v) => v < -1e-12)) continue;
      const cand = new Array(n).fill(0);
      cols.forEach((c, p) => { cand[c] = Math.max(0, sol[p]); });
      let err = 0;
      for (let i = 0; i < m; i++) {
        const pred = cand.reduce((s, xj, j) => s + A[i][j] * xj, 0);
        err += (pred - b[i]) ** 2;
      }
      if (err < bestErr - 1e-12) { bestErr = err; bestX = cand; }
    }
    return { x: bestX, resid: Math.sqrt(bestErr / m) * 2 };
  }

  function detPrime(A) {
    const m = A.length, n = A[0].length;
    const R = A.map((row) => {
      const norm = Math.hypot(...row);
      return norm > 1e-12 ? row.map((v) => v / norm) : row.map(() => 0);
    });
    const G = Array.from({ length: n }, (_, p) =>
      Array.from({ length: n }, (_, q) => R.reduce((s, r) => s + r[p] * r[q], 0))
    );
    let detG = 0;
    if (n === 2) detG = Math.max(0, G[0][0] * G[1][1] - G[0][1] * G[1][0]);
    else {
      detG = Math.max(0,
        G[0][0] * (G[1][1] * G[2][2] - G[1][2] * G[2][1]) -
        G[0][1] * (G[1][0] * G[2][2] - G[1][2] * G[2][0]) +
        G[0][2] * (G[1][0] * G[2][1] - G[1][1] * G[2][0])
      );
    }
    return Math.min(1, Math.sqrt(detG) / Math.pow(m / n, n / 2));
  }

  function solveWu(l1, th1, l2, th2) {
    const b1 = 0.25 * l1.total * (1 + Math.cos((th1 * Math.PI) / 180));
    const b2 = 0.25 * l2.total * (1 + Math.cos((th2 * Math.PI) / 180));
    const loss = (gd, gp) => {
      const f1 = (gd + l1.g1 > 0 ? (gd * l1.g1) / (gd + l1.g1) : 0) + (gp + l1.g2 > 0 ? (gp * l1.g2) / (gp + l1.g2) : 0);
      const f2 = (gd + l2.g1 > 0 ? (gd * l2.g1) / (gd + l2.g1) : 0) + (gp + l2.g2 > 0 ? (gp * l2.g2) / (gp + l2.g2) : 0);
      return (f1 - b1) ** 2 + (f2 - b2) ** 2;
    };
    let bgd = 20, bgp = 5, bl = loss(20, 5);
    for (let gd = 0; gd <= 120; gd += 2) {
      for (let gp = 0; gp <= 120; gp += 2) {
        const v = loss(gd, gp);
        if (v < bl) { bl = v; bgd = gd; bgp = gp; }
      }
    }
    let step = 2;
    for (let it = 0; it < 30; it++) {
      let imp = false;
      for (const dg of [-step, 0, step]) {
        for (const dp of [-step, 0, step]) {
          const ng = Math.max(0, bgd + dg), np = Math.max(0, bgp + dp);
          const v = loss(ng, np);
          if (v < bl) { bl = v; bgd = ng; bgp = np; imp = true; }
        }
      }
      if (!imp) step *= 0.5;
    }
    return { gd: bgd, gp: bgp, resid: Math.sqrt(bl / 2) * 4 };
  }

  function computeSfePoint(theory, pairs) {
    if (theory === "owrk" || theory === "owens_wendt") {
      const A = pairs.map((p) => [Math.sqrt(p.liq.g1), Math.sqrt(p.liq.g2)]);
      const b = pairs.map((p) => 0.5 * p.liq.total * (1 + Math.cos((p.theta * Math.PI) / 180)));
      const dp = detPrime(A);
      const { x, resid } = nnlsSmall(A, b);
      const gd = x[0] ** 2, gp = x[1] ** 2;
      return { comps: { gd, gp, total: gd + gp }, sqrt: x, detP: dp, resid };
    }
    if (theory === "wu") {
      const { gd, gp, resid } = solveWu(pairs[0].liq, pairs[0].theta, pairs[1].liq, pairs[1].theta);
      return { comps: { gd, gp, total: gd + gp }, sqrt: [Math.sqrt(gd), Math.sqrt(gp)], detP: null, resid };
    }
    if (theory === "kitazaki_hata") {
      const A = pairs.map((p) => [Math.sqrt(p.liq.g1), Math.sqrt(p.liq.g2), Math.sqrt(p.liq.g3 || 0)]);
      const b = pairs.map((p) => 0.5 * p.liq.total * (1 + Math.cos((p.theta * Math.PI) / 180)));
      const dp = detPrime(A);
      const { x, resid } = nnlsSmall(A, b);
      const gd = x[0] ** 2, gp = x[1] ** 2, gh = x[2] ** 2;
      return { comps: { gd, gp, gh, total: gd + gp + gh }, sqrt: x, detP: dp, resid };
    }
    if (theory === "acid_base") {
      const A = pairs.map((p) => [Math.sqrt(p.liq.g1), Math.sqrt(p.liq.g3 || 0), Math.sqrt(p.liq.g2)]);
      const b = pairs.map((p) => 0.5 * p.liq.total * (1 + Math.cos((p.theta * Math.PI) / 180)));
      const dp = detPrime(A);
      const { x, resid } = nnlsSmall(A, b);
      const glw = x[0] ** 2, gPlus = x[1] ** 2, gMinus = x[2] ** 2;
      const gAb = 2 * Math.sqrt(gPlus * gMinus);
      return { comps: { glw, gPlus, gMinus, gAb, total: glw + gAb }, sqrt: x, detP: dp, resid };
    }
    // Zisman
    const xs = pairs.map((p) => p.liq.total);
    const ys = pairs.map((p) => Math.cos((p.theta * Math.PI) / 180));
    const n = xs.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    const sxy = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
    const slope = sxx > 1e-12 ? sxy / sxx : 0;
    const intercept = my - slope * mx;
    const gc = Math.abs(slope) > 1e-12 ? (1 - intercept) / slope : 0;
    const ssTot = ys.reduce((s, y) => s + (y - my) ** 2, 0);
    const ssRes = ys.reduce((s, y, i) => s + (y - (slope * xs[i] + intercept)) ** 2, 0);
    const r2 = ssTot > 1e-12 ? 1 - ssRes / ssTot : 1;
    return { comps: { gc: Math.max(0, gc), total: Math.max(0, gc) }, slope, intercept, r2, detP: null, resid: 0 };
  }

  function computeSfeWithUncertainty(theory, pairs) {
    const base = computeSfePoint(theory, pairs);
    const hasSd = pairs.some((p) => p.sd && p.sd > 0);
    const sdOut = {};
    if (hasSd) {
      const rng = makeRng(42);
      const keys = Object.keys(base.comps);
      const trials = theory === "wu" ? 50 : 180;
      const bag = {};
      keys.forEach((k) => { bag[k] = []; });
      for (let t = 0; t < trials; t++) {
        const pert = pairs.map((p) => ({
          liq: p.liq,
          theta: p.sd > 0 ? Math.min(179.9, Math.max(0.1, rng.gauss(p.theta, p.sd))) : p.theta,
        }));
        const res = computeSfePoint(theory, pert);
        keys.forEach((k) => bag[k].push(res.comps[k]));
      }
      keys.forEach((k) => {
        const arr = bag[k];
        const mu = arr.reduce((a, b) => a + b, 0) / arr.length;
        const v = arr.reduce((a, x) => a + (x - mu) ** 2, 0) / Math.max(1, arr.length - 1);
        sdOut[k] = Math.sqrt(v);
      });
    }
    return { ...base, sds: sdOut };
  }

  // ---- LEP & Reverse Porometry Core ----
  function replicateStats(vals) {
    const n = vals.length;
    if (!n) return { n: 0, mean: 0, sd: 0, cv: 0 };
    const mean = vals.reduce((a, b) => a + b, 0) / n;
    const sd = n > 1 ? Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1)) : 0;
    const cv = mean > 0 ? (100 * sd) / mean : 0;
    return { n, mean, sd, cv };
  }

  function predictLepBar(dmax, thetaDeg, gammaMn, B) {
    const c = Math.cos((thetaDeg * Math.PI) / 180);
    if (c >= 0 || dmax <= 0) return 0;
    return (-0.04 * B * gammaMn * c) / dmax;
  }

  function reverseEstimateCfpWindow(lepBar, lepSd, thetaDeg, thetaSd, gammaMn, B = 0.55, wettingSf = 0.64) {
    const cosT = Math.cos((thetaDeg * Math.PI) / 180);
    if (lepBar <= 0 || cosT >= 0) return null;
    const negCos = -cosT;
    const dNom = (0.04 * B * gammaMn * negCos) / lepBar;
    const dLowB = (0.04 * 0.40 * gammaMn * negCos) / lepBar;
    const dHighB = (0.04 * 0.65 * gammaMn * negCos) / lepBar;
    const relTheta = (Math.sin((thetaDeg * Math.PI) / 180) * ((thetaSd * Math.PI) / 180)) / Math.max(negCos, 1e-6);
    const relLep = lepSd / lepBar;
    const dSd = dNom * Math.hypot(relTheta, relLep);
    const cfpStart = Math.min(500, 2.0 * dHighB);
    const cfpEnd = Math.max(0.02, dLowB / 5.0);
    const pEnd = wettingSf / cfpEnd;
    return {
      dNom, dSd, dLowB, dHighB,
      cfpStart, cfpEnd,
      pBpEst: wettingSf / dNom,
      pStart: wettingSf / cfpStart,
      pEnd,
      pInletMin: Math.max(3.0, pEnd + 1.0),
    };
  }

  function detectBreakthrough(pts) {
    if (pts.length < 4) return null;
    const sorted = pts.slice().sort((a, b) => a.p - b.p);
    const baseN = Math.max(2, Math.min(4, Math.floor(sorted.length / 3)));
    const baseVals = sorted.slice(0, baseN).map((x) => x.y);
    const baseMean = baseVals.reduce((a, b) => a + b, 0) / baseVals.length;
    const baseSd = Math.sqrt(baseVals.reduce((a, v) => a + (v - baseMean) ** 2, 0) / Math.max(1, baseVals.length - 1));
    const maxY = Math.max(...sorted.map((x) => x.y));
    const thresh = baseMean + Math.max(3 * baseSd, 0.03 * (maxY - baseMean), 1e-6);
    for (let i = baseN; i < sorted.length; i++) {
      if (sorted[i].y > thresh && (i + 1 >= sorted.length || sorted[i + 1].y > thresh)) {
        return sorted[i].p;
      }
    }
    return sorted[sorted.length - 1].p;
  }

  // ---- Capillary Flow Porometry Core ----
  function lowessSmooth(x, y, frac) {
    const n = x.length;
    if (n < 5 || frac <= 0) return y.slice();
    const k = Math.max(3, Math.min(n, Math.ceil(frac * n)));
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const xi = x[i];
      const dists = x.map((xj, j) => [Math.abs(xj - xi), j]).sort((a, b) => a[0] - b[0]);
      const maxD = dists[k - 1][0];
      if (maxD <= 1e-12) { out[i] = y[i]; continue; }
      let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
      for (let m = 0; m < k; m++) {
        const [d, j] = dists[m];
        const u = Math.min(1, d / (maxD * 1.000001));
        const w = Math.pow(1 - u * u * u, 3);
        sw += w; swx += w * x[j]; swy += w * y[j];
        swxx += w * x[j] * x[j]; swxy += w * x[j] * y[j];
      }
      const denom = sw * swxx - swx * swx;
      if (Math.abs(denom) < 1e-18) out[i] = sw > 0 ? swy / sw : y[i];
      else {
        const b1 = (sw * swxy - swx * swy) / denom;
        out[i] = (swy - b1 * swx) / sw + b1 * xi;
      }
    }
    return out;
  }

  function findCrossingX(xs, y1, y2) {
    for (let i = 1; i < xs.length; i++) {
      const d0 = y1[i - 1] - y2[i - 1];
      const d1 = y1[i] - y2[i];
      if (d0 <= 0 && d1 >= 0 && d1 - d0 > 1e-15) {
        return xs[i - 1] + (-d0 / (d1 - d0)) * (xs[i] - xs[i - 1]);
      }
    }
    return null;
  }

  function analyzePorometrySample(raw, opts) {
    const unitScale = opts.pUnit === "psi" ? 0.06894757 : opts.pUnit === "kpa" ? 0.01 : 1.0;
    const sizeFactor = 0.04 * opts.gamma * Math.cos((opts.theta * Math.PI) / 180);
    const pBar = raw.p.map((v) => v * unitScale);
    const wetS = lowessSmooth(pBar, raw.wet, opts.smoothFrac).map((v) => Math.max(0, v));
    const dryS = lowessSmooth(pBar, raw.dry, opts.smoothFrac).map((v) => Math.max(1e-9, v));
    const halfDry = dryS.map((v) => 0.5 * v);
    const dry98 = dryS.map((v) => 0.98 * v);
    const diams = pBar.map((p) => sizeFactor / p);
    const cumRaw = wetS.map((w, i) => Math.min(100, Math.max(0, (100 * w) / dryS[i])));
    const cumMono = [];
    let rmax = 0;
    for (const c of cumRaw) { rmax = Math.max(rmax, c); cumMono.push(rmax); }

    const pMfp = findCrossingX(pBar, wetS, halfDry);
    const dMfp = pMfp ? sizeFactor / pMfp : null;
    const pMin = findCrossingX(pBar, wetS, dry98);
    const dMin = pMin ? sizeFactor / pMin : null;

    const n = pBar.length;
    const d1 = new Array(n).fill(0), d2 = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const dp = pBar[i + 1] - pBar[i - 1];
      if (dp > 0) d1[i] = (wetS[i + 1] - wetS[i - 1]) / dp;
    }
    for (let i = 2; i < n - 2; i++) {
      const dp = pBar[i + 1] - pBar[i - 1];
      if (dp > 0) d2[i] = (d1[i + 1] - d1[i - 1]) / dp;
    }
    let bpIdx = -1, bestD2 = -Infinity;
    for (let i = 2; i < n - 2; i++) {
      if (cumRaw[i] >= 0.2 && cumRaw[i] <= 25 && (!pMfp || pBar[i] < pMfp)) {
        if (d2[i] > bestD2) { bestD2 = d2[i]; bpIdx = i; }
      }
    }
    const pBp = bpIdx >= 0 ? pBar[bpIdx] : findCrossingX(pBar, cumRaw, new Array(n).fill(1.0));
    const dBp = pBp ? sizeFactor / pBp : null;

    const diffFlow = new Array(n).fill(0), hpW = new Array(n).fill(0);
    for (let i = 1; i < n; i++) {
      const df = Math.max(0, cumMono[i] - cumMono[i - 1]);
      diffFlow[i] = df;
      const dMid = 0.5 * (diams[i - 1] + diams[i]);
      hpW[i] = (df * (dryS[i] / pBar[i])) / Math.pow(Math.max(dMid, 1e-6), 4);
    }
    const sumHp = hpW.reduce((a, b) => a + b, 0);
    const diffNum = hpW.map((w) => (sumHp > 0 ? (100 * w) / sumHp : 0));

    const idxS = diams.map((d, i) => [d, i]).sort((u, v) => u[0] - v[0]);
    const ds = idxS.map((u) => u[0]);
    const dfSorted = idxS.map((u) => diffFlow[u[1]]);
    const dnSorted = idxS.map((u) => diffNum[u[1]]);
    const psdSmoothFrac = Math.max(0, opts.psdSmoothFrac || 0);
    let psdD = ds, psdDiffFlow = dfSorted, psdDiffNum = dnSorted;
    if (psdSmoothFrac > 0 && ds.length >= 5) {
      const dLo = ds[0], dHi = ds[ds.length - 1], dSpan = Math.max(1e-6, dHi - dLo);
      const sigma = Math.max(0.008 * dHi, psdSmoothFrac * 0.35 * dSpan);
      const inv2s2 = 1 / (2 * sigma * sigma);
      const M = 140;
      psdD = [];
      psdDiffFlow = [];
      psdDiffNum = [];
      for (let m = 0; m < M; m++) {
        const dg = dLo + (dSpan * m) / (M - 1);
        let sw = 0, sf = 0, sn = 0;
        for (let k = 0; k < ds.length; k++) {
          const dist = dg - ds[k];
          const w = Math.exp(-dist * dist * inv2s2);
          sw += w;
          sf += w * dfSorted[k];
          sn += w * dnSorted[k];
        }
        psdD.push(dg);
        psdDiffFlow.push(sw > 1e-12 ? sf / sw : 0);
        psdDiffNum.push(sw > 1e-12 ? sn / sw : 0);
      }
    }

    const spp = pBar.reduce((a, p) => a + p * p, 0);
    const spq = pBar.reduce((a, p, i) => a + p * dryS[i], 0);
    const slope = spp > 0 ? spq / spp : 0;
    const gasPerm = slope / opts.areaCm2;
    const kDarcyUm2 = ((slope * (1e-3 / 60) * 1.81e-5 * (opts.thicknessUm * 1e-6)) / ((opts.areaCm2 * 1e-4) * 1e5)) * 1e12;

    const diags = [];
    if (raw.meta && raw.meta.pressureDrop) {
      const pd = raw.meta.pressureDrop;
      diags.push({
        cls: "diag-err",
        txt: `Inlet gas pressure stalled at ${pd.peakBar.toFixed(2)} bar (dropped to ${pd.endBar.toFixed(2)} bar vs ${pd.targetBar.toFixed(2)} bar target) — check inlet supply >= P_max + 1.0 bar. Analyzed monotonic ramp up to ${pd.peakBar.toFixed(2)} bar.`,
      });
    }
    const maxFlow = Math.max(1e-9, ...wetS, ...dryS);
    let activePts = 0, wetGtDry = 0;
    for (let i = 0; i < n; i++) {
      if (Math.max(wetS[i], dryS[i]) > 0.02 * maxFlow) {
        activePts++;
        if (wetS[i] > dryS[i] * 1.05) wetGtDry++;
      }
    }
    if (activePts > 0 && wetGtDry / activePts >= 0.25) {
      const pctInv = Math.round((100 * wetGtDry) / activePts);
      diags.push({
        cls: "diag-err",
        txt: `Wet flow exceeds dry flow across ${pctInv}% of active points (peak wet ${Math.max(...wetS).toFixed(2)} vs dry ${Math.max(...dryS).toFixed(2)} L/min) — check for swelling/compaction, incomplete drying, swapped runs, or O-ring leak. PSD is not valid until Dry >= Wet.`,
      });
    } else if (wetGtDry > 0) {
      diags.push({
        cls: "diag-warn",
        txt: `Wet flow exceeds dry flow by >5% at ${wetGtDry} point(s) — check sample stretching or O-ring seal.`,
      });
    }
    if (cumRaw[0] > 5) diags.push({ cls: "diag-warn", txt: `Start pressure too high (wet flow starts at ${cumRaw[0].toFixed(1)}% of dry flow — increase Max Pore setting).` });
    if (cumRaw[n - 1] < 95) diags.push({ cls: "diag-warn", txt: `End pressure too low (wet flow reaches ${cumRaw[n - 1].toFixed(1)}% < 98% — decrease Min Pore setting).` });
    if (pBp && pBar[0] < 0.4 * pBp) diags.push({ cls: "diag-info", txt: `Start pressure (${pBar[0].toFixed(3)} bar) < 40% of P_bp (${pBp.toFixed(3)} bar). Setting start ~70% P_bp improves resolution.` });
    if (!diags.length) diags.push({ cls: "diag-ok", txt: `Ideal S-curve: clean Bubble Point, sharp MFP transition, and ≥98% convergence (inlet supply ≥ ${Math.max(3, Math.max(...pBar) + 1).toFixed(1)} bar).` });

    return {
      id: raw.id,
      name: raw.name,
      color: raw.color,
      pBar, wetS, dryS, halfDry, diams, cumMono, diffFlow, diffNum,
      psdD, psdDiffFlow, psdDiffNum,
      dBp, pBp, dMfp, pMfp, dMin, pMin,
      ratioBpMfp: dBp && dMfp ? dBp / dMfp : null,
      gasPerm, kDarcyUm2, sizeFactor, diags,
    };
  }

  function parsePorFile(text, fallbackName = "Porometer Sample") {
    const lines = String(text).split(/\r?\n/);
    const kv = {};
    const sections = {};
    let cur = null;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("[") && line.endsWith("]")) {
        cur = line.slice(1, -1);
        if (cur.startsWith("#")) sections[cur] = [];
        continue;
      }
      if (!cur) continue;
      if (cur.startsWith("#")) {
        const v = Number(line);
        if (Number.isFinite(v)) sections[cur].push(v);
      } else {
        const eq = line.indexOf("=");
        if (eq > 0) kv[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
      }
    }
    const pSet = sections["#PressureWet"] || sections["#PressureDry"] || [];
    const pWet = (sections["#RealPressureWet"] && sections["#RealPressureWet"].length) ? sections["#RealPressureWet"] : pSet;
    const fWet = sections["#RawFlowWet"] || [];
    const fDry = sections["#RawFlowDry"] || [];
    const n = Math.min(pWet.length, fWet.length, fDry.length);
    if (n < 5) return null;

    let peakIdx = 0;
    for (let i = 1; i < n; i++) {
      if (pWet[i] > pWet[peakIdx]) peakIdx = i;
    }
    const peakBar = pWet[peakIdx];
    const endBar = pWet[n - 1];
    const targetBar = pSet.length ? Math.max(...pSet) : peakBar;
    const hasDrop = (peakIdx < n - 3 && endBar < peakBar * 0.96) || (targetBar > 0 && peakBar < targetBar * 0.90);
    const useN = hasDrop && peakIdx >= 5 ? peakIdx + 1 : n;

    const rows = [];
    for (let i = 0; i < useN; i++) {
      if (pWet[i] > 0) rows.push([pWet[i], Math.max(0, fWet[i]), Math.max(0, fDry[i])]);
    }
    if (rows.length < 5) return null;
    rows.sort((a, b) => a[0] - b[0]);

    const numOrNull = (s) => { const v = Number(s); return Number.isFinite(v) && v > 0 ? v : null; };
    return {
      name: kv.SampleID || fallbackName,
      p: rows.map((r) => r[0]),
      wet: rows.map((r) => r[1]),
      dry: rows.map((r) => r[2]),
      meta: {
        gamma: numOrNull(kv.SurfaceTens),
        theta: Number.isFinite(Number(kv.ContactAng)) ? Math.max(0, Number(kv.ContactAng)) : null,
        areaCm2: numOrNull(kv.SampleHA),
        thicknessUm: numOrNull(kv.SampleThk),
        fluidName: kv.FluidName || null,
        smoothPoreSize: numOrNull(kv.SmoothPoreSize),
        pressureDrop: hasDrop ? { peakBar, endBar, targetBar } : null,
      },
    };
  }

  function pearsonR(xs, ys) {
    const n = xs.length;
    if (n < 3) return null;
    const mx = xs.reduce((a, b) => a + b, 0) / n;
    const my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
    }
    return sxx > 1e-15 && syy > 1e-15 ? sxy / Math.sqrt(sxx * syy) : null;
  }

  MW.math = {
    PROBE_DB,
    erf,
    waterGammaIAPWS,
    computeSfeWithUncertainty,
    replicateStats,
    predictLepBar,
    reverseEstimateCfpWindow,
    detectBreakthrough,
    analyzePorometrySample,
    parsePorFile,
    pearsonR,
  };
})(window);
