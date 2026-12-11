/* =========================================================================
   Mechanism: Horizontal Benchtop Electrospinning for PVDF Nanofiber Membranes.
   Features syringe pump + polymer syringe + metallic spinneret (left), live
   HV DC supply (lower-left), Taylor cone / dripping onset + straight jet +
   3D spiral whipping instability + solvent evaporation + electric field lines
   (center), and switchable Rotating Drum / Flat Plate grounded collector
   mounted on a sliding tip-to-collector distance rail (right).
   ========================================================================= */
import { HUES, mod, clamp01 } from '../kit.js';

// ---------- electrospinning physics & membrane morphology model ----------
function appliedKv(s) {
  return 5 + 25 * clamp01(s?.input ?? 0.44); // 5..30 kV (default 16.0 kV)
}

function calcEspinMetrics(kv, s) {
  const conc = s?.params?.conc ?? 15.0;       // wt% PVDF / PVDF-HFP
  const flow = s?.params?.flow ?? 1.0;        // mL/h
  const dist = s?.params?.dist ?? 15.0;       // cm tip-to-collector
  const rpm = s?.params?.rpm ?? 400;          // rotating drum RPM
  const collector = s?.params?.collector ?? 'drum';

  const vCrit = 7.2 + 0.14 * (dist - 8) + 0.15 * (conc - 12);
  const eField = kv / Math.max(4, dist);      // kV/cm
  const dripping = kv < vCrit;

  const baseD = 320
    * Math.pow(conc / 15, 2.25)
    * Math.pow(flow / 1.0, 0.30)
    * Math.pow(Math.max(0.35, eField) / 1.07, -0.52);
  const drumStretch = collector === 'drum' ? (1 - 0.16 * clamp01(rpm / 2000)) : 1.0;
  const diamNm = dripping ? 0 : Math.min(950, Math.max(85, baseD * drumStretch));

  let status = 'Smooth nanofibers';
  let statusCls = 'on';
  if (dripping) {
    status = 'Dripping (V < V_crit)';
    statusCls = 'hot';
  } else if (conc < 12.0) {
    status = 'Beaded fibers (low wt%)';
    statusCls = 'hot';
  } else if (dist < 10.5 && flow > 1.4) {
    status = 'Wet / fused fibers';
    statusCls = 'hot';
  } else if (kv > 24.5 && eField > 1.85) {
    status = 'Multi-jet branching';
    statusCls = 'hot';
  } else if (conc > 20.0 && flow < 0.6) {
    status = 'High visc. / clog risk';
    statusCls = 'hot';
  }

  const alignPct = collector === 'drum'
    ? Math.round(12 + 78 * Math.pow(clamp01(rpm / 2000), 1.3))
    : 8;
  const poreUm = dripping
    ? 0
    : (diamNm / 1000) * (collector === 'drum' ? (2.4 - 0.45 * clamp01(rpm / 2000)) : 2.55);
  const wcaDeg = dripping
    ? 0
    : Math.min(146, Math.max(115, 134 - 0.015 * (diamNm - 300)
      - (status.startsWith('Wet') ? 14 : 0)
      + (status.startsWith('Beaded') ? 4 : 0)));
  const currentUa = dripping ? 0.4 + 0.15 * kv : Math.min(18, 0.6 + 0.32 * kv * Math.pow(flow, 0.35) * (15 / dist));

  return {
    kv, conc, flow, dist, rpm, collector,
    vCrit, eField, dripping, diamNm,
    status, statusCls, alignPct, poreUm, wcaDeg, currentUa,
  };
}

function jetThinningUm(u, kv, s) {
  const m = calcEspinMetrics(kv, s);
  const x = clamp01(u);
  if (m.dripping) return 22 * (1 - 0.35 * x);
  const dFinalUm = m.diamNm / 1000;
  const dStartUm = 18 * Math.pow(m.flow, 0.20) * Math.pow(m.conc / 15, 0.45);
  if (x < 0.28) {
    const t = x / 0.28;
    return dStartUm * Math.pow(0.55, t);
  }
  const t = (x - 0.28) / 0.72;
  const dMid = dStartUm * 0.55;
  return dFinalUm + (dMid - dFinalUm) * Math.exp(-5.4 * t);
}

function boundsOf(s) {
  const u = clamp01((appliedKv(s) - 5) / 25);
  return [
    0,
    Math.round(82 - 16 * u),
    Math.round(160 - 24 * u),
    Math.round(282 - 14 * u),
  ];
}

// ---------- benchtop 3D coordinates ----------
const JET_Y = 2.68;
const NEEDLE_X = -1.20;
const RAIL_X0 = 1.25;
const RAIL_X1 = 4.35;

function collectorXOf(distCm) {
  const k = clamp01((distCm - 8) / 14);
  return 1.75 + k * 2.15; // 1.75 (8 cm) .. 3.90 (22 cm)
}

const C = { cone: HUES.red, jet: HUES.ochre, whip: HUES.blue, mat: HUES.grey };

export default {
  id: 'espin',
  meta: {
    badge: '3D FABRICATION',
    pageTitle: 'Electrospinning Nanofiber Membrane Fabrication',
    shortTitle: '3D Electrospinning (Membrane Fabrication)',
    fig: 'Fig. 05',
    caption: 'Horizontal benchtop electrospinning · syringe pump · HV DC supply · whipping jet · drum & flat plate collectors',
    title: '3D Electrospinning (Membrane Fabrication)',
    lede: 'Horizontal electrospinning bench rig with syringe pump, HV supply, whipping jet stretching, and switchable drum/plate collectors.',
    titleBlock: { title: 'Electrospinning rig', dwg: 'MF-ES-005', scale: 'NTS' },
    alt: 'Interactive 3D horizontal electrospinning benchtop setup with syringe pump, high-voltage power supply, Taylor cone, whipping jet, and switchable rotating drum or flat plate collector',
    siblings: [],
    layout: 'sheet',
  },
  cycle: 360,
  start: 24,
  phases: [
    {
      name: 'Taylor cone',
      nick: 'charge',
      list: 'Taylor cone',
      short: 'CONE',
      key: 'Charge buildup',
      color: C.cone,
      text: 'The syringe pump meters PVDF polymer solution to the stainless spinneret needle while the HV DC supply charges the droplet. Once applied voltage exceeds V_crit, electrostatic repulsion overcomes surface tension and draws the meniscus into a conical Taylor cone.',
    },
    {
      name: 'Straight jet',
      nick: 'eject',
      list: 'Straight jet',
      short: 'JET',
      key: 'Axial stretch',
      color: C.jet,
      text: 'A thin charged polymer jet erupts from the Taylor cone apex and travels linearly along the electric field axis, accelerating and thinning as axial electric stress overcomes viscoelastic resistance.',
    },
    {
      name: 'Whipping zone',
      nick: 'whip',
      list: 'Whipping',
      short: 'WHIPPING',
      key: 'Solvent evap.',
      color: C.whip,
      text: 'Repulsive surface charges trigger bending (whipping) instability, spiraling the jet into a widening 3D cone. Rapid stretching reduces diameter to hundreds of nanometers while volatile solvent evaporates mid-flight.',
    },
    {
      name: 'Fiber deposit',
      nick: 'collect',
      list: 'Collect',
      short: 'MAT',
      key: 'Nanofiber mat',
      color: C.mat,
      text: 'Dry hydrophobic nanofibers land on the grounded collector. Switch between a Rotating Drum (random at low RPM, aligned at high RPM) and a static Flat Plate to build an isotropic non-woven membrane mat.',
    },
  ],
  bounds: boundsOf,
  instances: { count: 1, label: 'Spinneret', short: 'ESPIN', offset: [0] },
  driver: {
    inputLabel: 'Applied voltage',
    inputHint: 'Adjusts HV DC supply (5 to 30 kV). Below V_crit (~8.6 kV), solution drips instead of jetting.',
    input: 0.44,
    start: calcEspinMetrics(16.0).diamNm,
    target: (x, s) => calcEspinMetrics(5 + 25 * x, s).diamNm,
    inputFormat: (x) => `${(5 + 25 * x).toFixed(1)} kV`,
    inertia: 3.0,
    degPerSec: (diam) => (diam <= 1 ? 52 : 64 + Math.max(0, 600 - diam) * 0.14),
  },
  choices: [
    {
      key: 'collector',
      label: 'Collector type',
      value: 'drum',
      options: [
        { value: 'drum', label: 'Rotating drum' },
        { value: 'plate', label: 'Flat plate' },
      ],
    },
  ],
  params: [
    { key: 'conc', label: 'Polymer conc. (PVDF)', min: 10, max: 22, step: 0.5, value: 15.0, format: (v) => `${v.toFixed(1)} wt%` },
    { key: 'flow', label: 'Syringe flow rate', min: 0.2, max: 3.0, step: 0.1, value: 1.0, format: (v) => `${v.toFixed(1)} mL/h` },
    { key: 'dist', label: 'Tip-to-collector dist.', min: 8, max: 22, step: 1, value: 15, format: (v) => `${Math.round(v)} cm` },
    { key: 'rpm', label: 'Drum collector speed', min: 0, max: 2000, step: 50, value: 400, format: (v) => `${Math.round(v)} RPM` },
  ],
  speeds: [4, 2, 1],
  speed: 2,
  gauge: {
    max: 900,
    red: 720,
    minor: 25,
    major: 100,
    label: 'FIBER · NM',
    unit: 'nm',
    value: (s) => s.rate,
    readout: (v) => (v < 10 ? 'DRIP' : String(Math.round(v))),
  },
  plot: {
    label: 'Jet thinning profile',
    x: (phi) => phi / 360,
    y: (phi, s) => jetThinningUm(phi / 360, appliedKv(s), s),
    yUnit: 'µm',
    xTicks: ['Taylor cone', 'whipping zone', 'collector'],
    yMin: 22,
  },
  chart: {
    label: 'Fabrication cycle',
    note: 'Adjust Applied voltage, Polymer conc., Flow rate, Distance, and Collector type (Drum vs Flat Plate) to inspect fiber diameter and morphology.',
    markers: [
      { at: (s) => boundsOf(s)[1], kind: 'tick' },
      { at: (s) => boundsOf(s)[2], kind: 'tick' },
    ],
  },
  layers: [
    { key: 'field', label: 'E-field', on: true },
    { key: 'evap', label: 'Solvent evap.', on: true },
    { key: 'flow', label: 'Jet & fibers', on: true },
  ],
  actions: [
    {
      label: 'Reset mat',
      run: (s) => {
        s.mech.matThickness = 6;
        s.mech.syringeFill = 0.88;
      },
    },
  ],
  view: {
    target: [-0.25, 2.05, 0],
    dir: [0.35, 1.35, 8.6],
    radius: 5.05,
    radiusFigure: 5.15,
    radiusCompact: 5.7,
    minDist: 7,
    maxDist: 48,
    box: [[-4.8, 0, -1.0], [4.5, 4.35, 1.0]],
  },
  compactCallouts: [1, 3, 5, 6, 9, 10],

  build(kit, { state }) {
    const { THREE, part, ghost, toon, M, lineMat, ghostLine, xCyl, scene } = kit;
    const root = new THREE.Group();
    scene.add(root);

    state.mech.matThickness = 18;
    state.mech.syringeFill = 0.85;

    const fieldGroup = new THREE.Group();
    const evapGroup = new THREE.Group();
    const flowGroup = new THREE.Group();
    root.add(fieldGroup, evapGroup, flowGroup);

    const C_CONE = new THREE.Color(C.cone);
    const C_JET = new THREE.Color(C.jet);
    const C_WHIP = new THREE.Color(C.whip);
    const C_MAT = new THREE.Color(C.mat);

    /* ---------- Benchtop line & sliding distance rail ---------- */
    root.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-5.2, 0, 0), new THREE.Vector3(5.0, 0, 0)]),
      lineMat,
    ));

    const railBase = part(new THREE.BoxGeometry(RAIL_X1 - RAIL_X0, 0.12, 1.15), M.dark);
    railBase.position.set((RAIL_X0 + RAIL_X1) / 2, 0.06, 0);
    root.add(railBase);

    const tickPts = [];
    for (let cm = 8; cm <= 22; cm += 2) {
      const tx = collectorXOf(cm);
      tickPts.push(new THREE.Vector3(tx, 0.13, 0.45), new THREE.Vector3(tx, 0.13, 0.58));
    }
    root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), lineMat));

    /* ---------- Left Rig 1: Syringe Pump & Polymer Syringe ---------- */
    const pumpStand = part(new THREE.BoxGeometry(2.35, 0.20, 1.10), M.dark);
    pumpStand.position.set(-3.35, 1.98, 0);
    root.add(pumpStand);

    [-4.30, -2.40].forEach((px) => {
      const leg = part(new THREE.BoxGeometry(0.14, 1.90, 0.14), M.steel);
      leg.position.set(px, 0.95, -0.44);
      root.add(leg);
    });

    const motorBlock = part(new THREE.BoxGeometry(0.68, 0.72, 0.72), M.steel);
    motorBlock.position.set(-4.15, JET_Y - 0.18, 0);
    root.add(motorBlock);

    [-0.22, 0.22].forEach((rz) => {
      const rod = part(xCyl(0.028, 1.55, 12), M.alloy);
      rod.position.set(-3.12, JET_Y - 0.34, rz);
      root.add(rod);
    });
    const screw = part(xCyl(0.036, 1.55, 14), M.steel);
    screw.position.set(-3.12, JET_Y - 0.16, 0);
    root.add(screw);

    const cradle = part(new THREE.BoxGeometry(0.16, 0.76, 0.62), M.dark);
    cradle.position.set(-2.30, JET_Y - 0.16, 0);
    root.add(cradle);

    const pusherGroup = new THREE.Group();
    const pusherBlock = part(new THREE.BoxGeometry(0.18, 0.78, 0.66), toon('#0f52ba'));
    pusherBlock.position.set(0, JET_Y - 0.16, 0);
    pusherGroup.add(pusherBlock);
    const plungerRod = part(xCyl(0.034, 1.10, 12), M.ceramic);
    plungerRod.position.set(0.55, JET_Y, 0);
    pusherGroup.add(plungerRod);
    const plungerTip = part(xCyl(0.165, 0.10, 20), M.dark);
    plungerTip.position.set(1.08, JET_Y, 0);
    pusherGroup.add(plungerTip);
    root.add(pusherGroup);

    const barrelLen = 1.18;
    const barrelX0 = -2.98;
    const barrelX1 = barrelX0 + barrelLen; // -1.80
    const barrel = part(xCyl(0.19, barrelLen, 24, true), M.glass, { edges: false, outline: false });
    barrel.position.set((barrelX0 + barrelX1) / 2, JET_Y, 0);
    root.add(barrel);
    const barrelGhost = ghost(xCyl(0.195, barrelLen, 24, true));
    barrelGhost.position.set((barrelX0 + barrelX1) / 2, JET_Y, 0);
    root.add(barrelGhost);

    const dopeMat = new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const dopeMesh = new THREE.Mesh(xCyl(0.165, 1.0, 20), dopeMat);
    dopeMesh.position.set(-2.35, JET_Y, 0);
    dopeMesh.renderOrder = 2;
    root.add(dopeMesh);

    const luerHub = part(xCyl(0.085, 0.18, 16), M.steel);
    luerHub.position.set(barrelX1 + 0.09, JET_Y, 0);
    root.add(luerHub);
    const needle = part(xCyl(0.026, NEEDLE_X - (barrelX1 + 0.18), 14), M.steel);
    needle.position.set((barrelX1 + 0.18 + NEEDLE_X) / 2, JET_Y, 0);
    root.add(needle);

    const hvClip = part(new THREE.BoxGeometry(0.14, 0.16, 0.12), toon('#dc2626'));
    hvClip.position.set(NEEDLE_X - 0.28, JET_Y - 0.09, 0);
    root.add(hvClip);

    /* ---------- Left Rig 2: High-Voltage DC Power Supply + Live Screen ---------- */
    const hvBox = part(new THREE.BoxGeometry(1.75, 1.08, 0.96), M.steel);
    hvBox.position.set(-3.35, 0.56, 0.05);
    root.add(hvBox);

    const hvCanvas = document.createElement('canvas');
    hvCanvas.width = 240;
    hvCanvas.height = 120;
    const hvCtx = hvCanvas.getContext('2d');
    const hvTex = new THREE.CanvasTexture(hvCanvas);
    hvTex.colorSpace = THREE.SRGBColorSpace;
    const hvScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(1.42, 0.72),
      new THREE.MeshBasicMaterial({ map: hvTex }),
    );
    hvScreen.position.set(-3.35, 0.62, 0.54);
    root.add(hvScreen);

    let lastHvKey = '';
    function updateHvScreen(kv, uA, dripping, highWarn) {
      const key = `${kv.toFixed(1)}|${uA.toFixed(1)}|${dripping}|${highWarn}`;
      if (key === lastHvKey) return;
      lastHvKey = key;
      hvCtx.fillStyle = '#0f172a';
      hvCtx.fillRect(0, 0, 240, 120);
      hvCtx.strokeStyle = '#334155';
      hvCtx.lineWidth = 3;
      hvCtx.strokeRect(2, 2, 236, 116);
      hvCtx.fillStyle = '#94a3b8';
      hvCtx.font = 'bold 14px sans-serif';
      hvCtx.textAlign = 'left';
      hvCtx.fillText('HV DC SUPPLY', 14, 24);
      hvCtx.fillStyle = dripping ? '#fbbf24' : highWarn ? '#f87171' : '#34d399';
      hvCtx.textAlign = 'right';
      hvCtx.fillText(dripping ? 'LOW V' : highWarn ? 'HIGH E' : 'ACTIVE', 226, 24);

      hvCtx.fillStyle = dripping ? '#fbbf24' : '#38bdf8';
      hvCtx.font = 'bold 34px ui-monospace, Menlo, monospace';
      hvCtx.textAlign = 'left';
      hvCtx.fillText(`${kv.toFixed(1)} kV`, 14, 72);

      hvCtx.fillStyle = '#cbd5e1';
      hvCtx.font = 'bold 16px ui-monospace, Menlo, monospace';
      hvCtx.fillText(`I = ${uA.toFixed(1)} uA`, 14, 102);
      hvTex.needsUpdate = true;
    }

    const hvCableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.48, 0.85, 0.20),
      new THREE.Vector3(-1.95, 1.10, 0.22),
      new THREE.Vector3(-1.58, 1.80, 0.14),
      new THREE.Vector3(NEEDLE_X - 0.28, JET_Y - 0.14, 0.02),
    ]);
    root.add(part(new THREE.TubeGeometry(hvCableCurve, 32, 0.032, 10), toon('#dc2626'), { outline: false }));

    const gndLineGeom = new THREE.BufferGeometry();
    const gndLineMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
    const gndWire = new THREE.Line(gndLineGeom, gndLineMat);
    root.add(gndWire);

    /* ---------- Center: Taylor Cone, Dripping Droplet, Whipping Helix & E-Field ---------- */
    const coneMat = toon('#0d9488');
    const taylorCone = part(new THREE.ConeGeometry(0.065, 0.24, 18).rotateZ(-Math.PI / 2), coneMat, { outline: false });
    taylorCone.position.set(NEEDLE_X + 0.11, JET_Y, 0);
    flowGroup.add(taylorCone);

    const dripDrops = [0, 1, 2].map(() => {
      const d = part(new THREE.SphereGeometry(0.072, 14, 12), toon('#0d9488'), { outline: false });
      d.visible = false;
      flowGroup.add(d);
      return d;
    });

    const WHIP_PTS = 110;
    const whipPos = new Float32Array(WHIP_PTS * 3);
    const whipGeom = new THREE.BufferGeometry();
    whipGeom.setAttribute('position', new THREE.BufferAttribute(whipPos, 3));
    const whipMat = new THREE.LineBasicMaterial({ color: 0x0f52ba, transparent: true, opacity: 0.92 });
    const whipLine = new THREE.Line(whipGeom, whipMat);
    flowGroup.add(whipLine);

    const whipPos2 = new Float32Array(WHIP_PTS * 3);
    const whipGeom2 = new THREE.BufferGeometry();
    whipGeom2.setAttribute('position', new THREE.BufferAttribute(whipPos2, 3));
    const whipMat2 = new THREE.LineBasicMaterial({ color: 0xd97706, transparent: true, opacity: 0.55 });
    const whipLine2 = new THREE.Line(whipGeom2, whipMat2);
    flowGroup.add(whipLine2);

    const beads = Array.from({ length: 8 }, () => {
      const b = part(new THREE.SphereGeometry(0.055, 10, 8), toon('#dc2626'), { outline: false });
      b.visible = false;
      flowGroup.add(b);
      return b;
    });

    const evapDots = Array.from({ length: 24 }, (_, idx) => {
      const m = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 });
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), m);
      evapGroup.add(dot);
      return { mesh: dot, mat: m, seed: (idx * 0.173) % 1, side: idx % 2 === 0 ? 1 : -1 };
    });

    const FIELD_LINES = 5;
    const FIELD_SEGS = 28;
    const fieldLines = Array.from({ length: FIELD_LINES }, (_, idx) => {
      const arr = new Float32Array(FIELD_SEGS * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const ln = new THREE.Line(g, ghostLine);
      fieldGroup.add(ln);
      const frac = (idx / (FIELD_LINES - 1)) * 2 - 1;
      return { line: ln, arr, frac };
    });

    /* ---------- Right Rig: Sliding Carriage with Switchable Drum & Flat Plate ---------- */
    const collectorCarriage = new THREE.Group();
    root.add(collectorCarriage);

    const sliderBlock = part(new THREE.BoxGeometry(0.95, 0.16, 1.24), M.steel);
    sliderBlock.position.set(0, 0.18, 0);
    collectorCarriage.add(sliderBlock);

    // Mode A: Rotating Drum Collector
    const drumGroup = new THREE.Group();
    collectorCarriage.add(drumGroup);

    [-0.92, 0.92].forEach((sz) => {
      const pillar = part(new THREE.BoxGeometry(0.18, JET_Y - 0.12, 0.14), M.steel);
      pillar.position.set(0, 0.24 + (JET_Y - 0.12) / 2, sz);
      drumGroup.add(pillar);
    });
    const drumMotor = part(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 18).rotateX(Math.PI / 2), M.dark);
    drumMotor.position.set(0, JET_Y, -1.16);
    drumGroup.add(drumMotor);

    const drumRotor = new THREE.Group();
    drumRotor.position.set(0, JET_Y, 0);
    drumGroup.add(drumRotor);

    const DRUM_R = 0.72;
    const DRUM_LEN = 1.62;
    const drumCore = part(new THREE.CylinderGeometry(DRUM_R, DRUM_R, DRUM_LEN, 32).rotateX(Math.PI / 2), M.alloy);
    drumRotor.add(drumCore);

    const stripeMat = new THREE.MeshBasicMaterial({ color: 0x0f52ba });
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(DRUM_R * 1.6, 0.06, 0.02), stripeMat);
    stripe.position.set(0, 0, DRUM_LEN / 2 + 0.015);
    drumRotor.add(stripe);

    const drumMatSleeveMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.72,
    });
    const drumMatSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(DRUM_R + 0.025, DRUM_R + 0.025, DRUM_LEN * 0.76, 32, 1, true).rotateX(Math.PI / 2),
      drumMatSleeveMat,
    );
    drumRotor.add(drumMatSleeve);

    const drumFiberLines = [];
    for (let k = 0; k < 10; k++) {
      const zOff = -0.52 + (1.04 * k) / 9;
      const pts = [];
      for (let a = 0; a <= 36; a++) {
        const ang = (a / 36) * Math.PI * 2;
        const wob = Math.sin(ang * 3 + k) * 0.06;
        pts.push(new THREE.Vector3(Math.cos(ang) * (DRUM_R + 0.032), Math.sin(ang) * (DRUM_R + 0.032), zOff + wob));
      }
      const fl = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.55 }));
      drumRotor.add(fl);
      drumFiberLines.push(fl);
    }

    // Mode B: Static Flat Plate Collector
    const plateGroup = new THREE.Group();
    collectorCarriage.add(plateGroup);

    const platePost = part(new THREE.BoxGeometry(0.18, JET_Y - 0.90, 0.42), M.steel);
    platePost.position.set(0.16, 0.24 + (JET_Y - 0.90) / 2, 0);
    plateGroup.add(platePost);

    const plateBody = part(new THREE.BoxGeometry(0.14, 2.05, 1.80), M.alloy);
    plateBody.position.set(0.0, JET_Y, 0);
    plateGroup.add(plateBody);

    const plateMatDiscMat = new THREE.MeshBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.80,
      side: THREE.DoubleSide,
    });
    const plateMatDisc = new THREE.Mesh(new THREE.CircleGeometry(0.68, 32).rotateY(-Math.PI / 2), plateMatDiscMat);
    plateMatDisc.position.set(-0.082, JET_Y, 0);
    plateGroup.add(plateMatDisc);

    const webPts = [];
    for (let k = 0; k < 22; k++) {
      const a1 = (k * 1.618 * Math.PI) % (Math.PI * 2);
      const a2 = a1 + 1.8 + (k % 3) * 0.5;
      const r1 = 0.25 + (k % 5) * 0.095;
      const r2 = 0.25 + ((k + 2) % 5) * 0.095;
      webPts.push(
        new THREE.Vector3(-0.088, JET_Y + Math.cos(a1) * r1, Math.sin(a1) * r1),
        new THREE.Vector3(-0.088, JET_Y + Math.cos(a2) * r2, Math.sin(a2) * r2),
      );
    }
    const plateFiberWeb = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(webPts),
      new THREE.LineBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.55 }),
    );
    plateGroup.add(plateFiberWeb);

    /* ---------- Tracked Polymer Parcel ---------- */
    const parcelMat = toon(C.cone);
    const parcel = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 12), parcelMat);
    const parcelRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        Array.from({ length: 18 }, (_, k) => {
          const a = (k / 18) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0);
        }),
      ),
      lineMat,
    );
    parcel.add(parcelRing);
    parcel.renderOrder = 6;
    flowGroup.add(parcel);

    const ancWhip = new THREE.Vector3(0.4, JET_Y + 0.35, 0.30);
    const ancEvap = new THREE.Vector3(0.8, JET_Y - 0.65, 0.25);
    const ancMat = new THREE.Vector3(2.2, JET_Y, 0.40);
    const ancColl = new THREE.Vector3(2.8, JET_Y + 0.85, 0.20);

    let lastTheta = state.theta;
    let drumAngle = 0;

    function pose(theta, dt, s) {
      const dTheta = theta - lastTheta;
      lastTheta = theta;
      const step = Math.abs(dTheta) < 180 ? dTheta : 0;

      const kv = appliedKv(s);
      const met = calcEspinMetrics(kv, s);
      const b = boundsOf(s);
      const phi = s.phi[0];
      const isDrum = met.collector === 'drum';

      const collX = collectorXOf(met.dist);
      collectorCarriage.position.x = collX;
      drumGroup.visible = isDrum;
      plateGroup.visible = !isDrum;

      const collFaceX = isDrum ? (collX - DRUM_R - 0.03) : (collX - 0.09);
      const gapLen = Math.max(0.9, collFaceX - NEEDLE_X);

      gndLineGeom.setFromPoints([
        new THREE.Vector3(-2.48, 0.32, 0.22),
        new THREE.Vector3(-1.90, 0.06, 0.42),
        new THREE.Vector3(collX - 0.35, 0.06, 0.48),
        new THREE.Vector3(collX, 0.18, 0.45),
      ]);

      if (step > 0) {
        const fillRate = 0.0014 * met.flow;
        state.mech.syringeFill -= (step / 360) * fillRate;
        if (state.mech.syringeFill < 0.22) state.mech.syringeFill = 0.88;
        if (!met.dripping) {
          state.mech.matThickness = Math.min(180, (state.mech.matThickness ?? 18) + (step / 360) * (1.2 * met.flow));
        }
      }
      const fill = clamp01(state.mech.syringeFill ?? 0.85);
      const dopeLen = Math.max(0.18, fill * (barrelLen - 0.12));
      dopeMesh.scale.set(dopeLen, 1, 1);
      dopeMesh.position.x = barrelX1 - dopeLen / 2 - 0.04;
      pusherGroup.position.x = barrelX1 - dopeLen - 1.14;

      if (isDrum && dt > 0 && s.playing) {
        const omega = (met.rpm / 60) * 0.45 / Math.max(1, s.slow * 0.5);
        drumAngle += dt * omega;
      }
      drumRotor.rotation.z = -drumAngle;

      const matOp = 0.28 + 0.62 * clamp01((state.mech.matThickness ?? 18) / 120);
      drumMatSleeveMat.opacity = matOp;
      plateMatDiscMat.opacity = matOp;
      const alignScale = isDrum ? (1 - 0.72 * clamp01(met.rpm / 2000)) : 1;
      drumFiberLines.forEach((fl) => { fl.scale.z = 0.35 + 0.65 * alignScale; });

      updateHvScreen(met.kv, met.currentUa, met.dripping, met.statusCls === 'hot' && !met.dripping);

      const coneStretch = met.dripping ? 0.55 : (0.85 + 0.45 * clamp01(met.eField / 2.0));
      taylorCone.scale.set(coneStretch, met.dripping ? 1.25 : 0.85, met.dripping ? 1.25 : 0.85);
      taylorCone.position.x = NEEDLE_X + 0.10 * coneStretch;

      const spinPhase = theta * 0.085;
      const straightFrac = 0.26;
      const maxAmp = (isDrum ? 0.52 : 0.60) * (0.65 + 0.35 * clamp01(met.eField / 1.8));
      const turns = 4.2 + 1.8 * clamp01(met.eField / 2.0);

      if (met.dripping) {
        whipLine.visible = false;
        whipLine2.visible = false;
        beads.forEach((b) => { b.visible = false; });
        dripDrops.forEach((d, idx) => {
          d.visible = true;
          const cyc = mod(theta * 0.008 + idx / 3, 1);
          d.position.set(NEEDLE_X + 0.14 + 0.12 * cyc, JET_Y - cyc * cyc * (JET_Y - 0.14), 0);
        });
      } else {
        dripDrops.forEach((d) => { d.visible = false; });
        whipLine.visible = true;
        whipLine2.visible = true;
        whipMat.color.setHex(met.statusCls === 'hot' ? 0xdc2626 : 0x0f52ba);
        whipMat2.opacity = met.status === 'Multi-jet branching' ? 0.88 : 0.42;

        for (let k = 0; k < WHIP_PTS; k++) {
          const u = k / (WHIP_PTS - 1);
          const x = NEEDLE_X + 0.14 + u * (gapLen - 0.14);
          let y = JET_Y;
          let z = 0;
          let y2 = JET_Y;
          let z2 = 0;
          if (u > straightFrac) {
            const tw = (u - straightFrac) / (1 - straightFrac);
            const env = maxAmp * Math.pow(tw, 1.25);
            const ang = tw * turns * Math.PI * 2 - spinPhase;
            y = JET_Y + Math.cos(ang) * env;
            z = Math.sin(ang) * env;
            const env2 = env * (met.status === 'Multi-jet branching' ? 1.18 : 0.72);
            const ang2 = tw * (turns * 0.85) * Math.PI * 2 - spinPhase * 1.15 + Math.PI;
            y2 = JET_Y + Math.cos(ang2) * env2;
            z2 = Math.sin(ang2) * env2;
          }
          whipPos[k * 3] = x;
          whipPos[k * 3 + 1] = y;
          whipPos[k * 3 + 2] = z;
          whipPos2[k * 3] = x;
          whipPos2[k * 3 + 1] = y2;
          whipPos2[k * 3 + 2] = z2;
        }
        whipGeom.attributes.position.needsUpdate = true;
        whipGeom2.attributes.position.needsUpdate = true;

        const showBeads = met.conc < 12.0;
        beads.forEach((b, idx) => {
          b.visible = showBeads;
          if (showBeads) {
            const pIdx = Math.min(WHIP_PTS - 1, Math.floor((0.28 + (idx / beads.length) * 0.68) * (WHIP_PTS - 1)));
            b.position.set(whipPos[pIdx * 3], whipPos[pIdx * 3 + 1], whipPos[pIdx * 3 + 2]);
          }
        });
      }

      evapDots.forEach((ed) => {
        if (met.dripping) {
          ed.mesh.visible = false;
          return;
        }
        ed.mesh.visible = true;
        const cyc = mod(theta * 0.0055 + ed.seed, 1);
        const u = 0.28 + 0.62 * ed.seed;
        const x = NEEDLE_X + 0.14 + u * (gapLen - 0.14);
        const yOff = ed.side * (0.20 + cyc * 0.78);
        ed.mesh.position.set(x + cyc * 0.18, JET_Y + yOff, Math.sin(ed.seed * 19 + cyc * 4) * 0.45);
        ed.mat.opacity = (1 - cyc) * (0.28 + 0.35 * clamp01(met.dist / 20));
      });

      fieldLines.forEach((fl) => {
        for (let k = 0; k < FIELD_SEGS; k++) {
          const u = k / (FIELD_SEGS - 1);
          const x = NEEDLE_X + u * gapLen;
          const bulge = Math.sin(u * Math.PI) * 0.35 * fl.frac + u * 0.65 * fl.frac;
          fl.arr[k * 3] = x;
          fl.arr[k * 3 + 1] = JET_Y + bulge;
          fl.arr[k * 3 + 2] = -0.32;
        }
        fl.line.geometry.attributes.position.needsUpdate = true;
        fl.line.computeLineDistances();
      });

      ancWhip.set(NEEDLE_X + gapLen * 0.56, JET_Y + maxAmp * 0.75, 0.25);
      ancEvap.set(NEEDLE_X + gapLen * 0.62, JET_Y - 0.72, 0.20);
      ancMat.set(collFaceX, JET_Y - 0.10, isDrum ? 0.42 : 0.45);
      ancColl.set(collX, JET_Y + (isDrum ? DRUM_R + 0.08 : 0.96), 0.15);

      if (met.dripping) {
        const k = clamp01(phi / 360);
        parcel.position.set(NEEDLE_X + 0.14, JET_Y - k * k * (JET_Y - 0.18), 0.10);
        parcelMat.color.copy(C_CONE);
      } else if (phi < b[1]) {
        const k = clamp01(phi / Math.max(1, b[1]));
        parcel.position.set(NEEDLE_X - 0.25 + 0.45 * k, JET_Y, 0.10);
        parcelMat.color.copy(C_CONE);
      } else if (phi < b[2]) {
        const k = clamp01((phi - b[1]) / Math.max(1, b[2] - b[1]));
        const u = k * straightFrac;
        parcel.position.set(NEEDLE_X + 0.14 + u * (gapLen - 0.14), JET_Y, 0.10);
        parcelMat.color.copy(C_JET);
      } else if (phi < b[3]) {
        const k = clamp01((phi - b[2]) / Math.max(1, b[3] - b[2]));
        const pIdx = Math.min(WHIP_PTS - 1, Math.floor((straightFrac + k * (1 - straightFrac)) * (WHIP_PTS - 1)));
        parcel.position.set(whipPos[pIdx * 3], whipPos[pIdx * 3 + 1], whipPos[pIdx * 3 + 2]);
        parcelMat.color.copy(C_WHIP);
      } else {
        const k = clamp01((phi - b[3]) / Math.max(1, 360 - b[3]));
        if (isDrum) {
          const ang = Math.PI - k * Math.PI * 1.2;
          parcel.position.set(collX + Math.cos(ang) * (DRUM_R + 0.05), JET_Y + Math.sin(ang) * (DRUM_R + 0.05), 0.20 * Math.sin(k * 6));
        } else {
          parcel.position.set(collFaceX - 0.02, JET_Y + 0.35 * Math.cos(k * Math.PI * 2), 0.35 * Math.sin(k * Math.PI * 2));
        }
        parcelMat.color.copy(C_MAT);
      }
    }

    return {
      root,
      pose,
      setLayer(key, on) {
        if (key === 'field') fieldGroup.visible = on;
        if (key === 'evap') evapGroup.visible = on;
        if (key === 'flow') flowGroup.visible = on;
      },
      callouts: [
        { n: 1, name: 'Syringe pump', at: (v) => v.set(-4.15, JET_Y - 0.18, 0.38) },
        { n: 2, name: 'Polymer syringe', at: (v) => v.set(-2.38, JET_Y, 0.24) },
        { n: 3, name: 'HV DC supply', at: (v) => v.set(-3.35, 0.65, 0.56) },
        { n: 4, name: 'Spinneret needle', at: (v) => v.set(NEEDLE_X - 0.24, JET_Y + 0.04, 0.12) },
        { n: 5, name: 'Taylor cone', at: (v) => v.set(NEEDLE_X + 0.14, JET_Y, 0.12) },
        { n: 6, name: 'Whipping jet', at: (v) => v.copy(ancWhip) },
        { n: 7, name: 'Solvent evaporation', at: (v) => v.copy(ancEvap) },
        { n: 8, name: 'Distance rail', at: (v) => v.set(2.55, 0.12, 0.56) },
        { n: 9, name: 'Nanofiber mat', at: (v) => v.copy(ancMat) },
        { n: 10, name: 'Grounded collector', at: (v) => v.copy(ancColl) },
      ],
      readouts: [
        {
          label: 'Voltage / E-Field',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            return `${m.kv.toFixed(1)} kV · ${m.eField.toFixed(2)} kV/cm`;
          },
        },
        {
          label: 'Polymer / Flow',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            return `${m.conc.toFixed(1)} wt% · ${m.flow.toFixed(1)} mL/h`;
          },
        },
        {
          label: 'Collector / Dist.',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            const cTxt = m.collector === 'drum' ? `Drum ${Math.round(m.rpm)} RPM` : 'Flat plate';
            return `${cTxt} · ${Math.round(m.dist)} cm`;
          },
        },
        {
          label: 'Fiber / Alignment',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            if (m.dripping) return { text: 'No jet (dripping)', cls: 'hot' };
            return { text: `${Math.round(m.diamNm)} nm · ${m.alignPct}% aligned`, cls: 'on' };
          },
        },
        {
          label: 'Est. Pore / WCA',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            if (m.dripping) return 'N/A';
            return `${m.poreUm.toFixed(2)} µm · ${Math.round(m.wcaDeg)}° · ${Math.round(s.mech.matThickness ?? 18)} µm mat`;
          },
        },
        {
          label: 'Morphology status',
          value: ({ s }) => {
            const m = calcEspinMetrics(appliedKv(s), s);
            return { text: m.status, cls: m.statusCls };
          },
        },
      ],
    };
  },
};
