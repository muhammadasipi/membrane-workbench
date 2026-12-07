/* =========================================================================
   Mechanism: Air Gap Membrane Distillation (AGMD) full laboratory bench rig.
   Elevated vertical 5-layer AGMD module (transparent insulating air gap +
   copper condensing plate with falling condensate film & bottom gravity
   drain) + heated feed & coolant reservoirs, rotameters, dual inline feed/
   coolant pressure gauges, weighing balance, TDS probe & DAQ monitor.
   ========================================================================= */
import { HUES, mod, clamp01, smooth, D2R } from '../kit.js';
import { buildPermeateDaq, buildReservoirTank, buildFlowMeter, buildPressureSensor } from '../daq.js';

// ---------- thermodynamic & mass-transfer model ----------
const TC = 20;                    // cold coolant bulk temperature (deg C)
const AW_SEAWATER = 0.981;        // water activity for 3.5 wt% NaCl feed
const COLLECT_START = 10;         // initial distillate in beaker (g)
const COLLECT_MAX = 100;
const FEED_TDS = 35000;
const COOL_MAX_BAR = 2.00;        // coolant loop maximum pressure warning threshold

function feedTemp(s) {
  return 45 + 40 * clamp01(s?.input ?? 0.5); // 45..85 deg C (default 65 deg C)
}

function antoineKPa(tempC) {
  return 0.133322 * Math.pow(10, 8.07131 - 1730.63 / (233.426 + tempC));
}

function calcMetrics(tf, s) {
  const gapMm = s?.params?.airGap ?? 2.0;
  const qF = s?.params?.flowFeed ?? 0.8;
  const qC = s?.params?.flowCool ?? 1.0;
  const pBar = s?.params?.pressure ?? 0.4;
  const pCool = s?.params?.pressureCool ?? 0.35;

  const dropFeed = 0.16 - 0.06 * clamp01((qF - 0.2) / 1.8);
  const coolRise = 0.08 - 0.03 * clamp01((qC - 0.2) / 1.8) - 0.008 * clamp01((pCool - 0.1) / 2.4);
  const tfm = tf - dropFeed * (tf - TC);
  const tplate = TC + Math.max(0.03, coolRise) * (tf - TC);
  const tcond = tplate + 1.6 + 0.04 * (tfm - tplate);
  const tpm = tfm - (0.24 - 0.08 * clamp01((gapMm - 1.0) / 4.0)) * (tfm - tcond);

  const dpv = Math.max(0, AW_SEAWATER * antoineKPa(tfm) - antoineKPa(tcond));
  const baseFlux = (0.95 * dpv) / (1 + 0.48 * gapMm);
  const gammaRatio = (72.74 - 0.154 * (tfm - 20)) / 72.74;
  const lep = 1.85 * Math.max(0.75, gammaRatio);
  const wetting = pBar > lep;
  const coolHigh = pCool > COOL_MAX_BAR;
  const flux = wetting ? baseFlux + 4.5 * (pBar - lep) : baseFlux;
  const qVap = baseFlux * 2.2;
  const qCond = (0.28 / (0.65 + 0.35 * gapMm)) * Math.max(1, tfm - tcond);
  const eta = qVap / (qVap + qCond);
  return { tf, tfm, tpm, tcond, tplate, dpv, flux, eta, gapMm, qF, qC, pBar, pCool, lep, wetting, coolHigh };
}

function calcTds(tf, theta, s) {
  const met = calcMetrics(tf, s);
  const base = Math.max(0.5, 3.2 + 0.025 * (tf - 45) + 0.12 * Math.sin(theta * D2R * 2));
  if (!met.wetting) return base;
  return Math.min(FEED_TDS, base + 3600 * Math.pow(met.pBar - met.lep, 1.35));
}

function tempProfile(u, tf, s) {
  const m = calcMetrics(tf, s);
  const x = clamp01(u);
  if (x < 0.22) return tf - (tf - m.tfm) * Math.pow(x / 0.22, 1.8);
  if (x < 0.44) return m.tfm - (m.tfm - m.tpm) * ((x - 0.22) / 0.22);
  if (x < 0.78) return m.tpm - (m.tpm - m.tcond) * ((x - 0.44) / 0.34);
  return m.tcond - (m.tcond - TC) * ((x - 0.78) / 0.22);
}

function boundsOf(s) {
  const u = clamp01((feedTemp(s) - 45) / 40);
  return [
    0,
    Math.round(92 - 14 * u),
    Math.round(212 - 34 * u),
    Math.round(296 - 20 * u),
  ];
}

// ---------- elevated module & benchtop coordinates ----------
const CELL_Y0 = 2.15;
const CELL_Y1 = 4.40;
const CELL_H = CELL_Y1 - CELL_Y0;
const CELL_YC = (CELL_Y0 + CELL_Y1) / 2;
const CELL_D = 1.28;

const FEED_X0 = -1.35, FEED_X1 = -0.65;
const MEM_X0 = -0.65, MEM_X1 = -0.31;
const GAP_X0 = -0.31, GAP_X1 = 0.33;
const PLATE_X0 = 0.33, PLATE_X1 = 0.49;
const COOL_X0 = 0.49, COOL_X1 = 1.19;

const PORE_YS = [2.45, 2.85, 3.25, 3.65, 4.05];
const PORE_H = 0.095;
const TRACK_PORE_Y = PORE_YS[2];

const FEED_TANK_X = -4.20;
const FEED_METER_X = -4.72;
const COOL_TANK_X = 4.10;
const COOL_METER_X = 4.62;
const FLASK_X = -0.68;
const MON_X = 0.92;

const C = { evap: HUES.red, vap: HUES.ochre, cond: HUES.blue, out: HUES.grey };

export default {
  id: 'agmd',
  meta: {
    badge: '3D AGMD',
    pageTitle: 'Air Gap Membrane Distillation (AGMD)',
    shortTitle: 'Air Gap Membrane Distillation (AGMD)',
    fig: 'Fig. 04',
    caption: 'Benchtop AGMD loop · stagnant insulating air gap · condensing plate · bottom gravity drain & DAQ',
    title: 'Air Gap Membrane Distillation (AGMD)',
    lede: 'Benchtop AGMD rig with stagnant insulating air gap, condensing plate film, dual pressure meters, and bottom distillate DAQ.',
    titleBlock: { title: 'AGMD bench rig', dwg: 'MD-AG-004', scale: 'NTS' },
    alt: 'Interactive 3D benchtop Air Gap Membrane Distillation rig with feed tank, coolant tank, flow meters, dual feed and coolant pressure meters, weighing balance, TDS probe, and computer monitor',
    siblings: [
      { id: 'wgmd', label: 'WGMD' },
      { id: 'agmd', label: 'AGMD' },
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
      text: 'Heated brine passes the feed flow meter and inline feed pressure sensor before entering the top of the AGMD cell. Hydrophobic PVDF pores block liquid intrusion below the LEP while pure water evaporates at the pore mouths.',
    },
    {
      name: 'Air gap',
      nick: 'diffuse',
      list: 'Diffuse',
      short: 'AIR GAP',
      key: 'Gap vapour diff.',
      color: C.vap,
      text: 'Water vapour diffuses across the air-filled membrane pores and stagnant insulating air gap toward the chilled copper plate. Increasing air gap thickness lowers conduction heat loss (higher thermal efficiency) while adding vapour diffusion resistance.',
    },
    {
      name: 'Condense',
      nick: 'condense',
      list: 'Condense',
      short: 'CONDENSE',
      key: 'Film condensation',
      color: C.cond,
      text: 'Vapour condenses as a falling liquid film on the chilled copper condensing plate cooled by the counter-current coolant loop monitored via the coolant rotameter and pressure gauge.',
    },
    {
      name: 'Gravity drain',
      nick: 'collect',
      list: 'Collect',
      short: 'DRAIN',
      key: 'Permeate DAQ',
      color: C.out,
      text: 'Condensed distillate collects at the bottom trough of the air gap and drains downward by gravity into the graduated beaker on the electronic weighing platform with live TDS and DAQ logging.',
    },
  ],
  bounds: boundsOf,
  instances: { count: 1, label: 'Cell', short: 'AGMD', offset: [0] },
  driver: {
    inputLabel: 'Feed temperature',
    inputHint: 'Raises hot feed tank temperature (45 to 85 °C) and exponential vapour pressure across the air gap.',
    input: 0.5,
    start: calcMetrics(65).flux,
    target: (x, s) => calcMetrics(45 + 40 * x, s).flux,
    inputFormat: (x) => `${Math.round(45 + 40 * x)} °C`,
    inertia: 2.2,
    degPerSec: (flux) => 22 + flux * 6.5,
  },
  params: [
    { key: 'airGap', label: 'Air gap thickness', min: 1.0, max: 5.0, step: 0.5, value: 2.0, format: (v) => `${v.toFixed(1)} mm` },
    { key: 'flowFeed', label: 'Feed flow meter', min: 0.2, max: 2.0, step: 0.05, value: 0.8, format: (v) => `${v.toFixed(2)} L/min` },
    { key: 'flowCool', label: 'Coolant flow meter', min: 0.2, max: 2.0, step: 0.05, value: 1.0, format: (v) => `${v.toFixed(2)} L/min` },
    { key: 'pressure', label: 'Feed water pressure', min: 0.1, max: 2.5, step: 0.05, value: 0.4, format: (v) => `${v.toFixed(2)} bar` },
    { key: 'pressureCool', label: 'Coolant pressure', min: 0.1, max: 2.5, step: 0.05, value: 0.35, format: (v) => `${v.toFixed(2)} bar` },
  ],
  speeds: [4, 2, 1],
  speed: 2,
  gauge: {
    max: 30,
    red: 24,
    minor: 1,
    major: 5,
    label: 'FLUX · LMH',
    unit: 'LMH',
    value: (s) => s.rate,
    readout: (v) => v.toFixed(1),
  },
  plot: {
    label: 'Temperature across cell',
    x: (phi) => phi / 360,
    y: (phi, s) => tempProfile(phi / 360, feedTemp(s), s),
    yUnit: '°C',
    xTicks: ['feed', 'air gap', 'coolant'],
    yMin: 90,
  },
  chart: {
    label: 'Transport cycle',
    note: 'Adjust Air gap thickness (1 to 5 mm), Feed temperature, Flow meters, and Pressure gauges to compare flux and efficiency.',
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
  actions: [{ label: 'Tare & drain', run: (s) => { s.mech.draining = true; s.mech.resetDaq?.(); } }],
  view: {
    target: [0.0, 2.40, 0],
    dir: [0.40, 1.20, 8.2],
    radius: 5.05,
    radiusFigure: 5.15,
    radiusCompact: 5.8,
    minDist: 7,
    maxDist: 48,
    box: [[-5.1, 0, -0.9], [5.0, 5.20, 0.9]],
  },
  compactCallouts: [1, 2, 3, 5, 7, 10, 12, 13],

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

    /* ---------- Bench surface line & rear gantry supporting elevated module ---------- */
    root.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-5.5, 0, 0), new THREE.Vector3(5.5, 0, 0)]),
      lineMat,
    ));

    [-1.12, 0.96].forEach((gx) => {
      const post = part(new THREE.BoxGeometry(0.14, CELL_Y0 + 0.12, 0.14), M.steel);
      post.position.set(gx, (CELL_Y0 + 0.12) / 2, -0.74);
      root.add(post);
      const foot = part(new THREE.BoxGeometry(0.32, 0.08, 0.34), M.dark);
      foot.position.set(gx, 0.04, -0.74);
      root.add(foot);
    });

    const modTopBar = part(new THREE.BoxGeometry(2.86, 0.14, CELL_D + 0.24), M.dark);
    modTopBar.position.set(-0.08, CELL_Y1 + 0.07, 0);
    housingGroup.add(modTopBar);

    const modBotBar = part(new THREE.BoxGeometry(2.86, 0.12, CELL_D + 0.24), M.dark);
    modBotBar.position.set(-0.08, CELL_Y0 - 0.06, 0);
    housingGroup.add(modBotBar);

    /* ---------- Peripheral Benchtop Rigs: Tanks, Flow Meters, Dual Pressure Meters, DAQ ---------- */
    const feedTank = buildReservoirTank(kit, {
      x: FEED_TANK_X,
      liquidColor: C.evap,
      coilColor: 0xdc2626,
      showCoil: true,
      label: 'HEATED FEED',
      initTemp: '65 °C',
    });
    root.add(feedTank.group);

    const coolTank = buildReservoirTank(kit, {
      x: COOL_TANK_X,
      liquidColor: 0x5698eb,
      coilColor: 0x0f52ba,
      showCoil: true,
      label: 'COOLANT',
      initTemp: '20 °C',
    });
    root.add(coolTank.group);

    const feedMeter = buildFlowMeter(kit, { x: FEED_METER_X, y: 2.85, bobColor: 0xdc2626 });
    const coolMeter = buildFlowMeter(kit, { x: COOL_METER_X, y: 2.85, bobColor: 0x0f52ba });
    const feedPressSensor = buildPressureSensor(kit, { x: -2.45, y: 4.54, z: 0, mode: 'feed', tag: 'FEED' });
    const coolPressSensor = buildPressureSensor(kit, { x: 2.50, y: 4.52, z: -0.04, mode: 'coolant', tag: 'COOL' });
    root.add(feedMeter.group, coolMeter.group, feedPressSensor.group, coolPressSensor.group);

    const daq = buildPermeateDaq(kit, {
      flaskX: FLASK_X,
      flaskR: 0.38,
      flaskH: 1.18,
      monX: MON_X,
      collectMax: COLLECT_MAX,
      liquidColor: C.cond,
    });
    root.add(daq.group);
    state.mech.resetDaq = () => daq.resetHistory();

    /* ---------- Elevated Layer 1: Hot Saline Feed Channel ---------- */
    const feedW = FEED_X1 - FEED_X0;
    const feedXC = (FEED_X0 + FEED_X1) / 2;
    const feedShell = ghost(new THREE.BoxGeometry(feedW, CELL_H, CELL_D));
    feedShell.position.set(feedXC, CELL_YC, 0);
    housingGroup.add(feedShell);

    const feedFluidMat = new THREE.MeshBasicMaterial({
      color: C_EVAP.clone(),
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    });
    const feedFluid = new THREE.Mesh(
      new THREE.BoxGeometry(feedW - 0.03, CELL_H - 0.04, CELL_D - 0.04),
      feedFluidMat,
    );
    feedFluid.position.set(feedXC, CELL_YC, 0);
    feedFluid.renderOrder = 2;
    flowGroup.add(feedFluid);

    for (let k = 0; k < 4; k++) {
      const rib = part(new THREE.BoxGeometry(feedW - 0.14, 0.045, CELL_D - 0.14), M.alloy, { outline: false });
      rib.position.set(feedXC, CELL_Y0 + 0.42 + k * 0.44, 0);
      root.add(rib);
    }

    const feedSupplyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(FEED_METER_X, feedTank.topY - 0.15, 0),
      new THREE.Vector3(FEED_METER_X, 2.49, 0),
      new THREE.Vector3(FEED_METER_X, 3.21, 0),
      new THREE.Vector3(FEED_METER_X, 4.50, 0),
      new THREE.Vector3(-2.60, 4.54, 0),
      new THREE.Vector3(feedXC, 4.46, 0),
      new THREE.Vector3(feedXC, 4.24, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedSupplyCurve, 44, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedSupplyCurve, 0.068, 6));

    const feedReturnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(feedXC, 2.22, -0.08),
      new THREE.Vector3(feedXC, 1.88, -0.08),
      new THREE.Vector3(-2.45, 1.80, -0.08),
      new THREE.Vector3(FEED_TANK_X + 0.52, 1.56, -0.04),
      new THREE.Vector3(FEED_TANK_X + 0.48, feedTank.topY - 0.15, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedReturnCurve, 36, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedReturnCurve, 0.068, 5));

    const feedStream = stream([
      new THREE.Vector3(FEED_METER_X, 1.45, 0.04),
      new THREE.Vector3(FEED_METER_X, 2.85, 0.04),
      new THREE.Vector3(FEED_METER_X, 4.48, 0.04),
      new THREE.Vector3(-2.60, 4.54, 0.04),
      new THREE.Vector3(feedXC, 4.28, 0.12),
      new THREE.Vector3(feedXC + 0.08, 3.60, 0.16),
      new THREE.Vector3(feedXC - 0.06, 2.85, 0.16),
      new THREE.Vector3(feedXC, 2.20, 0.06),
      new THREE.Vector3(-2.45, 1.80, -0.04),
      new THREE.Vector3(FEED_TANK_X + 0.48, 1.35, 0),
    ], C.evap, { parent: flowGroup, count: 46, size: 5.5 });

    const saltIons = [2.42, 2.88, 3.34, 3.80].map((y0, idx) => {
      const ion = part(new THREE.SphereGeometry(0.044, 12, 10), M.ceramic, { outline: false });
      ion.position.set(feedXC + 0.12, y0, 0.30);
      flowGroup.add(ion);
      return { mesh: ion, y0, phase: idx * 0.25 };
    });

    /* ---------- Elevated Layer 2: Hydrophobic PVDF Membrane ---------- */
    const memW = MEM_X1 - MEM_X0;
    const memXC = (MEM_X0 + MEM_X1) / 2;
    const stripBounds = [CELL_Y0];
    PORE_YS.forEach((py) => stripBounds.push(py - PORE_H / 2, py + PORE_H / 2));
    stripBounds.push(CELL_Y1);

    for (let k = 0; k < stripBounds.length; k += 2) {
      const yA = stripBounds[k], yB = stripBounds[k + 1], hStrip = yB - yA;
      if (hStrip > 0.005) {
        const blk = part(new THREE.BoxGeometry(memW, hStrip, CELL_D - 0.04), M.ceramic);
        blk.position.set(memXC, (yA + yB) / 2, 0);
        root.add(blk);
      }
    }
    const memBack = part(new THREE.BoxGeometry(memW - 0.03, CELL_H - 0.04, 0.30), M.alloy, { outline: false });
    memBack.position.set(memXC, CELL_YC, -0.46);
    root.add(memBack);

    const vapourStreams = PORE_YS.map((py) => {
      const men = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 10, 0, Math.PI, 0, Math.PI),
        M.glass,
      );
      men.rotation.y = Math.PI / 2;
      men.scale.set(0.75, 1.0, 2.0);
      men.position.set(MEM_X0 - 0.01, py, 0.44);
      flowGroup.add(men);

      // Vapour diffuses across both the hydrophobic pore AND the stagnant air gap to the condensing plate
      return stream([
        new THREE.Vector3(MEM_X0 + 0.01, py, 0.36),
        new THREE.Vector3(memXC, py, 0.36),
        new THREE.Vector3(GAP_X0 + 0.16, py, 0.36),
        new THREE.Vector3(PLATE_X0 - 0.06, py, 0.36),
      ], C.vap, { parent: flowGroup, count: 14, size: 5.0 });
    });

    /* ---------- Elevated Layer 3: Transparent Stagnant Air Gap + Falling Condensate Film ---------- */
    const gapW = GAP_X1 - GAP_X0;
    const gapXC = (GAP_X0 + GAP_X1) / 2;
    const gapShell = ghost(new THREE.BoxGeometry(gapW, CELL_H, CELL_D));
    gapShell.position.set(gapXC, CELL_YC, 0);
    housingGroup.add(gapShell);

    const airTintMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    });
    const airChamber = new THREE.Mesh(new THREE.BoxGeometry(gapW - 0.06, CELL_H - 0.08, CELL_D - 0.08), airTintMat);
    airChamber.position.set(gapXC, CELL_YC, 0);
    airChamber.renderOrder = 1;
    housingGroup.add(airChamber);

    // Thin air-gap spacer guide lines indicating insulating air cavity
    const spacerPts = [];
    for (let k = 1; k <= 4; k++) {
      const ym = CELL_Y0 + k * (CELL_H / 5);
      spacerPts.push(new THREE.Vector3(GAP_X0 + 0.05, ym, 0.44), new THREE.Vector3(PLATE_X0 - 0.07, ym, 0.44));
    }
    const spacerLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(spacerPts), ghostLine);
    spacerLines.computeLineDistances();
    housingGroup.add(spacerLines);

    // Falling liquid condensate film hugging the left face of the copper condensing plate
    const condFilmMat = new THREE.MeshBasicMaterial({
      color: C_COND.clone(),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    const condFilm = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, CELL_H - 0.14, CELL_D - 0.10),
      condFilmMat,
    );
    condFilm.position.set(PLATE_X0 - 0.032, CELL_YC, 0);
    condFilm.renderOrder = 3;
    flowGroup.add(condFilm);

    const gapTrough = part(new THREE.BoxGeometry(gapW - 0.04, 0.08, CELL_D - 0.08), M.steel, { outline: false });
    gapTrough.position.set(gapXC, CELL_Y0 + 0.04, 0);
    housingGroup.add(gapTrough);

    const condenseFilmStream = stream([
      new THREE.Vector3(PLATE_X0 - 0.05, CELL_Y1 - 0.18, 0.24),
      new THREE.Vector3(PLATE_X0 - 0.05, CELL_YC, 0.24),
      new THREE.Vector3(PLATE_X0 - 0.06, CELL_Y0 + 0.22, 0.20),
      new THREE.Vector3(gapXC, CELL_Y0 + 0.08, 0.12),
    ], C.cond, { parent: flowGroup, count: 18, size: 4.8 });

    const heatShaftMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.80 });
    const heatTipMat = new THREE.MeshBasicMaterial({ color: 0x0f52ba, transparent: true, opacity: 0.80 });
    const heatArrows = [2.62, 3.12, 3.62, 4.10].map((hy) => {
      const g = new THREE.Group();
      g.position.set(0.02, hy, 0.68);
      const shaft = new THREE.Mesh(xCyl(0.016, 0.44, 10), heatShaftMat);
      shaft.position.x = -0.04;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.050, 0.13, 12).rotateZ(-Math.PI / 2), heatTipMat);
      tip.position.x = 0.24;
      g.add(shaft, tip);
      heatGroup.add(g);
      return g;
    });

    /* ---------- Elevated Layer 4: Copper Condensing Plate ---------- */
    const plateW = PLATE_X1 - PLATE_X0;
    const plateXC = (PLATE_X0 + PLATE_X1) / 2;
    const copperMat = toon('#d39a63');
    const copperPlate = part(new THREE.BoxGeometry(plateW, CELL_H + 0.08, CELL_D + 0.08), copperMat);
    copperPlate.position.set(plateXC, CELL_YC, 0);
    root.add(copperPlate);

    /* ---------- Elevated Layer 5: Cold Coolant Channel ---------- */
    const coolW = COOL_X1 - COOL_X0;
    const coolXC = (COOL_X0 + COOL_X1) / 2;
    const coolShell = ghost(new THREE.BoxGeometry(coolW, CELL_H, CELL_D));
    coolShell.position.set(coolXC, CELL_YC, 0);
    housingGroup.add(coolShell);

    const coolFluidMat = new THREE.MeshBasicMaterial({
      color: 0x5698eb,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const coolFluid = new THREE.Mesh(new THREE.BoxGeometry(coolW - 0.03, CELL_H - 0.04, CELL_D - 0.04), coolFluidMat);
    coolFluid.position.set(coolXC, CELL_YC, 0);
    coolFluid.renderOrder = 2;
    flowGroup.add(coolFluid);

    const coolSupplyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(COOL_TANK_X - 0.48, coolTank.topY - 0.15, 0),
      new THREE.Vector3(COOL_TANK_X - 0.52, 1.56, -0.06),
      new THREE.Vector3(2.35, 1.80, -0.10),
      new THREE.Vector3(coolXC, 1.88, -0.10),
      new THREE.Vector3(coolXC, 2.22, -0.08),
    ]);
    root.add(part(new THREE.TubeGeometry(coolSupplyCurve, 36, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(coolSupplyCurve, 0.068, 5));

    const coolReturnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(coolXC, 4.24, -0.06),
      new THREE.Vector3(coolXC, 4.46, -0.06),
      new THREE.Vector3(2.50, 4.52, -0.04),
      new THREE.Vector3(COOL_METER_X, 4.48, 0),
      new THREE.Vector3(COOL_METER_X, 3.21, 0),
      new THREE.Vector3(COOL_METER_X, 2.49, 0),
      new THREE.Vector3(COOL_METER_X, coolTank.topY - 0.15, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(coolReturnCurve, 44, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(coolReturnCurve, 0.068, 6));

    const coolantStream = stream([
      new THREE.Vector3(COOL_TANK_X - 0.48, 1.35, 0),
      new THREE.Vector3(2.35, 1.80, -0.06),
      new THREE.Vector3(coolXC, 2.22, 0.08),
      new THREE.Vector3(coolXC - 0.08, 2.95, 0.14),
      new THREE.Vector3(coolXC + 0.06, 3.70, 0.14),
      new THREE.Vector3(coolXC, 4.35, 0.04),
      new THREE.Vector3(2.50, 4.52, 0.04),
      new THREE.Vector3(COOL_METER_X, 4.46, 0.04),
      new THREE.Vector3(COOL_METER_X, 2.85, 0.04),
      new THREE.Vector3(COOL_METER_X, 1.45, 0.04),
    ], '#0f52ba', { parent: flowGroup, count: 44, size: 5.5 });

    /* ---------- Bottom Gravity Permeate Drain into Beaker & DAQ ---------- */
    const drainNozzle = part(new THREE.CylinderGeometry(0.085, 0.075, 0.22, 18), M.steel);
    drainNozzle.position.set(gapXC, CELL_Y0 - 0.12, 0);
    root.add(drainNozzle);

    const drainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gapXC, CELL_Y0 - 0.18, 0),
      new THREE.Vector3(-0.14, 1.88, 0.06),
      new THREE.Vector3(-0.44, 1.76, 0.07),
      daq.anchors.dropTop.clone(),
    ]);
    root.add(part(new THREE.TubeGeometry(drainCurve, 36, 0.052, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(drainCurve, 0.052, 4));

    const drainStream = stream(
      drainCurve.getPoints(14).concat([new THREE.Vector3(daq.anchors.dropTop.x, 1.05, 0.06)]),
      C.cond,
      { parent: flowGroup, count: 20, size: 4.8 },
    );

    /* ---------- Tracked water-vapour parcel ---------- */
    const parcelMat = toon(C.evap);
    const parcel = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), parcelMat);
    const parcelEdge = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 20 }, (_, k) => {
          const a = (k / 20) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 0.10, Math.sin(a) * 0.10, 0);
        }),
      ),
      lineMat,
    );
    parcel.add(parcelEdge);
    parcel.renderOrder = 6;
    flowGroup.add(parcel);

    const pulseMat = new THREE.LineBasicMaterial({ color: 0x0f52ba, transparent: true, opacity: 0 });
    const condensePulse = inkRing(0.13, 0, pulseMat, 28);
    condensePulse.rotation.z = Math.PI / 2;
    condensePulse.position.set(PLATE_X0 - 0.04, TRACK_PORE_Y, 0.36);
    flowGroup.add(condensePulse);

    /* ---------- pose(theta, dt, state) ---------- */
    let lastTheta = state.theta;
    const pVec = new THREE.Vector3();

    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < 180 ? dTheta : 0;

      const tf = feedTemp(s);
      const met = calcMetrics(tf, s);
      const b = boundsOf(s);
      const phi = s.phi[0];
      const uT = clamp01((tf - 45) / 40);
      const uGap = clamp01((met.gapMm - 1.0) / 4.0);

      if (step > 0 && !s.mech.draining) {
        s.mech.collected = Math.min(COLLECT_MAX, (s.mech.collected ?? COLLECT_START) + (step / 360) * (met.flux * 0.32));
      }
      if (s.mech.draining) {
        s.mech.collected = Math.max(0, (s.mech.collected ?? 0) - dt * 55);
        if (s.mech.collected <= 0.01) {
          s.mech.collected = 0;
          s.mech.draining = false;
          daq.resetHistory();
        }
      }

      const adv = Math.max(0, step) / 360;
      const fluxBoost = 0.55 + met.flux / 16;
      feedStream.advance(adv * (0.28 + 0.42 * met.qF));
      coolantStream.advance(adv * (0.28 + 0.42 * met.qC));
      condenseFilmStream.advance(adv * 0.60 * fluxBoost);
      drainStream.advance(adv * 0.78 * fluxBoost);
      vapourStreams.forEach((vs, idx) => vs.advance(adv * (0.85 + idx * 0.04) * fluxBoost));

      const vis = clamp01(0.55 + 0.42 * fluxBoost);
      feedStream.mat.opacity = vis;
      coolantStream.mat.opacity = vis;
      condenseFilmStream.mat.opacity = vis;
      drainStream.mat.opacity = vis;
      vapourStreams.forEach((vs) => {
        vs.mat.opacity = vis;
        vs.mat.color.setHex(met.wetting ? 0xdc2626 : 0xd97706);
      });

      condFilmMat.opacity = 0.24 + 0.24 * clamp01(met.flux / 12);
      spacerLines.scale.x = 0.75 + 0.35 * uGap;
      feedFluidMat.color.copy(tmpColor.copy(C_FEED_WARM).lerp(C_EVAP, 0.25 + 0.75 * uT));
      feedFluidMat.opacity = 0.20 + 0.14 * uT;
      copperMat.color.copy(tmpColor.copy(C_COPPER_BASE).lerp(C_COPPER_HOT, 0.55 * uT));
      heatArrows.forEach((ar) => { ar.scale.set((0.88 - 0.25 * uGap) * (0.75 + 0.35 * uT), 1, 1); });
      const heatAlpha = 0.42 + 0.40 * uT - 0.14 * uGap;
      heatShaftMat.opacity = heatAlpha;
      heatTipMat.opacity = heatAlpha;

      feedTank.setTemp(`${Math.round(tf)} °C`, '#fb923c');
      feedMeter.setFlow((met.qF - 0.2) / 1.8);
      coolMeter.setFlow((met.qC - 0.2) / 1.8);
      feedPressSensor.setPressure(met.pBar, met.lep);
      coolPressSensor.setPressure(met.pCool, COOL_MAX_BAR);

      saltIons.forEach((ion) => {
        const cyc = mod(theta * 0.008 + ion.phase, 1);
        const approach = Math.sin(cyc * Math.PI);
        ion.mesh.position.x = feedXC - 0.10 + 0.34 * Math.pow(approach, 1.4);
        ion.mesh.position.y = CELL_Y1 - 0.25 - ((CELL_Y1 - ion.y0 + cyc * 0.45) % (CELL_H - 0.50));
      });

      const tds = calcTds(tf, theta, s);
      daq.update(s.mech.collected ?? COLLECT_START, tds, FEED_TDS, {
        pressureBar: met.pBar,
        lepBar: met.lep,
        flowFeed: met.qF,
      });

      if (phi < b[1]) {
        const k = clamp01(phi / Math.max(1, b[1]));
        parcel.position.set(feedXC - 0.16 + 0.50 * smooth(0, 1, k), 4.10 - (4.10 - TRACK_PORE_Y) * k, 0.36);
        parcelMat.color.copy(C_EVAP);
        pulseMat.opacity = 0;
      } else if (phi < b[2]) {
        const k = clamp01((phi - b[1]) / Math.max(1, b[2] - b[1]));
        parcel.position.set(MEM_X0 + (PLATE_X0 - 0.04 - MEM_X0) * k, TRACK_PORE_Y, 0.36);
        parcelMat.color.copy(C_VAP);
        pulseMat.opacity = 0;
      } else if (phi < b[3]) {
        const k = clamp01((phi - b[2]) / Math.max(1, b[3] - b[2]));
        parcel.position.set(
          PLATE_X0 - 0.05 + (gapXC - (PLATE_X0 - 0.05)) * smooth(0.55, 1, k),
          TRACK_PORE_Y - (TRACK_PORE_Y - (CELL_Y0 + 0.06)) * k,
          0.36 - 0.24 * k,
        );
        parcelMat.color.copy(C_COND);
        const pulseK = clamp01(k / 0.35);
        condensePulse.scale.setScalar(0.5 + 1.5 * pulseK);
        pulseMat.opacity = (1 - pulseK) * 0.78;
      } else {
        const k = clamp01((phi - b[3]) / Math.max(1, 360 - b[3]));
        drainCurve.getPointAt(k, pVec);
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
        { n: 1, name: 'Heated feed tank', at: (v) => v.set(FEED_TANK_X, 0.72, 0.56) },
        { n: 2, name: 'Feed flow meter', at: (v) => v.set(FEED_METER_X, 2.85, 0.12) },
        { n: 3, name: 'Feed pressure', at: (v) => v.copy(feedPressSensor.anchor) },
        { n: 4, name: 'Hydrophobic membrane', at: (v) => v.set(memXC, 4.18, 0.62) },
        { n: 5, name: 'Stagnant air gap', at: (v) => v.set(GAP_X1 - 0.14, 3.35, 0.62) },
        { n: 6, name: 'Copper condensing plate', at: (v) => v.set(plateXC, 4.18, 0.66) },
        { n: 7, name: 'Bottom permeate drain', at: (v) => drainCurve.getPointAt(0.45, v) },
        { n: 8, name: 'Coolant flow meter', at: (v) => v.set(COOL_METER_X, 2.85, 0.12) },
        { n: 9, name: 'Coolant reservoir', at: (v) => v.set(COOL_TANK_X, 0.72, 0.56) },
        { n: 10, name: 'TDS probe', at: (v) => v.copy(daq.anchors.probe) },
        { n: 11, name: 'Weighing platform', at: (v) => v.copy(daq.anchors.balance) },
        { n: 12, name: 'Monitoring display', at: (v) => v.copy(daq.anchors.monitor) },
        { n: 13, name: 'Coolant pressure', at: (v) => v.copy(coolPressSensor.anchor) },
      ],
      readouts: [
        { label: 'Feed / Coolant', value: ({ s }) => `${Math.round(feedTemp(s))} °C / ${TC} °C` },
        {
          label: 'Air gap / Thermal eff.',
          value: ({ s }) => {
            const m = calcMetrics(feedTemp(s), s);
            return `${m.gapMm.toFixed(1)} mm · ${Math.round(m.eta * 100)}%`;
          },
        },
        { label: 'Flow (Feed / Cool)', value: ({ s }) => `${(s.params.flowFeed ?? 0.8).toFixed(2)} / ${(s.params.flowCool ?? 1.0).toFixed(2)} L/m` },
        {
          label: 'Press (F/C · LEP)',
          value: ({ s }) => {
            const m = calcMetrics(feedTemp(s), s);
            const flag = m.wetting ? ' WET!' : m.coolHigh ? ' HI-P!' : '';
            return { text: `${m.pBar.toFixed(2)}/${m.pCool.toFixed(2)} · ${m.lep.toFixed(2)} bar${flag}`, cls: m.wetting || m.coolHigh ? 'hot' : '' };
          },
        },
        {
          label: 'Vapour ΔP / Flux',
          value: ({ s }) => {
            const m = calcMetrics(feedTemp(s), s);
            return { text: `${m.dpv.toFixed(1)} kPa · ${m.flux.toFixed(1)} LMH`, cls: 'on' };
          },
        },
        {
          label: 'Permeate weight',
          value: ({ s }) => ({ text: `${(s.mech.collected ?? COLLECT_START).toFixed(1)} g`, cls: (s.mech.collected ?? 0) >= 90 ? 'hot' : '' }),
        },
        {
          label: 'Permeate TDS',
          value: ({ s }) => {
            const met = calcMetrics(feedTemp(s), s);
            const tds = calcTds(feedTemp(s), s.theta, s);
            const rej = (100 * (1 - tds / FEED_TDS)).toFixed(2);
            const tdsTxt = tds >= 100 ? `${Math.round(tds)} ppm` : `${tds.toFixed(1)} ppm`;
            return { text: `${tdsTxt} (${rej}%)`, cls: met.wetting ? 'hot' : 'on' };
          },
        },
      ],
    };
  },
};
