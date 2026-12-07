/* =========================================================================
   Shared 3D Lab Benchtop Peripherals for WGMD & Photothermal MD:
   1. buildPermeateDaq: Balance + distillate beaker + TDS probe + DAQ monitor
   2. buildReservoirTank: Glass feed/coolant tank + internal coil + temp controller
   3. buildFlowMeter: Vertical inline glass rotameter + animated float bob
   ========================================================================= */
import { clamp01 } from './kit.js';

export function buildPermeateDaq(kit, opts) {
  const { THREE, part, ghost, lineMat, inkRing, M } = kit;
  const {
    flaskX,
    flaskR = 0.38,
    flaskH = 1.18,
    monX,
    collectMax = 100,
    liquidColor = 0x0f52ba,
  } = opts;

  const group = new THREE.Group();
  const balW = 1.08;
  const balH = 0.20;
  const balD = 0.92;
  const panH = 0.045;
  const flaskY0 = balH + panH;

  /* ---------- 1. Electronic Weighing Platform ---------- */
  const balBody = part(new THREE.BoxGeometry(balW, balH, balD), M.steel);
  balBody.position.set(flaskX, balH / 2, 0.06);
  group.add(balBody);

  const balPan = part(new THREE.BoxGeometry(balW * 0.84, panH, balD * 0.84), M.alloy);
  balPan.position.set(flaskX, balH + panH / 2, 0.06);
  group.add(balPan);

  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 160;
  lcdCanvas.height = 48;
  const lcdCtx = lcdCanvas.getContext('2d');
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const lcdMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.11),
    new THREE.MeshBasicMaterial({ map: lcdTex }),
  );
  lcdMesh.position.set(flaskX - 0.08, balH / 2, balD / 2 + 0.064);
  group.add(lcdMesh);

  [0.28, 0.39].forEach((dx, idx) => {
    const btn = new THREE.Mesh(
      new THREE.CircleGeometry(0.026, 12),
      new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x0d9488 : 0x0f52ba }),
    );
    btn.position.set(flaskX + dx, balH / 2, balD / 2 + 0.064);
    group.add(btn);
  });

  /* ---------- 2. Graduated Distillate Beaker ---------- */
  const flaskZ = 0.06;
  const flaskGlass = part(
    new THREE.CylinderGeometry(flaskR, flaskR, flaskH, 36, 1, true),
    M.glass,
    { edges: false, outline: false },
  );
  flaskGlass.position.set(flaskX, flaskY0 + flaskH / 2, flaskZ);
  group.add(flaskGlass);

  const flaskGhost = ghost(new THREE.CylinderGeometry(flaskR + 0.005, flaskR + 0.005, flaskH, 36, 1, true));
  flaskGhost.position.copy(flaskGlass.position);
  group.add(flaskGhost);

  [flaskY0, flaskY0 + flaskH].forEach((y) => {
    const r = inkRing(flaskR + 0.006, y, lineMat, 44);
    r.position.set(flaskX, 0, flaskZ);
    group.add(r);
  });

  const gradPts = [];
  for (let m = 1; m <= 6; m++) {
    const gy = flaskY0 + (m / 7) * (flaskH - 0.12);
    const halfSpan = m % 2 === 0 ? 0.095 : 0.055;
    gradPts.push(
      new THREE.Vector3(flaskX - halfSpan, gy, flaskZ + flaskR + 0.01),
      new THREE.Vector3(flaskX + halfSpan, gy, flaskZ + flaskR + 0.01),
    );
  }
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gradPts), lineMat));

  const distillateMat = new THREE.MeshBasicMaterial({
    color: liquidColor,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const distillateCol = new THREE.Mesh(
    new THREE.CylinderGeometry(flaskR - 0.02, flaskR - 0.02, 1, 32).translate(0, 0.5, 0),
    distillateMat,
  );
  distillateCol.position.set(flaskX, flaskY0 + 0.01, flaskZ);
  distillateCol.renderOrder = 3;
  group.add(distillateCol);

  const meniscusRing = inkRing(flaskR - 0.02, 0, lineMat, 36);
  meniscusRing.position.set(flaskX, 0, flaskZ);
  group.add(meniscusRing);

  /* ---------- 3. Submerged TDS / Conductivity Probe ---------- */
  const probeX = flaskX + 0.19;
  const probeZ = flaskZ + 0.08;
  const probeTopY = flaskY0 + flaskH + 0.24;
  const tipCenterY = flaskY0 + 0.19;

  const probeBody = part(new THREE.CylinderGeometry(0.032, 0.032, probeTopY - (flaskY0 + 0.28), 14), M.rubber);
  probeBody.position.set(probeX, (probeTopY + flaskY0 + 0.28) / 2, probeZ);
  group.add(probeBody);

  const probeTip = part(new THREE.CylinderGeometry(0.030, 0.026, 0.18, 14), M.steel);
  probeTip.position.set(probeX, tipCenterY, probeZ);
  group.add(probeTip);

  const clampW = (flaskX + flaskR + 0.02) - (probeX - 0.02);
  const rimClip = part(new THREE.BoxGeometry(clampW, 0.05, 0.08), M.steel);
  rimClip.position.set((flaskX + flaskR + 0.02 + probeX - 0.02) / 2, flaskY0 + flaskH + 0.01, probeZ);
  group.add(rimClip);

  /* ---------- 4. Computer Monitoring Display ---------- */
  const monRoot = new THREE.Group();
  monRoot.position.set(monX, 0, 0.22);
  monRoot.rotation.y = -0.12;
  group.add(monRoot);

  const monBase = part(new THREE.BoxGeometry(0.70, 0.07, 0.46), M.dark);
  monBase.position.set(0, 0.035, 0);
  monRoot.add(monBase);

  const monNeck = part(new THREE.BoxGeometry(0.13, 0.36, 0.11), M.steel);
  monNeck.position.set(0, 0.25, -0.05);
  monRoot.add(monNeck);

  const monBezel = part(new THREE.BoxGeometry(1.38, 0.92, 0.09), M.dark);
  monBezel.position.set(0, 0.88, 0);
  monRoot.add(monBezel);

  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 360;
  scrCanvas.height = 240;
  const scrCtx = scrCanvas.getContext('2d');
  const scrTex = new THREE.CanvasTexture(scrCanvas);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  const scrMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.28, 0.84),
    new THREE.MeshBasicMaterial({ map: scrTex }),
  );
  scrMesh.position.set(0, 0.88, 0.052);
  monRoot.add(scrMesh);

  /* ---------- 5. Signal Cables ---------- */
  const monBackLeft = new THREE.Vector3(-0.56, 0.80, -0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.12).add(monRoot.position);
  const monStandBack = new THREE.Vector3(-0.08, 0.14, -0.14).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.12).add(monRoot.position);

  const probeCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(probeX, probeTopY, probeZ),
    new THREE.Vector3(flaskX + 0.45, probeTopY + 0.06, 0.04),
    new THREE.Vector3((flaskX + monX) / 2, probeTopY - 0.35, -0.04),
    monBackLeft,
  ]);
  group.add(part(new THREE.TubeGeometry(probeCableCurve, 26, 0.016, 10), M.rubber, { edges: false, outline: false }));

  const balCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(flaskX + balW / 2, 0.08, -0.02),
    new THREE.Vector3((flaskX + monX) / 2, 0.04, -0.10),
    monStandBack,
  ]);
  group.add(part(new THREE.TubeGeometry(balCableCurve, 18, 0.016, 10), M.rubber, { edges: false, outline: false }));

  /* ---------- 6. Throttled Live Screen Updates ---------- */
  const histWeight = [];
  const histTds = [];
  let lastKey = '';

  function resetHistory() {
    histWeight.length = 0;
    histTds.length = 0;
    lastKey = '';
  }

  function drawSpark(ctx, arr, x0, y0, w, h, yMax, strokeCol) {
    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, w, h);
    if (arr.length < 2) return;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    arr.forEach((v, idx) => {
      const px = x0 + 4 + (idx / Math.max(1, arr.length - 1)) * (w - 8);
      const py = y0 + h - 4 - clamp01(v / yMax) * (h - 8);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

  function update(weightG, tdsPpm, feedTdsPpm = 35000, extra = {}) {
    const wClamped = Math.max(0, weightG);
    const colFrac = clamp01(wClamped / collectMax);
    const colH = Math.max(0.02, colFrac * (flaskH - 0.14));
    distillateCol.scale.y = colH;
    meniscusRing.position.y = flaskY0 + 0.01 + colH;

    const pBar = extra.pressureBar ?? 0.4;
    const lepBar = extra.lepBar ?? 1.8;
    const flowFeed = extra.flowFeed ?? 0.8;
    const wetting = pBar > lepBar;

    const wKey = wClamped.toFixed(1);
    const tKey = tdsPpm >= 100 ? Math.round(tdsPpm).toString() : tdsPpm.toFixed(1);
    const pKey = pBar.toFixed(2);
    const qKey = flowFeed.toFixed(2);
    const lepKey = lepBar.toFixed(2);
    const curKey = `${wKey}|${tKey}|${pKey}|${qKey}|${lepKey}`;
    if (curKey === lastKey) return;
    lastKey = curKey;

    histWeight.push(wClamped);
    histTds.push(tdsPpm);
    if (histWeight.length > 48) histWeight.shift();
    if (histTds.length > 48) histTds.shift();

    lcdCtx.fillStyle = '#0f172a';
    lcdCtx.fillRect(0, 0, 160, 48);
    lcdCtx.strokeStyle = '#334155';
    lcdCtx.lineWidth = 2;
    lcdCtx.strokeRect(1, 1, 158, 46);
    lcdCtx.fillStyle = '#38bdf8';
    lcdCtx.font = 'bold 24px ui-monospace, Menlo, monospace';
    lcdCtx.textAlign = 'right';
    lcdCtx.textBaseline = 'middle';
    lcdCtx.fillText(`${wKey} g`, 148, 25);
    lcdTex.needsUpdate = true;

    const rej = (100 * (1 - tdsPpm / feedTdsPpm)).toFixed(2);
    scrCtx.fillStyle = '#0f172a';
    scrCtx.fillRect(0, 0, 360, 240);
    scrCtx.fillStyle = wetting ? '#450a0a' : '#1e293b';
    scrCtx.fillRect(0, 0, 360, 34);
    scrCtx.fillStyle = '#e2e8f0';
    scrCtx.font = 'bold 12px ui-monospace, Menlo, monospace';
    scrCtx.textAlign = 'left';
    scrCtx.textBaseline = 'middle';
    scrCtx.fillText('PERMEATE DAQ MONITOR', 12, 17);
    scrCtx.fillStyle = wetting ? '#f87171' : '#2dd4bf';
    scrCtx.textAlign = 'right';
    scrCtx.fillText(wetting ? 'WETTING!' : `P:${pKey}b Q:${qKey}`, 348, 17);

    scrCtx.strokeStyle = '#334155';
    scrCtx.lineWidth = 1.5;
    scrCtx.beginPath();
    scrCtx.moveTo(180, 44);
    scrCtx.lineTo(180, 228);
    scrCtx.stroke();

    scrCtx.textAlign = 'left';
    scrCtx.fillStyle = '#94a3b8';
    scrCtx.font = 'bold 12px sans-serif';
    scrCtx.fillText('WEIGHT (BALANCE)', 16, 56);
    scrCtx.fillStyle = '#38bdf8';
    scrCtx.font = 'bold 30px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`${wKey} g`, 16, 92);
    scrCtx.fillStyle = '#64748b';
    scrCtx.font = '11px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`0 .. ${collectMax} g span`, 16, 118);
    drawSpark(scrCtx, histWeight, 16, 134, 150, 86, collectMax, '#38bdf8');

    const tdsCol = wetting ? '#f87171' : '#2dd4bf';
    const yMaxTds = Math.max(15, ...histTds.map((v) => v * 1.15));
    scrCtx.fillStyle = '#94a3b8';
    scrCtx.font = 'bold 12px sans-serif';
    scrCtx.fillText('TDS (PROBE)', 194, 56);
    scrCtx.fillStyle = tdsCol;
    scrCtx.font = 'bold 26px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`${tKey} ppm`, 194, 92);
    scrCtx.fillStyle = wetting ? '#fca5a5' : '#a7f3d0';
    scrCtx.font = '11px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`Rejection: ${rej}%`, 194, 118);
    drawSpark(scrCtx, histTds, 194, 134, 150, 86, yMaxTds, tdsCol);

    scrTex.needsUpdate = true;
  }

  update(0, 3.8);

  return {
    group,
    update,
    resetHistory,
    anchors: {
      beaker: new THREE.Vector3(flaskX - 0.12, flaskY0 + 0.72, flaskZ + flaskR),
      probe: new THREE.Vector3(probeX, flaskY0 + 1.05, probeZ + 0.04),
      balance: new THREE.Vector3(flaskX, balH / 2, balD / 2 + 0.06),
      monitor: new THREE.Vector3(monX + 0.12, 0.88, 0.28),
      dropTop: new THREE.Vector3(flaskX - 0.10, flaskY0 + flaskH + 0.08, flaskZ),
    },
  };
}

export function buildReservoirTank(kit, opts) {
  const { THREE, part, ghost, toon, M } = kit;
  const {
    x,
    z = 0,
    w = 1.52,
    h = 1.18,
    d = 1.10,
    liquidColor = 0xdc2626,
    coilColor = 0xdc2626,
    showCoil = true,
    label = 'RESERVOIR',
    initTemp = '65 °C',
  } = opts;

  const group = new THREE.Group();
  const baseH = 0.08;

  const basePad = part(new THREE.BoxGeometry(w + 0.10, baseH, d + 0.10), M.dark);
  basePad.position.set(x, baseH / 2, z);
  group.add(basePad);

  const tankGlass = part(new THREE.BoxGeometry(w, h, d), M.glass, { edges: false, outline: false });
  tankGlass.position.set(x, baseH + h / 2, z);
  group.add(tankGlass);

  const tankGhost = ghost(new THREE.BoxGeometry(w, h, d));
  tankGhost.position.copy(tankGlass.position);
  group.add(tankGhost);

  const liqH = h * 0.78;
  const liqMat = new THREE.MeshBasicMaterial({
    color: liquidColor,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const liqMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, liqH, d - 0.06), liqMat);
  liqMesh.position.set(x, baseH + liqH / 2 + 0.02, z);
  liqMesh.renderOrder = 2;
  group.add(liqMesh);

  if (showCoil) {
    const pts = [];
    const turns = 3.2;
    const steps = 44;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const a = t * turns * Math.PI * 2;
      pts.push(new THREE.Vector3(
        x + Math.cos(a) * 0.28,
        baseH + 0.22 + t * (liqH - 0.30),
        z + Math.sin(a) * 0.24,
      ));
    }
    const coilMat = toon(coilColor);
    const coil = part(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.036, 10), coilMat, { outline: false });
    group.add(coil);
  }

  // Top-mounted digital controller box
  const ctrlW = 0.72;
  const ctrlH = 0.30;
  const ctrlD = 0.40;
  const ctrlY = baseH + h + ctrlH / 2;
  const ctrlBox = part(new THREE.BoxGeometry(ctrlW, ctrlH, ctrlD), M.steel);
  ctrlBox.position.set(x, ctrlY, z + 0.14);
  group.add(ctrlBox);

  const ctrlCanvas = document.createElement('canvas');
  ctrlCanvas.width = 180;
  ctrlCanvas.height = 72;
  const ctrlCtx = ctrlCanvas.getContext('2d');
  const ctrlTex = new THREE.CanvasTexture(ctrlCanvas);
  ctrlTex.colorSpace = THREE.SRGBColorSpace;
  const ctrlScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(ctrlW * 0.84, ctrlH * 0.74),
    new THREE.MeshBasicMaterial({ map: ctrlTex }),
  );
  ctrlScreen.position.set(x, ctrlY, z + 0.14 + ctrlD / 2 + 0.006);
  group.add(ctrlScreen);

  let lastTemp = '';
  function setTemp(text, colorHex = '#38bdf8') {
    const key = `${text}|${colorHex}`;
    if (key === lastTemp) return;
    lastTemp = key;
    ctrlCtx.fillStyle = '#0f172a';
    ctrlCtx.fillRect(0, 0, 180, 72);
    ctrlCtx.strokeStyle = '#334155';
    ctrlCtx.lineWidth = 2;
    ctrlCtx.strokeRect(1, 1, 178, 70);
    ctrlCtx.fillStyle = '#94a3b8';
    ctrlCtx.font = 'bold 14px sans-serif';
    ctrlCtx.textAlign = 'center';
    ctrlCtx.textBaseline = 'middle';
    ctrlCtx.fillText(label, 90, 18);
    ctrlCtx.fillStyle = colorHex;
    ctrlCtx.font = 'bold 28px ui-monospace, Menlo, monospace';
    ctrlCtx.fillText(text, 90, 48);
    ctrlTex.needsUpdate = true;
  }

  setTemp(initTemp, showCoil && coilColor === 0xdc2626 ? '#fb923c' : '#38bdf8');

  return { group, setTemp, topY: baseH + h };
}

export function buildFlowMeter(kit, opts) {
  const { THREE, part, ghost, lineMat, inkRing, toon, M } = kit;
  const {
    x,
    y,
    z = 0,
    h = 0.72,
    r = 0.11,
    bobColor = 0x0f52ba,
  } = opts;

  const group = new THREE.Group();

  const tube = part(new THREE.CylinderGeometry(r, r, h, 24, 1, true), M.glass, { edges: false, outline: false });
  tube.position.set(x, y, z);
  group.add(tube);

  const tubeGhost = ghost(new THREE.CylinderGeometry(r + 0.004, r + 0.004, h, 24, 1, true));
  tubeGhost.position.set(x, y, z);
  group.add(tubeGhost);

  [-h / 2, h / 2].forEach((dy) => {
    const cap = part(new THREE.CylinderGeometry(r + 0.025, r + 0.025, 0.08, 20), M.dark);
    cap.position.set(x, y + dy, z);
    group.add(cap);
    const ring = inkRing(r + 0.005, y + dy, lineMat, 28);
    ring.position.set(x, 0, z);
    group.add(ring);
  });

  // Front rotameter ticks
  const tickPts = [];
  for (let k = -2; k <= 2; k++) {
    const ty = y + k * (h * 0.16);
    const span = k === 0 ? 0.075 : 0.05;
    tickPts.push(
      new THREE.Vector3(x - span, ty, z + r + 0.008),
      new THREE.Vector3(x + span, ty, z + r + 0.008),
    );
  }
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tickPts), lineMat));

  // Tapered float bob inside rotameter
  const bob = part(new THREE.SphereGeometry(r * 0.52, 16, 12), toon(bobColor), { outline: false });
  bob.position.set(x, y, z);
  group.add(bob);

  function setFlow(norm01) {
    const k = clamp01(norm01);
    bob.position.y = y - h * 0.30 + k * (h * 0.60);
  }

  return { group, setFlow };
}

export function buildPressureSensor(kit, opts) {
  const { THREE, part, M } = kit;
  const { x, y, z = 0, maxBar = 2.5, mode = 'feed', tag = '' } = opts;
  const isCool = mode === 'coolant';
  const defaultLimit = isCool ? 2.0 : 1.85;
  const initVal = isCool ? 0.35 : 0.40;

  const group = new THREE.Group();

  // Inline tee collar + stainless stem
  const tee = part(new THREE.CylinderGeometry(0.11, 0.11, 0.15, 18).rotateZ(Math.PI / 2), M.dark);
  tee.position.set(x, y, z);
  group.add(tee);

  const stem = part(new THREE.CylinderGeometry(0.032, 0.032, 0.22, 12), M.steel);
  stem.position.set(x, y + 0.15, z + 0.02);
  group.add(stem);

  const dialY = y + 0.36;
  const dialZ = z + 0.04;
  const housing = part(new THREE.CylinderGeometry(0.24, 0.24, 0.10, 28).rotateX(Math.PI / 2), M.steel);
  housing.position.set(x, dialY, dialZ);
  group.add(housing);

  const canvas = document.createElement('canvas');
  canvas.width = 140;
  canvas.height = 140;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.21, 28),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
  face.position.set(x, dialY, dialZ + 0.056);
  group.add(face);

  let lastKey = '';
  function setPressure(pBar, limitBar = defaultLimit) {
    const key = `${pBar.toFixed(2)}|${limitBar.toFixed(2)}`;
    if (key === lastKey) return;
    lastKey = key;

    const alert = pBar > limitBar;
    const warn = pBar >= 0.85 * limitBar;
    const statCol = alert ? (isCool ? '#f97316' : '#f87171') : warn ? '#fbbf24' : '#38bdf8';

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(70, 70, 68, 0, Math.PI * 2);
    ctx.fill();

    // Base arc (0..maxBar) from 135 deg to 405 deg
    const aStart = Math.PI * 0.75;
    const aSpan = Math.PI * 1.50;
    const limitAng = aStart + clamp01(limitBar / maxBar) * aSpan;
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#334155';
    ctx.beginPath();
    ctx.arc(70, 70, 54, aStart, aStart + aSpan);
    ctx.stroke();

    // Limit zone arc (LEP for feed, max line limit for coolant)
    ctx.strokeStyle = isCool ? '#f59e0b' : '#dc2626';
    ctx.beginPath();
    ctx.arc(70, 70, 54, limitAng, aStart + aSpan);
    ctx.stroke();

    if (tag) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, 70, 34);
    }

    // Rotating pointer needle
    const pAng = aStart + clamp01(pBar / maxBar) * aSpan;
    ctx.strokeStyle = statCol;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(70, 70);
    ctx.lineTo(70 + Math.cos(pAng) * 44, 70 + Math.sin(pAng) * 44);
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(70, 70, 6, 0, Math.PI * 2);
    ctx.fill();

    // Readout
    ctx.fillStyle = statCol;
    ctx.font = 'bold 22px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pBar.toFixed(2), 70, 102);
    ctx.fillStyle = alert ? (isCool ? '#fdba74' : '#fca5a5') : '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(alert ? (isCool ? 'HI-P!' : 'WET!') : 'bar', 70, 122);

    tex.needsUpdate = true;
  }

  setPressure(initVal, defaultLimit);

  return {
    group,
    setPressure,
    anchor: new THREE.Vector3(x, dialY, dialZ + 0.08),
  };
}
