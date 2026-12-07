/* =========================================================================
   Mechanism: Water Gap Membrane Distillation (WGMD) flat-sheet cutaway.
   Driver variable theta = one tracked vapour-permeate cycle (0..360 deg).
   Phases shift dynamically as Feed temperature changes Antoine vapour pressure.
   Closed-form kinematics of theta only; collected volume lives in state.mech.
   ========================================================================= */
import { HUES, mod, clamp01, smooth, D2R } from '../kit.js';

// ---------- thermodynamic & mass-transfer model ----------
const TC = 20;                    // cold coolant bulk temperature (deg C)
const AW_SEAWATER = 0.981;        // water activity for 3.5 wt% NaCl feed
const COLLECT_START = 12;         // initial distillate in graduated cylinder (mL)
const COLLECT_MAX = 100;

function feedTemp(s) {
  return 45 + 40 * clamp01(s?.input ?? 0.5); // 45..85 deg C (default 65 deg C)
}

function antoineKPa(tempC) {
  return 0.133322 * Math.pow(10, 8.07131 - 1730.63 / (233.426 + tempC));
}

function calcMetrics(tf) {
  const tfm = tf - 0.14 * (tf - TC);           // hot feed-membrane interface
  const tpm = TC + 0.30 * (tf - TC);           // cold permeate-membrane interface
  const tplate = TC + 0.09 * (tf - TC);        // copper cooling plate surface
  const dpv = Math.max(0, AW_SEAWATER * antoineKPa(tfm) - antoineKPa(tpm));
  const flux = 1.05 * dpv;                     // LMH (kg m^-2 h^-1)
  const qVap = flux * 0.65;
  const qCond = 0.42 * Math.max(1, tfm - tpm);
  const eta = qVap / (qVap + qCond);
  return { tf, tfm, tpm, tplate, dpv, flux, eta };
}

function tempProfile(u, tf) {
  const m = calcMetrics(tf);
  const x = clamp01(u);
  if (x < 0.22) return tf - (tf - m.tfm) * Math.pow(x / 0.22, 1.8);
  if (x < 0.48) return m.tfm - (m.tfm - m.tpm) * ((x - 0.22) / 0.26);
  if (x < 0.78) return m.tpm - (m.tpm - m.tplate) * ((x - 0.48) / 0.30);
  return m.tplate - (m.tplate - TC) * ((x - 0.78) / 0.22);
}

function boundsOf(s) {
  const u = clamp01((feedTemp(s) - 45) / 40);
  return [
    0,
    Math.round(96 - 18 * u),
    Math.round(204 - 42 * u),
    Math.round(300 - 24 * u),
  ];
}

// ---------- cell geometry constants (scene units) ----------
const CELL_Y0 = 0.50;
const CELL_Y1 = 3.60;
const CELL_H = CELL_Y1 - CELL_Y0;
const CELL_YC = (CELL_Y0 + CELL_Y1) / 2;
const CELL_D = 1.56;
const FEED_X0 = -2.04, FEED_X1 = -1.16;
const MEM_X0 = -1.16, MEM_X1 = -0.76;
const GAP_X0 = -0.76, GAP_X1 = 0.10;
const PLATE_X0 = 0.10, PLATE_X1 = 0.30;
const COOL_X0 = 0.30, COOL_X1 = 1.14;
const PORE_YS = [0.88, 1.35, 1.82, 2.29, 2.76, 3.23];
const PORE_H = 0.11;
const TRACK_PORE_Y = PORE_YS[2];
const FLASK_X = 3.45;
const FLASK_R = 0.52;
const FLASK_Y0 = 0.16;
const FLASK_H = 2.25;

const C = { evap: HUES.red, vap: HUES.ochre, cond: HUES.blue, out: HUES.grey };

export default {
  id: 'wgmd',
  meta: {
    badge: '3D WGMD',
    pageTitle: 'Water Gap Membrane Distillation (WGMD)',
    shortTitle: 'Water Gap Membrane Distillation (WGMD)',
    fig: 'Fig. 03',
    caption: 'Flat-sheet WGMD · Hydrophobic PVDF · Stagnant Water Gap · Counter-Current Coolant',
    title: 'Water Gap Membrane Distillation (WGMD)',
    lede: 'Flat-sheet hydrophobic membrane · stagnant water gap · counter-current coolant',
    titleBlock: { title: 'WGMD test cell', dwg: 'MD-WG-003', scale: 'NTS' },
    alt: 'Interactive 3D cutaway of a Water Gap Membrane Distillation cell connected to a distillate cylinder',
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
      name: 'Evaporate',
      nick: 'boil',
      list: 'Evaporate',
      short: 'EVAP',
      key: 'Hot evaporation',
      color: C.evap,
      text: 'Hot saline water sweeps across the left face of the hydrophobic PVDF membrane. Liquid cannot enter the micron pores below the Liquid Entry Pressure, so salt stays behind while water evaporates at the meniscus.',
    },
    {
      name: 'Vapour cross',
      nick: 'cross',
      list: 'Diffuse',
      short: 'VAPOUR',
      key: 'Pore diffusion',
      color: C.vap,
      text: 'Driven by the exponential Antoine vapour pressure difference, pure water vapour diffuses through the air-filled membrane pores from hot to cold. Dissolved salts and non-volatile ions remain completely rejected in the brine.',
    },
    {
      name: 'Gap condense',
      nick: 'condense',
      list: 'Condense',
      short: 'CONDENSE',
      key: 'Water gap',
      color: C.cond,
      text: 'Vapour meets the stagnant permeate water layer filling the internal gap and condenses immediately. Latent heat conducts straight through the thin water film into the copper cooling plate and counter-current coolant.',
    },
    {
      name: 'Distillate out',
      nick: 'collect',
      list: 'Collect',
      short: 'COLLECT',
      key: 'Permeate overflow',
      color: C.out,
      text: 'Each condensed drop displaces pure water upward through the water gap and out the top overflow weir. Clean distillate drains cleanly through the arched glass tube into the graduated collection cylinder.',
    },
  ],
  bounds: boundsOf,
  instances: { count: 1, label: 'Cell', short: 'WGMD', offset: [0] },
  driver: {
    inputLabel: 'Feed temperature',
    inputHint: 'Raises hot brine temperature (45 to 85 °C) and exponential vapour pressure.',
    input: 0.5,
    start: calcMetrics(65).flux,
    target: (x) => calcMetrics(45 + 40 * x).flux,
    inputFormat: (x) => `${Math.round(45 + 40 * x)} °C`,
    inertia: 2.2,
    degPerSec: (flux) => 22 + flux * 5.2,
  },
  speeds: [4, 2, 1],
  speed: 2,
  gauge: {
    max: 40,
    red: 32,
    minor: 2,
    major: 5,
    label: 'FLUX · LMH',
    unit: 'LMH',
    value: (s) => s.rate,
    readout: (v) => v.toFixed(1),
  },
  plot: {
    label: 'Temperature across cell',
    x: (phi) => phi / 360,
    y: (phi, s) => tempProfile(phi / 360, feedTemp(s)),
    yUnit: '°C',
    xTicks: ['feed', 'membrane / gap', 'coolant'],
    yMin: 90,
  },
  chart: {
    label: 'Transport cycle',
    note: 'Raise Feed temperature to see vapour diffusion narrow as driving force climbs.',
    markers: [
      { at: (s) => boundsOf(s)[1], kind: 'tick' },
      { at: (s) => boundsOf(s)[2], kind: 'tick' },
    ],
  },
  layers: [
    { key: 'housing', label: 'Housing', on: true },
    { key: 'flow', label: 'Flow', on: true },
    { key: 'heat', label: 'Heat arrows', on: true },
  ],
  actions: [{ label: 'Drain flask', run: (s) => { s.mech.draining = true; } }],
  view: {
    target: [0.45, 2.05, 0],
    dir: [1.5, 1.35, 5.8],
    radius: 3.35,
    radiusFigure: 3.65,
    radiusCompact: 4.15,
    minDist: 5.5,
    maxDist: 36,
    box: [[-2.8, 0, -1.0], [4.1, 4.35, 1.0]],
  },
  compactCallouts: [1, 3, 5, 6, 10],

  build(kit, { state }) {
    const { THREE, part, ghost, ghostRings, toon, M, lineMat, ghostLine, xCyl, inkRing, stream, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);

    state.mech.collected = COLLECT_START;
    state.mech.draining = false;

    const housingGroup = new THREE.Group();
    const flowGroup = new THREE.Group();
    const heatGroup = new THREE.Group();
    root.add(housingGroup, flowGroup, heatGroup);

    const C_EVAP = new THREE.Color(C.evap);
    const C_VAP = new THREE.Color(C.vap);
    const C_COND = new THREE.Color(C.cond);
    const C_OUT = new THREE.Color(C.out);
    const C_FEED_WARM = new THREE.Color('#d97706');
    const C_COPPER_BASE = new THREE.Color('#d39a63');
    const C_COPPER_HOT = new THREE.Color('#dc2626');
    const tmpColor = new THREE.Color();

    /* ---------- ground line, baseplate, stand & clamping bolts ---------- */
    root.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.4, 0, 0), new THREE.Vector3(4.5, 0, 0)]),
      lineMat,
    ));

    const basePlate = part(new THREE.BoxGeometry(4.0, 0.16, 1.96), M.dark);
    basePlate.position.set(-0.45, 0.08, 0);
    root.add(basePlate);

    [-1.70, 0.80].forEach((sx) => {
      const foot = part(new THREE.BoxGeometry(0.45, 0.34, 1.72), M.steel);
      foot.position.set(sx, 0.33, 0);
      root.add(foot);
    });

    const topFrameBar = part(new THREE.BoxGeometry(3.86, 0.18, 1.88), M.dark);
    topFrameBar.position.set(-0.45, CELL_Y1 + 0.09, 0);
    housingGroup.add(topFrameBar);

    const botFrameBar = part(new THREE.BoxGeometry(3.86, 0.14, 1.88), M.dark);
    botFrameBar.position.set(-0.45, CELL_Y0 - 0.07, 0);
    housingGroup.add(botFrameBar);

    const flaskPad = part(new THREE.CylinderGeometry(0.68, 0.72, 0.16, 40), M.steel);
    flaskPad.position.set(FLASK_X, 0.08, 0);
    root.add(flaskPad);

    // 4 tie-bolts clamping the stack
    [0.36, 3.74].forEach((by) => {
      [-0.88, 0.88].forEach((bz) => {
        const bolt = part(xCyl(0.05, 4.15, 14), M.steel);
        bolt.position.set(-0.45, by, bz);
        root.add(bolt);
        [-2.48, 1.58].forEach((nx) => {
          const nut = part(xCyl(0.09, 0.11, 6), M.dark);
          nut.position.set(nx, by, bz);
          root.add(nut);
        });
      });
    });

    /* ---------- Layer 1: Hot saline feed channel & endplate ---------- */
    const feedW = FEED_X1 - FEED_X0;
    const feedXC = (FEED_X0 + FEED_X1) / 2;
    const feedHousing = ghost(new THREE.BoxGeometry(0.28, CELL_H, CELL_D + 0.12));
    feedHousing.position.set(FEED_X0 - 0.14, CELL_YC, 0);
    housingGroup.add(feedHousing);

    const feedShell = ghost(new THREE.BoxGeometry(feedW, CELL_H, CELL_D));
    feedShell.position.set(feedXC, CELL_YC, 0);
    housingGroup.add(feedShell);

    const feedFluidMat = new THREE.MeshBasicMaterial({
      color: C_EVAP.clone(),
      transparent: true,
      opacity: 0.25,
      depthWrite: false,
    });
    const feedFluid = new THREE.Mesh(
      new THREE.BoxGeometry(feedW - 0.03, CELL_H - 0.04, CELL_D - 0.04),
      feedFluidMat,
    );
    feedFluid.position.set(feedXC, CELL_YC, 0);
    feedFluid.renderOrder = 2;
    flowGroup.add(feedFluid);

    // Feed spacer ribs
    for (let k = 0; k < 5; k++) {
      const rib = part(new THREE.BoxGeometry(feedW - 0.14, 0.05, CELL_D - 0.12), M.alloy, { outline: false });
      rib.position.set(feedXC, CELL_Y0 + 0.52 + k * 0.52, 0);
      root.add(rib);
    }

    // Feed inlet & retentate outlet pipes
    const feedInCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.78, 1.00, 0),
      new THREE.Vector3(-2.32, 1.00, 0),
      new THREE.Vector3(-1.95, 1.00, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedInCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedInCurve, 0.085, 3));

    const retCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.95, 3.15, 0),
      new THREE.Vector3(-2.32, 3.15, 0),
      new THREE.Vector3(-2.78, 3.15, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(retCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(retCurve, 0.085, 3));

    const feedFlangeIn = part(xCyl(0.13, 0.12, 20), M.dark);
    feedFlangeIn.position.set(FEED_X0 - 0.28, 1.00, 0);
    root.add(feedFlangeIn);
    const feedFlangeOut = part(xCyl(0.13, 0.12, 20), M.dark);
    feedFlangeOut.position.set(FEED_X0 - 0.28, 3.15, 0);
    root.add(feedFlangeOut);

    const feedStream = stream([
      new THREE.Vector3(-2.72, 1.00, 0.08),
      new THREE.Vector3(-2.12, 1.00, 0.08),
      new THREE.Vector3(-1.72, 1.38, 0.18),
      new THREE.Vector3(-1.32, 1.95, 0.18),
      new THREE.Vector3(-1.68, 2.58, 0.14),
      new THREE.Vector3(-1.95, 3.12, 0.08),
      new THREE.Vector3(-2.72, 3.15, 0.08),
    ], C.evap, { parent: flowGroup, count: 40, size: 6.5 });

    // Rejected salt ions bouncing back into the brine stream
    const saltSpecs = [
      { y0: 0.98, phase: 0.0 },
      { y0: 1.46, phase: 0.22 },
      { y0: 1.96, phase: 0.44 },
      { y0: 2.46, phase: 0.66 },
      { y0: 2.94, phase: 0.85 },
    ];
    const saltIons = saltSpecs.map((sp) => {
      const ion = part(new THREE.SphereGeometry(0.052, 14, 10), M.ceramic, { outline: false });
      ion.position.set(-1.32, sp.y0, 0.34);
      flowGroup.add(ion);
      return { mesh: ion, ...sp };
    });

    /* ---------- Layer 2: Hydrophobic microporous PVDF membrane ---------- */
    const memW = MEM_X1 - MEM_X0;
    const memXC = (MEM_X0 + MEM_X1) / 2;
    const memGroup = new THREE.Group();
    root.add(memGroup);

    // Solid strips with 6 physical cutaway pore slots through the membrane thickness
    const stripBounds = [CELL_Y0];
    PORE_YS.forEach((py) => {
      stripBounds.push(py - PORE_H / 2, py + PORE_H / 2);
    });
    stripBounds.push(CELL_Y1);

    for (let k = 0; k < stripBounds.length; k += 2) {
      const yA = stripBounds[k];
      const yB = stripBounds[k + 1];
      const hStrip = yB - yA;
      if (hStrip > 0.005) {
        const blk = part(new THREE.BoxGeometry(memW, hStrip, CELL_D - 0.04), M.ceramic);
        blk.position.set(memXC, (yA + yB) / 2, 0);
        memGroup.add(blk);
      }
    }

    // Subtle recessed back-wall plate behind the cutaway pores so slots read with depth
    const memBack = part(new THREE.BoxGeometry(memW - 0.04, CELL_H - 0.04, 0.36), M.alloy, { outline: false });
    memBack.position.set(memXC, CELL_YC, -0.56);
    memGroup.add(memBack);

    // Meniscus caps pinned at pore mouths + horizontal vapour diffusion streams
    const vapourStreams = PORE_YS.map((py) => {
      const men = new THREE.Mesh(
        new THREE.SphereGeometry(0.056, 14, 10, 0, Math.PI, 0, Math.PI),
        M.glass,
      );
      men.rotation.y = Math.PI / 2;
      men.scale.set(0.75, 1.0, 2.2);
      men.position.set(MEM_X0 - 0.01, py, 0.56);
      flowGroup.add(men);

      return stream([
        new THREE.Vector3(MEM_X0 + 0.01, py, 0.44),
        new THREE.Vector3(memXC, py, 0.44),
        new THREE.Vector3(MEM_X1 - 0.01, py, 0.44),
      ], C.vap, { parent: flowGroup, count: 10, size: 5.5 });
    });

    /* ---------- Layer 3: Stagnant permeate water gap ---------- */
    const gapW = GAP_X1 - GAP_X0;
    const gapXC = (GAP_X0 + GAP_X1) / 2;
    const gapShell = ghost(new THREE.BoxGeometry(gapW, CELL_H, CELL_D));
    gapShell.position.set(gapXC, CELL_YC, 0);
    housingGroup.add(gapShell);

    const gapFluidMat = new THREE.MeshBasicMaterial({
      color: C_COND.clone(),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const gapFluid = new THREE.Mesh(
      new THREE.BoxGeometry(gapW - 0.03, CELL_H - 0.04, CELL_D - 0.04),
      gapFluidMat,
    );
    gapFluid.position.set(gapXC, CELL_YC, 0);
    gapFluid.renderOrder = 2;
    flowGroup.add(gapFluid);

    // Dashed mesh spacer lines inside stagnant gap
    const meshPts = [];
    for (let k = 1; k <= 5; k++) {
      const ym = CELL_Y0 + k * (CELL_H / 6);
      meshPts.push(new THREE.Vector3(GAP_X0 + 0.08, ym, 0.45), new THREE.Vector3(GAP_X1 - 0.08, ym, 0.45));
    }
    const meshLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(meshPts), ghostLine);
    meshLines.computeLineDistances();
    housingGroup.add(meshLines);

    const gapStream = stream([
      new THREE.Vector3(gapXC - 0.08, CELL_Y0 + 0.25, 0.25),
      new THREE.Vector3(gapXC, 1.35, 0.28),
      new THREE.Vector3(gapXC + 0.06, 2.15, 0.26),
      new THREE.Vector3(gapXC, 2.95, 0.22),
      new THREE.Vector3(gapXC, CELL_Y1 + 0.16, 0.06),
    ], C.cond, { parent: flowGroup, count: 28, size: 5.5 });

    // Heat-flux conduction arrows across the water gap into the copper cooling plate
    const heatShaftMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.85 });
    const heatTipMat = new THREE.MeshBasicMaterial({ color: 0x0f52ba, transparent: true, opacity: 0.85 });
    const heatArrows = [1.15, 1.75, 2.35, 2.95].map((hy) => {
      const g = new THREE.Group();
      g.position.set(-0.34, hy, 0.83);
      const shaft = new THREE.Mesh(xCyl(0.022, 0.62, 10), heatShaftMat);
      shaft.position.x = -0.06;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.18, 12).rotateZ(-Math.PI / 2), heatTipMat);
      tip.position.x = 0.34;
      g.add(shaft, tip);
      heatGroup.add(g);
      return g;
    });

    /* ---------- Layer 4: Copper condensing / cooling plate ---------- */
    const plateW = PLATE_X1 - PLATE_X0;
    const plateXC = (PLATE_X0 + PLATE_X1) / 2;
    const copperMat = toon('#d39a63');
    const copperPlate = part(new THREE.BoxGeometry(plateW, CELL_H + 0.12, CELL_D + 0.12), copperMat);
    copperPlate.position.set(plateXC, CELL_YC, 0);
    root.add(copperPlate);

    for (let f = -1.5; f <= 1.5; f += 1) {
      const fin = part(new THREE.BoxGeometry(0.06, CELL_H - 0.16, 0.10), copperMat, { outline: false });
      fin.position.set(PLATE_X1 + 0.03, CELL_YC, f * 0.34);
      root.add(fin);
    }

    /* ---------- Layer 5: Cold coolant channel (counter-current) ---------- */
    const coolW = COOL_X1 - COOL_X0;
    const coolXC = (COOL_X0 + COOL_X1) / 2;
    const coolHousing = ghost(new THREE.BoxGeometry(0.28, CELL_H, CELL_D + 0.12));
    coolHousing.position.set(COOL_X1 + 0.14, CELL_YC, 0);
    housingGroup.add(coolHousing);

    const coolShell = ghost(new THREE.BoxGeometry(coolW, CELL_H, CELL_D));
    coolShell.position.set(coolXC, CELL_YC, 0);
    housingGroup.add(coolShell);

    const coolFluidMat = new THREE.MeshBasicMaterial({
      color: 0x5698eb,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const coolFluid = new THREE.Mesh(
      new THREE.BoxGeometry(coolW - 0.03, CELL_H - 0.04, CELL_D - 0.04),
      coolFluidMat,
    );
    coolFluid.position.set(coolXC, CELL_YC, 0);
    coolFluid.renderOrder = 2;
    flowGroup.add(coolFluid);

    const coolInCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.88, 3.15, 0),
      new THREE.Vector3(1.42, 3.15, 0),
      new THREE.Vector3(1.06, 3.15, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(coolInCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(coolInCurve, 0.085, 3));

    const coolOutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.06, 1.00, 0),
      new THREE.Vector3(1.42, 1.00, 0),
      new THREE.Vector3(1.88, 1.00, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(coolOutCurve, 20, 0.085, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(coolOutCurve, 0.085, 3));

    const coolFlangeIn = part(xCyl(0.13, 0.12, 20), M.dark);
    coolFlangeIn.position.set(COOL_X1 + 0.28, 3.15, 0);
    root.add(coolFlangeIn);
    const coolFlangeOut = part(xCyl(0.13, 0.12, 20), M.dark);
    coolFlangeOut.position.set(COOL_X1 + 0.28, 1.00, 0);
    root.add(coolFlangeOut);

    const coolantStream = stream([
      new THREE.Vector3(1.82, 3.15, 0.08),
      new THREE.Vector3(1.22, 3.15, 0.08),
      new THREE.Vector3(coolXC, 2.75, 0.18),
      new THREE.Vector3(coolXC - 0.12, 2.10, 0.16),
      new THREE.Vector3(coolXC + 0.08, 1.45, 0.14),
      new THREE.Vector3(1.22, 1.00, 0.08),
      new THREE.Vector3(1.82, 1.00, 0.08),
    ], '#0f52ba', { parent: flowGroup, count: 38, size: 6.0 });

    /* ---------- Overflow weir, arched tube & graduated distillate cylinder ---------- */
    const weirCollar = part(new THREE.CylinderGeometry(0.13, 0.16, 0.24, 24), M.steel);
    weirCollar.position.set(gapXC, CELL_Y1 + 0.18, 0);
    root.add(weirCollar);

    const overflowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gapXC, CELL_Y1 + 0.26, 0),
      new THREE.Vector3(-0.22, 4.02, 0.06),
      new THREE.Vector3(1.45, 4.18, 0.15),
      new THREE.Vector3(2.90, 3.62, 0.08),
      new THREE.Vector3(FLASK_X, 2.56, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(overflowCurve, 48, 0.072, 16), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(overflowCurve, 0.072, 6));

    const overflowStream = stream(
      overflowCurve.getPoints(16).concat([new THREE.Vector3(FLASK_X, 1.95, 0)]),
      C.cond,
      { parent: flowGroup, count: 32, size: 5.5 },
    );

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

    // Graduation marks on the front of the cylinder
    const gradPts = [];
    for (let m = 1; m <= 9; m++) {
      const gy = FLASK_Y0 + (m / 10) * (FLASK_H - 0.15);
      const halfSpan = m % 2 === 0 ? 0.12 : 0.07;
      gradPts.push(
        new THREE.Vector3(FLASK_X - halfSpan, gy, FLASK_R + 0.01),
        new THREE.Vector3(FLASK_X + halfSpan, gy, FLASK_R + 0.01),
      );
    }
    root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gradPts), lineMat));

    const distillateMat = new THREE.MeshBasicMaterial({
      color: C_COND.clone(),
      transparent: true,
      opacity: 0.46,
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

    /* ---------- Tracked water-vapour parcel marker & condensation pulse ---------- */
    const parcelMat = toon(C.evap);
    const parcel = new THREE.Mesh(new THREE.SphereGeometry(0.088, 18, 14), parcelMat);
    const parcelEdge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 24 }, (_, k) => {
          const a = (k / 24) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0);
        }),
      ),
      lineMat,
    );
    parcel.add(parcelEdge);
    parcel.renderOrder = 6;
    flowGroup.add(parcel);

    const pulseMat = new THREE.LineBasicMaterial({ color: 0x0f52ba, transparent: true, opacity: 0 });
    const condensePulse = inkRing(0.15, 0, pulseMat, 32);
    condensePulse.rotation.z = Math.PI / 2;
    condensePulse.position.set(GAP_X0 + 0.06, TRACK_PORE_Y, 0.44);
    flowGroup.add(condensePulse);

    /* ---------- pose(theta, dt, state) ---------- */
    let lastTheta = state.theta;
    const pVec = new THREE.Vector3();

    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < 180 ? dTheta : 0;

      const tf = feedTemp(s);
      const met = calcMetrics(tf);
      const b = boundsOf(s);
      const phi = s.phi[0];
      const uT = clamp01((tf - 45) / 40);

      // Accumulate distillate strictly from forward driver progress
      if (step > 0 && !s.mech.draining) {
        s.mech.collected = Math.min(COLLECT_MAX, (s.mech.collected ?? COLLECT_START) + (step / 360) * (met.flux * 0.28));
      }
      if (s.mech.draining) {
        s.mech.collected = Math.max(0, (s.mech.collected ?? 0) - dt * 55);
        if (s.mech.collected <= 0.01) {
          s.mech.collected = 0;
          s.mech.draining = false;
        }
      }

      // Advance particle streams proportionally to delta theta (no wall-clock drift)
      const adv = Math.max(0, step) / 360;
      const fluxBoost = 0.55 + met.flux / 25;
      feedStream.advance(adv * 0.65);
      coolantStream.advance(adv * 0.65);
      gapStream.advance(adv * 0.48 * fluxBoost);
      overflowStream.advance(adv * 0.72 * fluxBoost);
      vapourStreams.forEach((vs, idx) => vs.advance(adv * (0.85 + idx * 0.04) * fluxBoost));

      // Stream opacities smooth gracefully when running vs slowed/paused
      const flowVis = 0.55 + 0.42 * fluxBoost;
      feedStream.mat.opacity = clamp01(flowVis);
      coolantStream.mat.opacity = clamp01(flowVis);
      gapStream.mat.opacity = clamp01(flowVis);
      overflowStream.mat.opacity = clamp01(flowVis);
      vapourStreams.forEach((vs) => { vs.mat.opacity = clamp01(flowVis); });

      // Dynamic thermal colour shifts (never emissive glow)
      feedFluidMat.color.copy(tmpColor.copy(C_FEED_WARM).lerp(C_EVAP, 0.25 + 0.75 * uT));
      feedFluidMat.opacity = 0.20 + 0.14 * uT;
      copperMat.color.copy(tmpColor.copy(C_COPPER_BASE).lerp(C_COPPER_HOT, uT));
      heatArrows.forEach((ar) => { ar.scale.set(0.75 + 0.40 * uT, 1, 1); });
      heatShaftMat.opacity = 0.48 + 0.45 * uT;
      heatTipMat.opacity = 0.48 + 0.45 * uT;

      // Rejected salt ions oscillate near hot membrane face and bounce back
      saltIons.forEach((ion) => {
        const cyc = mod(theta * 0.008 + ion.phase, 1);
        const approach = Math.sin(cyc * Math.PI);
        ion.mesh.position.x = -1.62 + 0.40 * Math.pow(approach, 1.4);
        ion.mesh.position.y = CELL_Y0 + 0.30 + ((ion.y0 - CELL_Y0 + cyc * 0.55) % (CELL_H - 0.65));
      });

      // Distillate flask liquid height
      const colFrac = clamp01((s.mech.collected ?? COLLECT_START) / COLLECT_MAX);
      const colH = Math.max(0.02, colFrac * (FLASK_H - 0.18));
      distillateCol.scale.y = colH;
      meniscusRing.position.y = FLASK_Y0 + 0.01 + colH;

      // Tracked water parcel across all 4 WGMD phases
      if (phi < b[1]) {
        const k = clamp01(phi / Math.max(1, b[1]));
        parcel.position.set(
          -1.88 + 0.70 * smooth(0, 1, k),
          1.12 + (TRACK_PORE_Y - 1.12) * k,
          0.44,
        );
        parcelMat.color.copy(C_EVAP);
        pulseMat.opacity = 0;
      } else if (phi < b[2]) {
        const k = clamp01((phi - b[1]) / Math.max(1, b[2] - b[1]));
        parcel.position.set(MEM_X0 + memW * k, TRACK_PORE_Y, 0.44);
        parcelMat.color.copy(C_VAP);
        pulseMat.opacity = 0;
      } else if (phi < b[3]) {
        const k = clamp01((phi - b[2]) / Math.max(1, b[3] - b[2]));
        parcel.position.set(
          GAP_X0 + (gapXC - GAP_X0) * smooth(0, 0.35, k),
          TRACK_PORE_Y + (CELL_Y1 + 0.22 - TRACK_PORE_Y) * k,
          0.44 - 0.38 * smooth(0.4, 1, k),
        );
        parcelMat.color.copy(C_COND);
        const pulseK = clamp01(k / 0.35);
        condensePulse.scale.setScalar(0.5 + 1.6 * pulseK);
        pulseMat.opacity = (1 - pulseK) * 0.78;
      } else {
        const k = clamp01((phi - b[3]) / Math.max(1, 360 - b[3]));
        overflowCurve.getPointAt(k, pVec);
        parcel.position.copy(pVec);
        parcelMat.color.copy(tmpColor.copy(C_COND).lerp(C_OUT, 0.35));
        pulseMat.opacity = 0;
      }
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'housing') housingGroup.visible = on;
        if (key === 'flow') flowGroup.visible = on;
        if (key === 'heat') heatGroup.visible = on;
      },
      callouts: [
        { n: 1, name: 'Hot feed inlet', at: (v) => v.set(-2.55, 1.00, 0.12) },
        { n: 2, name: 'Saline feed channel', at: (v) => v.set(-1.60, 2.35, 0.76) },
        { n: 3, name: 'Hydrophobic membrane', at: (v) => v.set(memXC, 3.45, 0.76) },
        { n: 4, name: 'Vapour pores', at: (v) => v.set(memXC, TRACK_PORE_Y, 0.76) },
        { n: 5, name: 'Stagnant water gap', at: (v) => v.set(gapXC, 2.40, 0.76) },
        { n: 6, name: 'Copper cooling plate', at: (v) => v.set(plateXC, 3.45, 0.82) },
        { n: 7, name: 'Cold coolant channel', at: (v) => v.set(coolXC, 1.95, 0.76) },
        { n: 8, name: 'Coolant inlet', at: (v) => v.set(1.68, 3.15, 0.12) },
        { n: 9, name: 'Overflow tube', at: (v) => overflowCurve.getPointAt(0.48, v) },
        { n: 10, name: 'Distillate flask', at: (v) => v.set(FLASK_X, 1.35, FLASK_R) },
        { n: 11, name: 'Retentate outlet', at: (v) => v.set(-2.55, 3.15, 0.12) },
        { n: 12, name: 'Clamping bolts', at: (v) => v.set(-2.15, 3.74, 0.88) },
      ],
      readouts: [
        { label: 'Feed / Coolant', value: ({ s }) => `${Math.round(feedTemp(s))} °C / ${TC} °C` },
        { label: 'Vapour ΔP', value: ({ s }) => `${calcMetrics(feedTemp(s)).dpv.toFixed(1)} kPa` },
        { label: 'Permeate flux', value: ({ s }) => ({ text: `${calcMetrics(feedTemp(s)).flux.toFixed(1)} LMH`, cls: 'on' }) },
        {
          label: 'Thermal eff.',
          value: ({ s }) => {
            const eta = Math.round(calcMetrics(feedTemp(s)).eta * 100);
            return { text: `${eta}%`, cls: eta >= 68 ? 'on' : '' };
          },
        },
        {
          label: 'Collected',
          value: ({ s }) => ({ text: `${(s.mech.collected ?? COLLECT_START).toFixed(0)} mL`, cls: (s.mech.collected ?? 0) >= 90 ? 'hot' : '' }),
        },
      ],
    };
  },
};
