/* =========================================================================
   Mechanism: Photothermal Membrane Distillation (PMD) horizontal cutaway.
   Driver variable theta = one tracked solar-evaporation cycle (0..360 deg).
   Closed-form energy balance couples solar irradiance (0.5..5.0 suns) to
   localized interfacial peak temperature T_fm > T_f,bulk and Antoine flux.
   ========================================================================= */
import { HUES, mod, clamp01, smooth, D2R } from '../kit.js';

// ---------- coupled solar-thermal PMD energy balance ----------
const TF_BULK = 25;         // ambient saline feed temperature (deg C)
const TC = 20;              // cold permeate / cooling base temperature (deg C)
const AW_SEAWATER = 0.981;  // water activity for 3.5 wt% NaCl feed
const ALPHA_SOL = 0.94;     // broadband solar absorptance of absorber coating
const HF = 18;              // feed convection heat-loss coeff (W m^-2 K^-1)
const HP = 160;             // permeate-side cooling coeff (W m^-2 K^-1)
const UM = 22;              // membrane conductive heat-loss coeff (W m^-2 K^-1)
const CM = 0.24;            // membrane mass-transfer coeff (kg m^-2 h^-1 kPa^-1)
const HFG_CONV = 666.7;     // W m^-2 per LMH (h_fg = 2400 kJ/kg)
const COLLECT_START = 6;
const COLLECT_MAX = 50;

function solarSuns(s) {
  return 0.5 + 4.5 * clamp01(s?.input ?? 0.333); // 0.5..5.0 suns (default 2.0 suns)
}

function antoineKPa(tempC) {
  return 0.133322 * Math.pow(10, 8.07131 - 1730.63 / (233.426 + tempC));
}

function calcPmdMetrics(suns) {
  const qSol = ALPHA_SOL * suns * 1000;
  let lo = TF_BULK;
  let hi = 95;
  let tfm = 50;
  let tpm = 24;
  let dpv = 0;
  let flux = 0;

  for (let it = 0; it < 18; it++) {
    tfm = 0.5 * (lo + hi);
    tpm = TC + 2;
    for (let j = 0; j < 4; j++) {
      dpv = Math.max(0, AW_SEAWATER * antoineKPa(tfm) - antoineKPa(tpm));
      flux = CM * dpv;
      tpm = TC + (UM * (tfm - tpm) + HFG_CONV * flux) / HP;
    }
    const qOut = HF * (tfm - TF_BULK) + UM * (tfm - tpm) + HFG_CONV * flux;
    if (qOut < qSol) lo = tfm;
    else hi = tfm;
  }

  dpv = Math.max(0, AW_SEAWATER * antoineKPa(tfm) - antoineKPa(tpm));
  flux = CM * dpv;
  const etaSol = (HFG_CONV * flux) / (suns * 1000);
  return { suns, tfm, tpm, dpv, flux, etaSol };
}

function tempProfile(u, suns) {
  const m = calcPmdMetrics(suns);
  const x = clamp01(u);
  if (x < 0.28) return TF_BULK + (m.tfm - TF_BULK) * Math.pow(x / 0.28, 2.0);
  if (x < 0.62) return m.tfm - (m.tfm - m.tpm) * ((x - 0.28) / 0.34);
  return m.tpm - (m.tpm - TC) * ((x - 0.62) / 0.38);
}

function boundsOf(s) {
  const u = clamp01((solarSuns(s) - 0.5) / 4.5);
  return [
    0,
    Math.round(92 - 16 * u),
    Math.round(188 - 26 * u),
    Math.round(284 - 16 * u),
  ];
}

// ---------- horizontal cell geometry constants ----------
const SX0 = -2.05;
const SX1 = 1.70;
const SW = SX1 - SX0;
const SXC = (SX0 + SX1) / 2;
const SD = 1.54;

const COOL_Y0 = 0.80, COOL_Y1 = 0.98;
const PERM_Y0 = 0.98, PERM_Y1 = 1.66;
const MEM_Y0 = 1.66, MEM_Y1 = 2.12;
const ABS_Y0 = 2.12, ABS_Y1 = 2.26;
const FEED_Y0 = 2.26, FEED_Y1 = 2.90;
const WIN_Y0 = 2.90, WIN_Y1 = 3.06;

const PORE_XS = [-1.60, -1.00, -0.40, 0.20, 0.80, 1.40];
const PORE_W = 0.12;
const TRACK_PORE_X = PORE_XS[2];
const FLASK_X = 3.35;
const FLASK_R = 0.50;
const FLASK_Y0 = 0.16;
const FLASK_H = 2.04;

const C = { solar: HUES.red, evap: HUES.ochre, vap: HUES.blue, out: HUES.grey };

export default {
  id: 'pmd',
  meta: {
    badge: '3D PMD',
    pageTitle: 'Photothermal Membrane Distillation (PMD)',
    shortTitle: 'Photothermal Membrane Distillation (PMD)',
    fig: 'Fig. 04',
    caption: 'Solar-driven PMD · optical quartz window · photothermal absorber · localized heating',
    title: 'Photothermal Membrane Distillation (PMD)',
    lede: 'Localized solar absorption heats only the membrane interface while bulk brine stays near ambient temperature.',
    titleBlock: { title: 'Solar PMD cell', dwg: 'MD-PM-004', scale: 'NTS' },
    alt: 'Interactive 3D cutaway of a horizontal Photothermal Membrane Distillation cell under solar illumination',
    siblings: [
      { id: 'wgmd', label: 'WGMD' },
      { id: 'pmd', label: 'Photothermal MD' },
    ],
    layout: 'sheet',
  },
  cycle: 360,
  start: 20,
  phases: [
    {
      name: 'Solar absorb',
      nick: 'heat',
      list: 'Absorb',
      short: 'SOLAR',
      key: 'Photothermal heat',
      color: C.solar,
      text: 'Collimated sunlight passes through the optical quartz window and ambient feed brine without heating the bulk liquid. Broadband carbon/MXene coating converts 94% of incident light into intense localized heat at the membrane top face.',
    },
    {
      name: 'Surface evap',
      nick: 'boil',
      list: 'Evaporate',
      short: 'EVAP',
      key: 'Interfacial evap',
      color: C.evap,
      text: 'Localized interfacial temperature rises well above the 25 °C feed bulk, driving rapid evaporation right at the hydrophobic pore menisci while dissolved salt ions bounce back into the saline channel.',
    },
    {
      name: 'Vapour cross',
      nick: 'cross',
      list: 'Diffuse',
      short: 'VAPOUR',
      key: 'Pore diffusion',
      color: C.vap,
      text: 'Pure water vapour diffuses downward through the air-filled porous PVDF support from the hot absorber interface to the cooler underside, isolating heat where evaporation actually happens.',
    },
    {
      name: 'Condense out',
      nick: 'collect',
      list: 'Collect',
      short: 'COLLECT',
      key: 'Distillate out',
      color: C.out,
      text: 'Vapour condenses inside the cooled permeate channel above the finned copper baseplate and flows through the distillate tube into the graduated cylinder.',
    },
  ],
  bounds: boundsOf,
  instances: { count: 1, label: 'Solar Cell', short: 'PMD', offset: [0] },
  driver: {
    inputLabel: 'Solar irradiance',
    inputHint: 'Adjusts incident sunlight (0.5 to 5.0 suns) for localized photothermal heating.',
    input: 0.333,
    start: calcPmdMetrics(2.0).flux,
    target: (x) => calcPmdMetrics(0.5 + 4.5 * x).flux,
    inputFormat: (x) => `${(0.5 + 4.5 * x).toFixed(1)} suns`,
    inertia: 2.2,
    degPerSec: (flux) => 22 + flux * 28,
  },
  speeds: [4, 2, 1],
  speed: 2,
  gauge: {
    max: 6,
    red: 4.8,
    minor: 0.25,
    major: 1,
    label: 'FLUX · LMH',
    unit: 'LMH',
    value: (s) => s.rate,
    readout: (v) => v.toFixed(2),
  },
  plot: {
    label: 'Temperature across cell',
    x: (phi) => phi / 360,
    y: (phi, s) => tempProfile(phi / 360, solarSuns(s)),
    yUnit: '°C',
    xTicks: ['feed', 'photothermal', 'permeate'],
    yMin: 80,
  },
  chart: {
    label: 'Transport cycle',
    note: 'Peak interfacial temperature exceeds bulk brine (25 °C); raise Solar irradiance to accelerate flux.',
    markers: [
      { at: (s) => boundsOf(s)[1], kind: 'tick' },
      { at: (s) => boundsOf(s)[2], kind: 'tick' },
    ],
  },
  layers: [
    { key: 'solar', label: 'Sunlight', on: true },
    { key: 'housing', label: 'Housing', on: true },
    { key: 'flow', label: 'Flow', on: true },
    { key: 'heat', label: 'Heat arrows', on: true },
  ],
  actions: [{ label: 'Drain flask', run: (s) => { s.mech.draining = true; } }],
  view: {
    target: [0.45, 2.15, 0],
    dir: [1.4, 1.45, 5.9],
    radius: 3.45,
    radiusFigure: 3.7,
    radiusCompact: 4.2,
    minDist: 5.5,
    maxDist: 36,
    box: [[-2.75, 0, -1.0], [4.0, 4.35, 1.0]],
  },
  compactCallouts: [1, 2, 5, 6, 12],

  build(kit, { state }) {
    const { THREE, part, ghost, ghostRings, toon, M, lineMat, inkRing, stream, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);

    state.mech.collected = COLLECT_START;
    state.mech.draining = false;

    const solarGroup = new THREE.Group();
    const housingGroup = new THREE.Group();
    const flowGroup = new THREE.Group();
    const heatGroup = new THREE.Group();
    root.add(solarGroup, housingGroup, flowGroup, heatGroup);

    const C_SOLAR = new THREE.Color(C.solar);
    const C_EVAP = new THREE.Color(C.evap);
    const C_VAP = new THREE.Color(C.vap);
    const C_OUT = new THREE.Color(C.out);
    const C_ABS_BASE = new THREE.Color('#8f98a7');
    const C_ABS_HOT = new THREE.Color('#dc2626');
    const C_FEED_COOL = new THREE.Color('#5698eb');
    const C_FEED_WARM = new THREE.Color('#d97706');
    const tmpColor = new THREE.Color();

    /* ---------- ground line, baseplate, stand & tie-bolts ---------- */
    root.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.3, 0, 0), new THREE.Vector3(4.3, 0, 0)]),
      lineMat,
    ));

    const basePlate = part(new THREE.BoxGeometry(SW + 0.40, 0.16, SD + 0.36), M.dark);
    basePlate.position.set(SXC, 0.08, 0);
    root.add(basePlate);

    [-1.45, 1.10].forEach((fx) => {
      const foot = part(new THREE.BoxGeometry(0.42, 0.64, SD + 0.10), M.steel);
      foot.position.set(fx, 0.48, 0);
      root.add(foot);
    });

    const flaskPad = part(new THREE.CylinderGeometry(0.64, 0.68, 0.16, 40), M.steel);
    flaskPad.position.set(FLASK_X, 0.08, 0);
    root.add(flaskPad);

    // 4 vertical stainless clamping tie-bolts
    [SX0 - 0.14, SX1 + 0.14].forEach((bx) => {
      [-0.84, 0.84].forEach((bz) => {
        const bolt = part(new THREE.CylinderGeometry(0.048, 0.048, 2.52, 14), M.steel);
        bolt.position.set(bx, 1.91, bz);
        root.add(bolt);
        [0.68, 3.14].forEach((ny) => {
          const nut = part(new THREE.CylinderGeometry(0.09, 0.09, 0.11, 6), M.dark);
          nut.position.set(bx, ny, bz);
          root.add(nut);
        });
      });
    });

    /* ---------- Solar Simulator Hood & Collimated Sunbeams ---------- */
    const hoodFrame = part(new THREE.BoxGeometry(SW + 0.16, 0.16, 1.18), M.steel);
    hoodFrame.position.set(SXC, 4.24, 0);
    solarGroup.add(hoodFrame);

    const lampStripMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 });
    const lampStrip = new THREE.Mesh(new THREE.BoxGeometry(SW - 0.24, 0.05, 0.90), lampStripMat);
    lampStrip.position.set(SXC, 4.14, 0);
    solarGroup.add(lampStrip);

    const beamMats = PORE_XS.map((px) => {
      const bm = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.16, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 4.12 - ABS_Y1, 16, 1, true), bm);
      beam.position.set(px, (4.12 + ABS_Y1) / 2, 0.24);
      beam.renderOrder = 2;
      solarGroup.add(beam);
      return bm;
    });

    const solarStreams = [-1.28, -0.20, 0.88].map((sx) => stream([
      new THREE.Vector3(sx, 4.12, 0.36),
      new THREE.Vector3(sx, 3.30, 0.36),
      new THREE.Vector3(sx, ABS_Y1 + 0.04, 0.36),
    ], C.evap, { parent: solarGroup, count: 14, size: 5.5 }));

    /* ---------- Optical Quartz Window (top cover) ---------- */
    const winH = WIN_Y1 - WIN_Y0;
    const winYC = (WIN_Y0 + WIN_Y1) / 2;
    const winGlass = part(new THREE.BoxGeometry(SW - 0.12, winH, SD - 0.12), M.glass, { edges: false, outline: false });
    winGlass.position.set(SXC, winYC, 0);
    housingGroup.add(winGlass);

    // Steel bezel rails framing the optical window
    [SX0 - 0.04, SX1 + 0.04].forEach((rx) => {
      const rail = part(new THREE.BoxGeometry(0.14, winH + 0.04, SD + 0.08), M.dark);
      rail.position.set(rx, winYC, 0);
      housingGroup.add(rail);
    });
    [-SD / 2, SD / 2].forEach((rz) => {
      const rail = part(new THREE.BoxGeometry(SW + 0.22, winH + 0.04, 0.08), M.dark);
      rail.position.set(SXC, winYC, rz);
      housingGroup.add(rail);
    });

    /* ---------- Ambient Saline Feed Channel (horizontal flow) ---------- */
    const feedH = FEED_Y1 - FEED_Y0;
    const feedYC = (FEED_Y0 + FEED_Y1) / 2;
    const feedShell = ghost(new THREE.BoxGeometry(SW, feedH, SD));
    feedShell.position.set(SXC, feedYC, 0);
    housingGroup.add(feedShell);

    const feedFluidMat = new THREE.MeshBasicMaterial({
      color: C_FEED_COOL.clone(),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const feedFluid = new THREE.Mesh(
      new THREE.BoxGeometry(SW - 0.04, feedH - 0.03, SD - 0.04),
      feedFluidMat,
    );
    feedFluid.position.set(SXC, feedYC, 0);
    feedFluid.renderOrder = 1;
    flowGroup.add(feedFluid);

    // Feed inlet (left) & retentate outlet (right)
    const feedInCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.72, feedYC, 0),
      new THREE.Vector3(SX0 - 0.25, feedYC, 0),
      new THREE.Vector3(SX0 + 0.08, feedYC, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedInCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedInCurve, 0.085, 3));

    const retOutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(SX1 - 0.08, feedYC, 0),
      new THREE.Vector3(SX1 + 0.25, feedYC, 0),
      new THREE.Vector3(2.38, feedYC, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(retOutCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(retOutCurve, 0.085, 3));

    const feedStream = stream([
      new THREE.Vector3(-2.65, feedYC, 0.14),
      new THREE.Vector3(-1.40, feedYC + 0.06, 0.22),
      new THREE.Vector3(-0.20, feedYC - 0.06, 0.22),
      new THREE.Vector3(1.00, feedYC + 0.04, 0.20),
      new THREE.Vector3(2.32, feedYC, 0.14),
    ], C.vap, { parent: flowGroup, count: 40, size: 6.0 });

    // Rejected salt ions bouncing above the photothermal coating
    const saltIons = [-1.45, -0.75, -0.05, 0.65, 1.32].map((sx, idx) => {
      const ion = part(new THREE.SphereGeometry(0.048, 14, 10), M.ceramic, { outline: false });
      ion.position.set(sx, FEED_Y0 + 0.18, 0.42);
      flowGroup.add(ion);
      return { mesh: ion, x0: sx, phase: idx * 0.2 };
    });

    /* ---------- Photothermal Absorber Layer (localized interfacial heating) ---------- */
    const absH = ABS_Y1 - ABS_Y0;
    const absYC = (ABS_Y0 + ABS_Y1) / 2;
    const absorberMat = toon('#8f98a7');

    // Segmented coating matching the porous membrane beneath so pore openings remain unobstructed
    const segBounds = [SX0];
    PORE_XS.forEach((px) => segBounds.push(px - PORE_W / 2, px + PORE_W / 2));
    segBounds.push(SX1);

    for (let k = 0; k < segBounds.length; k += 2) {
      const xA = segBounds[k], xB = segBounds[k + 1], segW = xB - xA;
      if (segW > 0.01) {
        const ab = part(new THREE.BoxGeometry(segW, absH, SD - 0.04), absorberMat);
        ab.position.set((xA + xB) / 2, absYC, 0);
        root.add(ab);
      }
    }

    const localizedGlowMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const localizedGlow = new THREE.Mesh(new THREE.BoxGeometry(SW - 0.04, 0.08, SD - 0.04), localizedGlowMat);
    localizedGlow.position.set(SXC, ABS_Y1 + 0.01, 0);
    localizedGlow.renderOrder = 3;
    heatGroup.add(localizedGlow);

    // Localized interfacial heat arrows pointing into evaporation menisci
    const heatMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.85 });
    const heatArrows = PORE_XS.map((px) => {
      const g = new THREE.Group();
      g.position.set(px, ABS_Y1 + 0.08, 0.78);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 10), heatMat);
      shaft.position.y = 0.06;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.056, 0.14, 12).rotateZ(Math.PI), heatMat);
      tip.position.y = -0.10;
      g.add(shaft, tip);
      heatGroup.add(g);
      return g;
    });

    /* ---------- Hydrophobic Microporous PVDF Support (6 vertical cutaway pores) ---------- */
    const memH = MEM_Y1 - MEM_Y0;
    const memYC = (MEM_Y0 + MEM_Y1) / 2;
    for (let k = 0; k < segBounds.length; k += 2) {
      const xA = segBounds[k], xB = segBounds[k + 1], segW = xB - xA;
      if (segW > 0.01) {
        const blk = part(new THREE.BoxGeometry(segW, memH, SD - 0.04), M.ceramic);
        blk.position.set((xA + xB) / 2, memYC, 0);
        root.add(blk);
      }
    }
    const memBack = part(new THREE.BoxGeometry(SW - 0.04, memH - 0.02, 0.42), M.alloy, { outline: false });
    memBack.position.set(SXC, memYC, -0.54);
    root.add(memBack);

    const vapourStreams = PORE_XS.map((px) => {
      const men = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 14, 10, 0, Math.PI, 0, Math.PI),
        M.glass,
      );
      men.rotation.x = Math.PI / 2;
      men.scale.set(1.0, 2.2, 0.75);
      men.position.set(px, MEM_Y1, 0.56);
      flowGroup.add(men);

      return stream([
        new THREE.Vector3(px, MEM_Y1 - 0.01, 0.44),
        new THREE.Vector3(px, memYC, 0.44),
        new THREE.Vector3(px, MEM_Y0 + 0.01, 0.44),
      ], C.evap, { parent: flowGroup, count: 10, size: 5.5 });
    });

    /* ---------- Permeate Condensation Channel & Copper Cooling Base ---------- */
    const permH = PERM_Y1 - PERM_Y0;
    const permYC = (PERM_Y0 + PERM_Y1) / 2;
    const permShell = ghost(new THREE.BoxGeometry(SW, permH, SD));
    permShell.position.set(SXC, permYC, 0);
    housingGroup.add(permShell);

    const permFluidMat = new THREE.MeshBasicMaterial({
      color: C_VAP.clone(),
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
    });
    const permFluid = new THREE.Mesh(
      new THREE.BoxGeometry(SW - 0.04, permH - 0.03, SD - 0.04),
      permFluidMat,
    );
    permFluid.position.set(SXC, permYC, 0);
    permFluid.renderOrder = 2;
    flowGroup.add(permFluid);

    const coolPlate = part(new THREE.BoxGeometry(SW + 0.16, COOL_Y1 - COOL_Y0, SD + 0.12), M.copper);
    coolPlate.position.set(SXC, (COOL_Y0 + COOL_Y1) / 2, 0);
    root.add(coolPlate);

    for (let f = -2; f <= 2; f++) {
      const fin = part(new THREE.BoxGeometry(0.10, 0.14, SD - 0.16), M.copper, { outline: false });
      fin.position.set(SXC + f * 0.68, COOL_Y0 - 0.07, 0);
      root.add(fin);
    }

    const outCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(SX1 - 0.05, permYC, 0),
      new THREE.Vector3(2.20, 1.38, 0.06),
      new THREE.Vector3(2.80, 2.38, 0.08),
      new THREE.Vector3(FLASK_X, 2.32, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(outCurve, 44, 0.07, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(outCurve, 0.07, 5));

    const permeateStream = stream([
      new THREE.Vector3(SX0 + 0.30, permYC + 0.12, 0.22),
      new THREE.Vector3(SXC, permYC, 0.22),
      ...outCurve.getPoints(14),
      new THREE.Vector3(FLASK_X, 1.82, 0),
    ], C.vap, { parent: flowGroup, count: 38, size: 5.5 });

    /* ---------- Graduated Distillate Cylinder ---------- */
    const flaskGlass = part(new THREE.CylinderGeometry(FLASK_R, FLASK_R, FLASK_H, 40, 1, true), M.glass, { edges: false, outline: false });
    flaskGlass.position.set(FLASK_X, FLASK_Y0 + FLASK_H / 2, 0);
    root.add(flaskGlass);

    const flaskGhost = ghost(new THREE.CylinderGeometry(FLASK_R + 0.005, FLASK_R + 0.005, FLASK_H, 40, 1, true));
    flaskGhost.position.copy(flaskGlass.position);
    root.add(flaskGhost);

    [FLASK_Y0, FLASK_Y0 + FLASK_H].forEach((y) => {
      const r = inkRing(FLASK_R + 0.006, y, lineMat, 48);
      r.position.x = FLASK_X;
      root.add(r);
    });

    const gradPts = [];
    for (let m = 1; m <= 8; m++) {
      const gy = FLASK_Y0 + (m / 9) * (FLASK_H - 0.15);
      const halfSpan = m % 2 === 0 ? 0.11 : 0.065;
      gradPts.push(
        new THREE.Vector3(FLASK_X - halfSpan, gy, FLASK_R + 0.01),
        new THREE.Vector3(FLASK_X + halfSpan, gy, FLASK_R + 0.01),
      );
    }
    root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gradPts), lineMat));

    const distillateMat = new THREE.MeshBasicMaterial({
      color: C_VAP.clone(),
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    const distillateCol = new THREE.Mesh(
      new THREE.CylinderGeometry(FLASK_R - 0.02, FLASK_R - 0.02, 1, 36).translate(0, 0.5, 0),
      distillateMat,
    );
    distillateCol.position.set(FLASK_X, FLASK_Y0 + 0.01, 0);
    distillateCol.renderOrder = 3;
    root.add(distillateCol);

    const meniscusRing = inkRing(FLASK_R - 0.02, 0, lineMat, 40);
    meniscusRing.position.x = FLASK_X;
    root.add(meniscusRing);

    /* ---------- Tracked water-vapour parcel & interfacial evaporation pulse ---------- */
    const parcelMat = toon(C.solar);
    const parcel = new THREE.Mesh(new THREE.SphereGeometry(0.082, 18, 14), parcelMat);
    const parcelEdge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, (_, k) => {
          const a = (k / 24) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 0.108, Math.sin(a) * 0.108, 0);
        }),
      ),
      lineMat,
    );
    parcel.add(parcelEdge);
    parcel.renderOrder = 6;
    flowGroup.add(parcel);

    const pulseMat = new THREE.LineBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0 });
    const evapPulse = inkRing(0.14, 0, pulseMat, 32);
    evapPulse.position.set(TRACK_PORE_X, ABS_Y1, 0.44);
    flowGroup.add(evapPulse);

    /* ---------- pose(theta, dt, state) ---------- */
    let lastTheta = state.theta;
    const pVec = new THREE.Vector3();

    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < 180 ? dTheta : 0;

      const suns = solarSuns(s);
      const met = calcPmdMetrics(suns);
      const b = boundsOf(s);
      const phi = s.phi[0];
      const uS = clamp01((suns - 0.5) / 4.5);

      if (step > 0 && !s.mech.draining) {
        s.mech.collected = Math.min(COLLECT_MAX, (s.mech.collected ?? COLLECT_START) + (step / 360) * (met.flux * 0.45));
      }
      if (s.mech.draining) {
        s.mech.collected = Math.max(0, (s.mech.collected ?? 0) - dt * 32);
        if (s.mech.collected <= 0.01) {
          s.mech.collected = 0;
          s.mech.draining = false;
        }
      }

      const adv = Math.max(0, step) / 360;
      const fluxBoost = 0.60 + met.flux / 4.0;
      feedStream.advance(adv * 0.65);
      permeateStream.advance(adv * 0.72 * fluxBoost);
      solarStreams.forEach((ss, idx) => ss.advance(adv * (0.9 + idx * 0.08) * (0.65 + uS * 0.85)));
      vapourStreams.forEach((vs, idx) => vs.advance(adv * (0.85 + idx * 0.04) * fluxBoost));

      const vis = clamp01(0.55 + 0.42 * fluxBoost);
      feedStream.mat.opacity = vis;
      permeateStream.mat.opacity = vis;
      vapourStreams.forEach((vs) => { vs.mat.opacity = vis; });
      solarStreams.forEach((ss) => { ss.mat.opacity = clamp01(0.45 + 0.55 * uS); });

      // Localized heating visualization
      beamMats.forEach((bm) => { bm.opacity = 0.08 + 0.24 * uS; });
      lampStripMat.opacity = 0.38 + 0.58 * uS;
      absorberMat.color.copy(tmpColor.copy(C_ABS_BASE).lerp(C_ABS_HOT, 0.2 + 0.8 * uS));
      localizedGlowMat.opacity = 0.14 + 0.36 * uS;
      feedFluidMat.color.copy(tmpColor.copy(C_FEED_COOL).lerp(C_FEED_WARM, 0.12 + 0.25 * uS));
      heatArrows.forEach((ar) => { ar.scale.set(1, 0.75 + 0.45 * uS, 1); });
      heatMat.opacity = 0.45 + 0.48 * uS;

      // Rejected salt ions near photothermal coating
      saltIons.forEach((ion) => {
        const cyc = mod(theta * 0.008 + ion.phase, 1);
        const bounce = Math.sin(cyc * Math.PI);
        ion.mesh.position.x = SX0 + 0.35 + ((ion.x0 - SX0 + cyc * 0.55) % (SW - 0.70));
        ion.mesh.position.y = ABS_Y1 + 0.07 + 0.38 * Math.pow(bounce, 1.3);
      });

      const colFrac = clamp01((s.mech.collected ?? COLLECT_START) / COLLECT_MAX);
      const colH = Math.max(0.02, colFrac * (FLASK_H - 0.16));
      distillateCol.scale.y = colH;
      meniscusRing.position.y = FLASK_Y0 + 0.01 + colH;

      // Tracked parcel across 4 PMD phases
      if (phi < b[1]) {
        const k = clamp01(phi / Math.max(1, b[1]));
        parcel.position.set(TRACK_PORE_X, 3.85 - (3.85 - ABS_Y1) * k, 0.44);
        parcelMat.color.copy(C_SOLAR);
        pulseMat.opacity = 0;
      } else if (phi < b[2]) {
        const k = clamp01((phi - b[1]) / Math.max(1, b[2] - b[1]));
        parcel.position.set(TRACK_PORE_X + 0.04 * Math.sin(k * Math.PI), ABS_Y1 - 0.10 * k, 0.44);
        parcelMat.color.copy(C_EVAP);
        evapPulse.scale.setScalar(0.6 + 1.5 * k);
        pulseMat.opacity = (1 - k) * 0.85;
      } else if (phi < b[3]) {
        const k = clamp01((phi - b[2]) / Math.max(1, b[3] - b[2]));
        parcel.position.set(TRACK_PORE_X, MEM_Y1 - memH * k, 0.44);
        parcelMat.color.copy(C_VAP);
        pulseMat.opacity = 0;
      } else {
        const k = clamp01((phi - b[3]) / Math.max(1, 360 - b[3]));
        if (k < 0.35) {
          const t = k / 0.35;
          parcel.position.set(TRACK_PORE_X + (SX1 - 0.05 - TRACK_PORE_X) * t, permYC, 0.44 * (1 - t));
        } else {
          outCurve.getPointAt((k - 0.35) / 0.65, pVec);
          parcel.position.copy(pVec);
        }
        parcelMat.color.copy(tmpColor.copy(C_VAP).lerp(C_OUT, 0.35));
        pulseMat.opacity = 0;
      }
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'solar') solarGroup.visible = on;
        if (key === 'housing') housingGroup.visible = on;
        if (key === 'flow') flowGroup.visible = on;
        if (key === 'heat') heatGroup.visible = on;
      },
      callouts: [
        { n: 1, name: 'Solar rays', at: (v) => v.set(-1.00, 3.65, 0.35) },
        { n: 2, name: 'Quartz optical window', at: (v) => v.set(-1.55, winYC, SD / 2) },
        { n: 3, name: 'Ambient brine inlet', at: (v) => v.set(-2.45, feedYC, 0.12) },
        { n: 4, name: 'Saline feed channel', at: (v) => v.set(-0.90, feedYC + 0.12, SD / 2) },
        { n: 5, name: 'Photothermal coating', at: (v) => v.set(-0.70, absYC, SD / 2) },
        { n: 6, name: 'Hydrophobic membrane', at: (v) => v.set(-1.30, memYC, SD / 2) },
        { n: 7, name: 'Vapour pores', at: (v) => v.set(TRACK_PORE_X, memYC, SD / 2) },
        { n: 8, name: 'Permeate channel', at: (v) => v.set(0.50, permYC, SD / 2) },
        { n: 9, name: 'Copper cooling base', at: (v) => v.set(-0.20, (COOL_Y0 + COOL_Y1) / 2, SD / 2) },
        { n: 10, name: 'Retentate outlet', at: (v) => v.set(2.10, feedYC, 0.12) },
        { n: 11, name: 'Permeate outlet tube', at: (v) => outCurve.getPointAt(0.55, v) },
        { n: 12, name: 'Distillate flask', at: (v) => v.set(FLASK_X, 1.25, FLASK_R) },
      ],
      readouts: [
        { label: 'Bulk feed / Cool base', value: () => `${TF_BULK} °C / ${TC} °C` },
        {
          label: 'Peak T_fm (interface)',
          value: ({ s }) => ({ text: `${calcPmdMetrics(solarSuns(s)).tfm.toFixed(1)} °C`, cls: 'hot' }),
        },
        { label: 'Vapour ΔP', value: ({ s }) => `${calcPmdMetrics(solarSuns(s)).dpv.toFixed(2)} kPa` },
        {
          label: 'Permeate flux',
          value: ({ s }) => ({ text: `${calcPmdMetrics(solarSuns(s)).flux.toFixed(2)} LMH`, cls: 'on' }),
        },
        {
          label: 'Solar eff. / Collected',
          value: ({ s }) => {
            const eff = Math.round(calcPmdMetrics(solarSuns(s)).etaSol * 100);
            const col = (s.mech.collected ?? COLLECT_START).toFixed(0);
            return { text: `${eff}% · ${col} mL`, cls: (s.mech.collected ?? 0) >= 45 ? 'hot' : '' };
          },
        },
      ],
    };
  },
};
