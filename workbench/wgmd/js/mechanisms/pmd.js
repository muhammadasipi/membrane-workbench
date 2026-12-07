/* =========================================================================
   Mechanism: Photothermal Membrane Distillation (PMD) full benchtop rig.
   Matches the vertical elevated module orientation of WGMD with ambient feed
   tank + rotameter (left), solar lamp beaming into quartz window + localized
   photothermal absorber (center-top), DAQ balance/TDS/monitor (lower-center),
   and coolant tank + rotameter (right).
   ========================================================================= */
import { HUES, mod, clamp01, smooth, D2R } from '../kit.js';
import { buildPermeateDaq, buildReservoirTank, buildFlowMeter, buildPressureSensor } from '../daq.js';

// ---------- coupled solar-thermal PMD energy balance ----------
const TF_BULK = 25;         // ambient saline feed temperature (deg C)
const TC = 20;              // cold coolant bulk temperature (deg C)
const AW_SEAWATER = 0.981;  // water activity for 3.5 wt% NaCl feed
const ALPHA_SOL = 0.94;     // broadband solar absorptance of absorber coating
const HF = 18;              // feed convection heat-loss coeff (W m^-2 K^-1)
const HP = 160;             // permeate-side cooling coeff (W m^-2 K^-1)
const UM = 22;              // membrane conductive heat-loss coeff (W m^-2 K^-1)
const CM = 0.24;            // membrane mass-transfer coeff (kg m^-2 h^-1 kPa^-1)
const HFG_CONV = 666.7;     // W m^-2 per LMH (h_fg = 2400 kJ/kg)
const COLLECT_START = 6;
const COLLECT_MAX = 50;
const FEED_TDS = 35000;
const COOL_MAX_BAR = 2.00;

function solarSuns(s) {
  return 0.5 + 4.5 * clamp01(s?.input ?? 0.333); // 0.5..5.0 suns (default 2.0 suns)
}

function antoineKPa(tempC) {
  return 0.133322 * Math.pow(10, 8.07131 - 1730.63 / (233.426 + tempC));
}

function calcPmdMetrics(suns, s) {
  const qF = s?.params?.flowFeed ?? 0.8;
  const qC = s?.params?.flowCool ?? 1.0;
  const pBar = s?.params?.pressure ?? 0.4;
  const pCool = s?.params?.pressureCool ?? 0.35;
  const hfEff = 10 + 10 * (qF / 0.8);
  const hpEff = 110 + 50 * (qC / 1.0) + 8 * clamp01((pCool - 0.1) / 2.4);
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
      tpm = TC + (UM * (tfm - tpm) + HFG_CONV * flux) / hpEff;
    }
    const qOut = hfEff * (tfm - TF_BULK) + UM * (tfm - tpm) + HFG_CONV * flux;
    if (qOut < qSol) lo = tfm;
    else hi = tfm;
  }

  dpv = Math.max(0, AW_SEAWATER * antoineKPa(tfm) - antoineKPa(tpm));
  const baseFlux = CM * dpv;
  const gammaRatio = (72.74 - 0.154 * (tfm - 20)) / 72.74;
  const lep = 1.85 * Math.max(0.75, gammaRatio);
  const wetting = pBar > lep;
  const coolHigh = pCool > COOL_MAX_BAR;
  flux = wetting ? baseFlux + 4.5 * (pBar - lep) : baseFlux;
  const etaSol = (HFG_CONV * baseFlux) / (suns * 1000);
  return { suns, tfm, tpm, dpv, flux, etaSol, qF, qC, pBar, pCool, lep, wetting, coolHigh };
}

function calcTds(suns, theta, s) {
  const met = calcPmdMetrics(suns, s);
  const base = Math.max(0.5, 3.4 + 0.30 * suns + 0.12 * Math.sin(theta * D2R * 2));
  if (!met.wetting) return base;
  return Math.min(FEED_TDS, base + 3600 * Math.pow(met.pBar - met.lep, 1.35));
}

function tempProfile(u, suns, s) {
  const m = calcPmdMetrics(suns, s);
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

// ---------- elevated vertical PMD module & bench coordinates ----------
const CELL_Y0 = 2.15;
const CELL_Y1 = 4.40;
const CELL_H = CELL_Y1 - CELL_Y0;
const CELL_YC = (CELL_Y0 + CELL_Y1) / 2;
const CELL_D = 1.28;

const WIN_X0 = -1.42, WIN_X1 = -1.32;
const FEED_X0 = -1.32, FEED_X1 = -0.70;
const ABS_X0 = -0.70, ABS_X1 = -0.58;
const MEM_X0 = -0.58, MEM_X1 = -0.24;
const GAP_X0 = -0.24, GAP_X1 = 0.36;
const PLATE_X0 = 0.36, PLATE_X1 = 0.52;
const COOL_X0 = 0.52, COOL_X1 = 1.18;

const PORE_YS = [2.45, 2.85, 3.25, 3.65, 4.05];
const PORE_H = 0.095;
const TRACK_PORE_Y = PORE_YS[2];

const LAMP_X = -2.85;
const FEED_TANK_X = -4.20;
const FEED_METER_X = -4.72;
const COOL_TANK_X = 4.10;
const COOL_METER_X = 4.62;
const FLASK_X = -0.68;
const MON_X = 0.92;

const C = { solar: HUES.red, evap: HUES.ochre, vap: HUES.blue, out: HUES.grey };

export default {
  id: 'pmd',
  meta: {
    badge: '3D PMD',
    pageTitle: 'Photothermal Membrane Distillation (PMD)',
    shortTitle: 'Photothermal Membrane Distillation (PMD)',
    fig: 'Fig. 04',
    caption: 'Solar-driven PMD rig · optical quartz window · photothermal absorber · TDS & weight DAQ',
    title: 'Photothermal Membrane Distillation (PMD)',
    lede: 'Localized solar absorption heats only the membrane interface while bulk brine stays near ambient temperature.',
    titleBlock: { title: 'Solar PMD bench rig', dwg: 'MD-PM-004', scale: 'NTS' },
    alt: 'Interactive 3D benchtop Photothermal Membrane Distillation rig with feed tank, coolant tank, flow meters, solar lamp, TDS probe, weighing balance, and monitor',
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
      name: 'Solar absorb',
      nick: 'heat',
      list: 'Absorb',
      short: 'SOLAR',
      key: 'Photothermal heat',
      color: C.solar,
      text: 'Collimated sunlight passes horizontally through the optical quartz window and ambient saline feed without heating the 25 °C bulk tank. Broadband coating absorbs 94% of incident light directly at the membrane face.',
    },
    {
      name: 'Surface evap',
      nick: 'boil',
      list: 'Evaporate',
      short: 'EVAP',
      key: 'Interfacial evap',
      color: C.evap,
      text: 'Localized interfacial temperature climbs well above the 25 °C brine circulating from the feed flow meter, evaporating pure water right at the hydrophobic menisci while salt ions bounce back into the retentate loop.',
    },
    {
      name: 'Vapour cross',
      nick: 'cross',
      list: 'Diffuse',
      short: 'VAPOUR',
      key: 'Pore diffusion',
      color: C.vap,
      text: 'Pure water vapour diffuses horizontally through the air-filled porous PVDF membrane from the hot photothermal coating into the cooler permeate water gap cooled by the counter-current coolant loop.',
    },
    {
      name: 'Condense out',
      nick: 'collect',
      list: 'Collect',
      short: 'COLLECT',
      key: 'Permeate DAQ',
      color: C.out,
      text: 'Condensed permeate overflows around the side into the graduated beaker on the electronic balance. Both balance weight and submerged TDS probe readings stream continuously to the DAQ monitoring display.',
    },
  ],
  bounds: boundsOf,
  instances: { count: 1, label: 'Solar Cell', short: 'PMD', offset: [0] },
  driver: {
    inputLabel: 'Solar irradiance',
    inputHint: 'Adjusts incident sunlight (0.5 to 5.0 suns) for localized photothermal heating.',
    input: 0.333,
    start: calcPmdMetrics(2.0).flux,
    target: (x, s) => calcPmdMetrics(0.5 + 4.5 * x, s).flux,
    inputFormat: (x) => `${(0.5 + 4.5 * x).toFixed(1)} suns`,
    inertia: 2.2,
    degPerSec: (flux) => 22 + flux * 28,
  },
  params: [
    { key: 'flowFeed', label: 'Feed flow meter', min: 0.2, max: 2.0, step: 0.05, value: 0.8, format: (v) => `${v.toFixed(2)} L/min` },
    { key: 'flowCool', label: 'Coolant flow meter', min: 0.2, max: 2.0, step: 0.05, value: 1.0, format: (v) => `${v.toFixed(2)} L/min` },
    { key: 'pressure', label: 'Feed water pressure', min: 0.1, max: 2.5, step: 0.05, value: 0.4, format: (v) => `${v.toFixed(2)} bar` },
    { key: 'pressureCool', label: 'Coolant pressure', min: 0.1, max: 2.5, step: 0.05, value: 0.35, format: (v) => `${v.toFixed(2)} bar` },
  ],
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
    y: (phi, s) => tempProfile(phi / 360, solarSuns(s), s),
    yUnit: '°C',
    xTicks: ['feed', 'photothermal', 'permeate'],
    yMin: 80,
  },
  chart: {
    label: 'Transport cycle',
    note: 'Interfacial T_fm peaks above 25 °C feed bulk; raise Solar irradiance to accelerate vapour flux.',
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
  compactCallouts: [1, 3, 5, 8, 10, 12],

  build(kit, { state }) {
    const { THREE, part, ghost, ghostRings, toon, M, lineMat, inkRing, xCyl, stream, scene } = kit;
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

    /* ---------- Bench surface line & rear gantry supporting elevated PMD module ---------- */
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

    const modTopBar = part(new THREE.BoxGeometry(2.90, 0.14, CELL_D + 0.24), M.dark);
    modTopBar.position.set(-0.12, CELL_Y1 + 0.07, 0);
    housingGroup.add(modTopBar);

    const modBotBar = part(new THREE.BoxGeometry(2.90, 0.12, CELL_D + 0.24), M.dark);
    modBotBar.position.set(-0.12, CELL_Y0 - 0.06, 0);
    housingGroup.add(modBotBar);

    /* ---------- Bench Peripherals: Ambient Feed Tank, Coolant Tank, Flow Meters, DAQ ---------- */
    const feedTank = buildReservoirTank(kit, {
      x: FEED_TANK_X,
      liquidColor: 0x5698eb,
      showCoil: false,
      label: 'AMBIENT FEED',
      initTemp: '25 °C',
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

    const feedMeter = buildFlowMeter(kit, { x: FEED_METER_X, y: 2.85, bobColor: 0x0f52ba });
    const coolMeter = buildFlowMeter(kit, { x: COOL_METER_X, y: 2.85, bobColor: 0x0f52ba });
    const pressSensor = buildPressureSensor(kit, { x: -2.65, y: 4.58, z: 0, mode: 'feed', tag: 'FEED' });
    const coolPressSensor = buildPressureSensor(kit, { x: 2.50, y: 4.52, z: -0.04, mode: 'coolant', tag: 'COOL' });
    root.add(feedMeter.group, coolMeter.group, pressSensor.group, coolPressSensor.group);

    const daq = buildPermeateDaq(kit, {
      flaskX: FLASK_X,
      flaskR: 0.38,
      flaskH: 1.18,
      monX: MON_X,
      collectMax: COLLECT_MAX,
      liquidColor: C.vap,
    });
    root.add(daq.group);
    state.mech.resetDaq = () => daq.resetHistory();

    /* ---------- Horizontal Solar Simulator Lamp + Collimated Sunbeams ---------- */
    const lampBody = part(new THREE.BoxGeometry(0.16, 1.88, 1.02), M.steel);
    lampBody.position.set(LAMP_X, CELL_YC, 0);
    solarGroup.add(lampBody);

    const lampSupport = part(new THREE.BoxGeometry(0.10, CELL_YC - 0.10, 0.14), M.dark);
    lampSupport.position.set(LAMP_X, (CELL_YC - 0.10) / 2, -0.35);
    solarGroup.add(lampSupport);

    const lampStripMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.72 });
    const lampStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.66, 0.84), lampStripMat);
    lampStrip.position.set(LAMP_X + 0.09, CELL_YC, 0);
    solarGroup.add(lampStrip);

    const beamLen = ABS_X0 - (LAMP_X + 0.12);
    const beamMats = PORE_YS.map((py) => {
      const bm = new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.16, depthWrite: false });
      const beam = new THREE.Mesh(xCyl(0.09, beamLen, 14, true), bm);
      beam.position.set((LAMP_X + 0.12 + ABS_X0) / 2, py, 0.22);
      beam.renderOrder = 2;
      solarGroup.add(beam);
      return bm;
    });

    const solarStreams = [2.65, 3.25, 3.85].map((sy) => stream([
      new THREE.Vector3(LAMP_X + 0.14, sy, 0.32),
      new THREE.Vector3(-1.75, sy, 0.32),
      new THREE.Vector3(ABS_X0 - 0.03, sy, 0.32),
    ], C.evap, { parent: solarGroup, count: 14, size: 5.0 }));

    /* ---------- Optical Quartz Window (left face of elevated PMD cell) ---------- */
    const winW = WIN_X1 - WIN_X0;
    const winXC = (WIN_X0 + WIN_X1) / 2;
    const winGlass = part(new THREE.BoxGeometry(winW, CELL_H - 0.08, CELL_D - 0.08), M.glass, { edges: false, outline: false });
    winGlass.position.set(winXC, CELL_YC, 0);
    housingGroup.add(winGlass);

    const winFrame = ghost(new THREE.BoxGeometry(winW + 0.02, CELL_H, CELL_D));
    winFrame.position.set(winXC, CELL_YC, 0);
    housingGroup.add(winFrame);

    /* ---------- Ambient Saline Feed Channel + Feed Loop ---------- */
    const feedW = FEED_X1 - FEED_X0;
    const feedXC = (FEED_X0 + FEED_X1) / 2;
    const feedShell = ghost(new THREE.BoxGeometry(feedW, CELL_H, CELL_D));
    feedShell.position.set(feedXC, CELL_YC, 0);
    housingGroup.add(feedShell);

    const feedFluidMat = new THREE.MeshBasicMaterial({
      color: C_FEED_COOL.clone(),
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const feedFluid = new THREE.Mesh(new THREE.BoxGeometry(feedW - 0.03, CELL_H - 0.04, CELL_D - 0.04), feedFluidMat);
    feedFluid.position.set(feedXC, CELL_YC, 0);
    feedFluid.renderOrder = 2;
    flowGroup.add(feedFluid);

    // Feed supply rises past flow meter above solar lamp into top of feed channel
    const feedSupplyCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(FEED_METER_X, feedTank.topY - 0.15, 0),
      new THREE.Vector3(FEED_METER_X, 2.49, 0),
      new THREE.Vector3(FEED_METER_X, 3.21, 0),
      new THREE.Vector3(FEED_METER_X, 4.52, 0),
      new THREE.Vector3(-2.80, 4.58, 0),
      new THREE.Vector3(feedXC, 4.46, 0),
      new THREE.Vector3(feedXC, 4.24, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedSupplyCurve, 44, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedSupplyCurve, 0.068, 6));

    // Retentate returns underneath solar lamp back into feed reservoir
    const feedReturnCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(feedXC, 2.22, -0.08),
      new THREE.Vector3(feedXC, 1.92, -0.08),
      new THREE.Vector3(-2.65, 1.84, -0.08),
      new THREE.Vector3(FEED_TANK_X + 0.52, 1.56, -0.04),
      new THREE.Vector3(FEED_TANK_X + 0.48, feedTank.topY - 0.15, 0),
    ]);
    root.add(part(new THREE.TubeGeometry(feedReturnCurve, 36, 0.068, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(feedReturnCurve, 0.068, 5));

    const feedStream = stream([
      new THREE.Vector3(FEED_METER_X, 1.45, 0.04),
      new THREE.Vector3(FEED_METER_X, 2.85, 0.04),
      new THREE.Vector3(FEED_METER_X, 4.50, 0.04),
      new THREE.Vector3(-2.80, 4.58, 0.04),
      new THREE.Vector3(feedXC, 4.28, 0.12),
      new THREE.Vector3(feedXC + 0.06, 3.55, 0.14),
      new THREE.Vector3(feedXC - 0.05, 2.80, 0.14),
      new THREE.Vector3(feedXC, 2.20, 0.06),
      new THREE.Vector3(-2.65, 1.84, -0.04),
      new THREE.Vector3(FEED_TANK_X + 0.48, 1.35, 0),
    ], C.vap, { parent: flowGroup, count: 44, size: 5.5 });

    const saltIons = [2.42, 2.88, 3.34, 3.80].map((y0, idx) => {
      const ion = part(new THREE.SphereGeometry(0.044, 12, 10), M.ceramic, { outline: false });
      ion.position.set(feedXC + 0.08, y0, 0.30);
      flowGroup.add(ion);
      return { mesh: ion, y0, phase: idx * 0.25 };
    });

    /* ---------- Vertical Photothermal Absorber Coating + PVDF Porous Membrane ---------- */
    const absW = ABS_X1 - ABS_X0;
    const absXC = (ABS_X0 + ABS_X1) / 2;
    const memW = MEM_X1 - MEM_X0;
    const memXC = (MEM_X0 + MEM_X1) / 2;
    const absorberMat = toon('#8f98a7');

    const stripBounds = [CELL_Y0];
    PORE_YS.forEach((py) => stripBounds.push(py - PORE_H / 2, py + PORE_H / 2));
    stripBounds.push(CELL_Y1);

    for (let k = 0; k < stripBounds.length; k += 2) {
      const yA = stripBounds[k], yB = stripBounds[k + 1], hStrip = yB - yA;
      if (hStrip > 0.005) {
        const ab = part(new THREE.BoxGeometry(absW, hStrip, CELL_D - 0.04), absorberMat);
        ab.position.set(absXC, (yA + yB) / 2, 0);
        root.add(ab);

        const blk = part(new THREE.BoxGeometry(memW, hStrip, CELL_D - 0.04), M.ceramic);
        blk.position.set(memXC, (yA + yB) / 2, 0);
        root.add(blk);
      }
    }
    const memBack = part(new THREE.BoxGeometry(memW - 0.03, CELL_H - 0.04, 0.30), M.alloy, { outline: false });
    memBack.position.set(memXC, CELL_YC, -0.46);
    root.add(memBack);

    const localizedGlowMat = new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const localizedGlow = new THREE.Mesh(new THREE.BoxGeometry(0.07, CELL_H - 0.06, CELL_D - 0.06), localizedGlowMat);
    localizedGlow.position.set(ABS_X0, CELL_YC, 0);
    localizedGlow.renderOrder = 3;
    heatGroup.add(localizedGlow);

    const heatMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, transparent: true, opacity: 0.85 });
    const heatArrows = PORE_YS.map((py) => {
      const g = new THREE.Group();
      g.position.set(ABS_X0 - 0.08, py, 0.66);
      const shaft = new THREE.Mesh(xCyl(0.016, 0.22, 10), heatMat);
      shaft.position.x = -0.05;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.12, 12).rotateZ(-Math.PI / 2), heatMat);
      tip.position.x = 0.09;
      g.add(shaft, tip);
      heatGroup.add(g);
      return g;
    });

    const vapourStreams = PORE_YS.map((py) => {
      const men = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 12, 10, 0, Math.PI, 0, Math.PI),
        M.glass,
      );
      men.rotation.y = Math.PI / 2;
      men.scale.set(0.75, 1.0, 2.0);
      men.position.set(ABS_X0 - 0.01, py, 0.44);
      flowGroup.add(men);

      return stream([
        new THREE.Vector3(MEM_X0 + 0.01, py, 0.36),
        new THREE.Vector3(memXC, py, 0.36),
        new THREE.Vector3(MEM_X1 - 0.01, py, 0.36),
      ], C.evap, { parent: flowGroup, count: 9, size: 5.0 });
    });

    /* ---------- Permeate Gap, Copper Cooling Plate & Counter-Current Coolant Loop ---------- */
    const gapW = GAP_X1 - GAP_X0;
    const gapXC = (GAP_X0 + GAP_X1) / 2;
    const gapShell = ghost(new THREE.BoxGeometry(gapW, CELL_H, CELL_D));
    gapShell.position.set(gapXC, CELL_YC, 0);
    housingGroup.add(gapShell);

    const gapFluidMat = new THREE.MeshBasicMaterial({
      color: C_VAP.clone(),
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const gapFluid = new THREE.Mesh(new THREE.BoxGeometry(gapW - 0.03, CELL_H - 0.04, CELL_D - 0.04), gapFluidMat);
    gapFluid.position.set(gapXC, CELL_YC, 0);
    gapFluid.renderOrder = 2;
    flowGroup.add(gapFluid);

    const gapStream = stream([
      new THREE.Vector3(gapXC - 0.05, CELL_Y0 + 0.20, 0.20),
      new THREE.Vector3(gapXC + 0.04, CELL_YC, 0.22),
      new THREE.Vector3(gapXC, CELL_Y1 + 0.14, 0.08),
    ], C.vap, { parent: flowGroup, count: 22, size: 5.0 });

    const plateW = PLATE_X1 - PLATE_X0;
    const plateXC = (PLATE_X0 + PLATE_X1) / 2;
    const copperPlate = part(new THREE.BoxGeometry(plateW, CELL_H + 0.08, CELL_D + 0.08), M.copper);
    copperPlate.position.set(plateXC, CELL_YC, 0);
    root.add(copperPlate);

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

    /* ---------- Permeate Overflow Outlet arching around module into DAQ Beaker ---------- */
    const weirCollar = part(new THREE.CylinderGeometry(0.11, 0.14, 0.20, 20), M.steel);
    weirCollar.position.set(gapXC, CELL_Y1 + 0.14, 0);
    root.add(weirCollar);

    const outCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(gapXC, CELL_Y1 + 0.20, 0),
      new THREE.Vector3(gapXC + 0.35, 4.66, 0.08),
      new THREE.Vector3(1.56, 4.44, 0.14),
      new THREE.Vector3(1.62, 2.88, 0.16),
      new THREE.Vector3(1.38, 1.82, 0.14),
      new THREE.Vector3(daq.anchors.dropTop.x + 0.14, 1.70, 0.08),
      daq.anchors.dropTop.clone(),
    ]);
    root.add(part(new THREE.TubeGeometry(outCurve, 56, 0.058, 14), M.glass, { edges: false, outline: false }));
    root.add(ghostRings(outCurve, 0.058, 7));

    const permeateStream = stream(
      outCurve.getPoints(18).concat([new THREE.Vector3(daq.anchors.dropTop.x, 1.05, 0.06)]),
      C.vap,
      { parent: flowGroup, count: 30, size: 5.0 },
    );

    /* ---------- Tracked water parcel & interfacial evaporation pulse ---------- */
    const parcelMat = toon(C.solar);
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

    const pulseMat = new THREE.LineBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0 });
    const evapPulse = inkRing(0.13, 0, pulseMat, 28);
    evapPulse.rotation.z = Math.PI / 2;
    evapPulse.position.set(ABS_X0 - 0.02, TRACK_PORE_Y, 0.36);
    flowGroup.add(evapPulse);

    /* ---------- pose(theta, dt, state) ---------- */
    let lastTheta = state.theta;
    const pVec = new THREE.Vector3();

    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < 180 ? dTheta : 0;

      const suns = solarSuns(s);
      const met = calcPmdMetrics(suns, s);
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
          daq.resetHistory();
        }
      }

      const adv = Math.max(0, step) / 360;
      const fluxBoost = 0.60 + met.flux / 4.0;
      feedStream.advance(adv * (0.28 + 0.42 * met.qF));
      coolantStream.advance(adv * (0.28 + 0.42 * met.qC));
      gapStream.advance(adv * 0.48 * fluxBoost);
      permeateStream.advance(adv * 0.72 * fluxBoost);
      solarStreams.forEach((ss, idx) => ss.advance(adv * (0.9 + idx * 0.08) * (0.65 + uS * 0.85)));
      vapourStreams.forEach((vs, idx) => vs.advance(adv * (0.85 + idx * 0.04) * fluxBoost));

      const vis = clamp01(0.55 + 0.42 * fluxBoost);
      feedStream.mat.opacity = vis;
      coolantStream.mat.opacity = vis;
      gapStream.mat.opacity = vis;
      permeateStream.mat.opacity = vis;
      vapourStreams.forEach((vs) => {
        vs.mat.opacity = vis;
        vs.mat.color.setHex(met.wetting ? 0xdc2626 : 0xd97706);
      });
      solarStreams.forEach((ss) => { ss.mat.opacity = clamp01(0.45 + 0.55 * uS); });

      beamMats.forEach((bm) => { bm.opacity = 0.08 + 0.24 * uS; });
      lampStripMat.opacity = 0.38 + 0.58 * uS;
      absorberMat.color.copy(tmpColor.copy(C_ABS_BASE).lerp(C_ABS_HOT, 0.2 + 0.8 * uS));
      localizedGlowMat.opacity = 0.14 + 0.36 * uS;
      feedFluidMat.color.copy(tmpColor.copy(C_FEED_COOL).lerp(C_FEED_WARM, 0.12 + 0.20 * uS));
      heatArrows.forEach((ar) => { ar.scale.set(0.75 + 0.40 * uS, 1, 1); });
      heatMat.opacity = 0.45 + 0.48 * uS;

      feedMeter.setFlow((met.qF - 0.2) / 1.8);
      coolMeter.setFlow((met.qC - 0.2) / 1.8);
      pressSensor.setPressure(met.pBar, met.lep);
      coolPressSensor.setPressure(met.pCool, COOL_MAX_BAR);

      saltIons.forEach((ion) => {
        const cyc = mod(theta * 0.008 + ion.phase, 1);
        const approach = Math.sin(cyc * Math.PI);
        ion.mesh.position.x = feedXC + 0.10 - 0.32 * Math.pow(approach, 1.4);
        ion.mesh.position.y = CELL_Y1 - 0.25 - ((CELL_Y1 - ion.y0 + cyc * 0.45) % (CELL_H - 0.50));
      });

      const tds = calcTds(suns, theta, s);
      daq.update(s.mech.collected ?? COLLECT_START, tds, FEED_TDS, {
        pressureBar: met.pBar,
        lepBar: met.lep,
        flowFeed: met.qF,
      });

      if (phi < b[1]) {
        const k = clamp01(phi / Math.max(1, b[1]));
        parcel.position.set(-2.40 + (ABS_X0 - (-2.40)) * k, TRACK_PORE_Y, 0.36);
        parcelMat.color.copy(C_SOLAR);
        pulseMat.opacity = 0;
      } else if (phi < b[2]) {
        const k = clamp01((phi - b[1]) / Math.max(1, b[2] - b[1]));
        parcel.position.set(ABS_X0 + (MEM_X0 - ABS_X0) * k, TRACK_PORE_Y + 0.03 * Math.sin(k * Math.PI), 0.36);
        parcelMat.color.copy(C_EVAP);
        evapPulse.scale.setScalar(0.5 + 1.5 * k);
        pulseMat.opacity = (1 - k) * 0.82;
      } else if (phi < b[3]) {
        const k = clamp01((phi - b[2]) / Math.max(1, b[3] - b[2]));
        parcel.position.set(MEM_X0 + memW * k, TRACK_PORE_Y, 0.36);
        parcelMat.color.copy(C_VAP);
        pulseMat.opacity = 0;
      } else {
        const k = clamp01((phi - b[3]) / Math.max(1, 360 - b[3]));
        outCurve.getPointAt(k, pVec);
        parcel.position.copy(pVec);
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
        { n: 1, name: 'Ambient feed tank', at: (v) => v.set(FEED_TANK_X, 0.72, 0.56) },
        { n: 2, name: 'Feed flow meter', at: (v) => v.set(FEED_METER_X, 2.85, 0.12) },
        { n: 3, name: 'Feed pressure', at: (v) => v.copy(pressSensor.anchor) },
        { n: 4, name: 'Solar simulator rays', at: (v) => v.set(-2.25, 3.65, 0.32) },
        { n: 5, name: 'Photothermal coating', at: (v) => v.set(absXC, 3.65, 0.62) },
        { n: 6, name: 'Hydrophobic membrane', at: (v) => v.set(memXC, 2.85, 0.62) },
        { n: 7, name: 'Permeate outlet', at: (v) => outCurve.getPointAt(0.28, v) },
        { n: 8, name: 'Coolant flow meter', at: (v) => v.set(COOL_METER_X, 2.85, 0.12) },
        { n: 9, name: 'Coolant reservoir', at: (v) => v.set(COOL_TANK_X, 0.72, 0.56) },
        { n: 10, name: 'TDS probe', at: (v) => v.copy(daq.anchors.probe) },
        { n: 11, name: 'Weighing platform', at: (v) => v.copy(daq.anchors.balance) },
        { n: 12, name: 'Monitoring display', at: (v) => v.copy(daq.anchors.monitor) },
        { n: 13, name: 'Coolant pressure', at: (v) => v.copy(coolPressSensor.anchor) },
      ],
      readouts: [
        { label: 'Bulk / Peak T_fm', value: ({ s }) => `${TF_BULK} °C / ${calcPmdMetrics(solarSuns(s), s).tfm.toFixed(1)} °C` },
        { label: 'Flow (Feed / Cool)', value: ({ s }) => `${(s.params.flowFeed ?? 0.8).toFixed(2)} / ${(s.params.flowCool ?? 1.0).toFixed(2)} L/m` },
        {
          label: 'Press (F/C · LEP)',
          value: ({ s }) => {
            const m = calcPmdMetrics(solarSuns(s), s);
            const flag = m.wetting ? ' WET!' : m.coolHigh ? ' HI-P!' : '';
            return { text: `${m.pBar.toFixed(2)}/${m.pCool.toFixed(2)} · ${m.lep.toFixed(2)} bar${flag}`, cls: m.wetting || m.coolHigh ? 'hot' : '' };
          },
        },
        {
          label: 'Vapour ΔP / Flux',
          value: ({ s }) => {
            const m = calcPmdMetrics(solarSuns(s), s);
            return { text: `${m.dpv.toFixed(2)} kPa · ${m.flux.toFixed(2)} LMH`, cls: 'on' };
          },
        },
        {
          label: 'Permeate weight',
          value: ({ s }) => ({ text: `${(s.mech.collected ?? COLLECT_START).toFixed(1)} g`, cls: (s.mech.collected ?? 0) >= 45 ? 'hot' : '' }),
        },
        {
          label: 'Permeate TDS',
          value: ({ s }) => {
            const met = calcPmdMetrics(solarSuns(s), s);
            const tds = calcTds(solarSuns(s), s.theta, s);
            const rej = (100 * (1 - tds / FEED_TDS)).toFixed(2);
            const tdsTxt = tds >= 100 ? `${Math.round(tds)} ppm` : `${tds.toFixed(1)} ppm`;
            return { text: `${tdsTxt} (${rej}%)`, cls: met.wetting ? 'hot' : 'on' };
          },
        },
      ],
    };
  },
};
