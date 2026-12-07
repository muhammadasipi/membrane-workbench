/* =========================================================================
   Shared 3D Permeate Data Acquisition (DAQ) Assembly:
   Electronic weighing platform + graduated distillate beaker + submerged
   TDS/conductivity probe + wired computer monitoring display.
   ========================================================================= */
import { clamp01 } from './kit.js';

export function buildPermeateDaq(kit, opts) {
  const { THREE, part, ghost, lineMat, inkRing, M } = kit;
  const {
    flaskX,
    flaskR = 0.48,
    flaskH = 2.02,
    monX,
    collectMax = 100,
    liquidColor = 0x0f52ba,
  } = opts;

  const group = new THREE.Group();
  const flaskY0 = 0.29; // sits on top of balance pan (0.265 + 0.025)

  /* ---------- 1. Electronic Weighing Platform (Balance) ---------- */
  const balBody = part(new THREE.BoxGeometry(1.36, 0.24, 1.18), M.steel);
  balBody.position.set(flaskX, 0.12, 0);
  group.add(balBody);

  const balPan = part(new THREE.BoxGeometry(1.10, 0.05, 0.98), M.alloy);
  balPan.position.set(flaskX, 0.265, 0);
  group.add(balPan);

  // Small rubber feet under balance
  [[-0.56, -0.46], [0.56, -0.46], [-0.56, 0.46], [0.56, 0.46]].forEach(([dx, dz]) => {
    const pad = part(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), M.rubber, { outline: false });
    pad.position.set(flaskX + dx, 0.01, dz);
    group.add(pad);
  });

  // Front LCD readout canvas on balance housing
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 160;
  lcdCanvas.height = 48;
  const lcdCtx = lcdCanvas.getContext('2d');
  const lcdTex = new THREE.CanvasTexture(lcdCanvas);
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const lcdMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.60, 0.12),
    new THREE.MeshBasicMaterial({ map: lcdTex }),
  );
  lcdMesh.position.set(flaskX - 0.10, 0.12, 0.594);
  group.add(lcdMesh);

  // Tare / power micro buttons next to balance LCD
  [0.34, 0.47].forEach((dx, idx) => {
    const btn = new THREE.Mesh(
      new THREE.CircleGeometry(0.032, 12),
      new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x0d9488 : 0x0f52ba }),
    );
    btn.position.set(flaskX + dx, 0.12, 0.594);
    group.add(btn);
  });

  /* ---------- 2. Graduated Distillate Beaker ---------- */
  const flaskGlass = part(
    new THREE.CylinderGeometry(flaskR, flaskR, flaskH, 40, 1, true),
    M.glass,
    { edges: false, outline: false },
  );
  flaskGlass.position.set(flaskX, flaskY0 + flaskH / 2, 0);
  group.add(flaskGlass);

  const flaskGhost = ghost(new THREE.CylinderGeometry(flaskR + 0.005, flaskR + 0.005, flaskH, 40, 1, true));
  flaskGhost.position.copy(flaskGlass.position);
  group.add(flaskGhost);

  [flaskY0, flaskY0 + flaskH].forEach((y) => {
    const r = inkRing(flaskR + 0.006, y, lineMat, 48);
    r.position.x = flaskX;
    group.add(r);
  });

  // Graduation ticks along front glass wall
  const gradPts = [];
  for (let m = 1; m <= 8; m++) {
    const gy = flaskY0 + (m / 9) * (flaskH - 0.14);
    const halfSpan = m % 2 === 0 ? 0.11 : 0.065;
    gradPts.push(
      new THREE.Vector3(flaskX - halfSpan, gy, flaskR + 0.01),
      new THREE.Vector3(flaskX + halfSpan, gy, flaskR + 0.01),
    );
  }
  group.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(gradPts), lineMat));

  const distillateMat = new THREE.MeshBasicMaterial({
    color: liquidColor,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const distillateCol = new THREE.Mesh(
    new THREE.CylinderGeometry(flaskR - 0.02, flaskR - 0.02, 1, 36).translate(0, 0.5, 0),
    distillateMat,
  );
  distillateCol.position.set(flaskX, flaskY0 + 0.01, 0);
  distillateCol.renderOrder = 3;
  group.add(distillateCol);

  const meniscusRing = inkRing(flaskR - 0.02, 0, lineMat, 40);
  meniscusRing.position.x = flaskX;
  group.add(meniscusRing);

  /* ---------- 3. Submerged TDS / Conductivity Probe ---------- */
  const probeX = flaskX + 0.23;
  const probeZ = 0.12;
  const probeTopY = flaskY0 + flaskH + 0.34;
  const tipCenterY = flaskY0 + 0.24;

  // Polymer upper body & cap
  const probeBody = part(new THREE.CylinderGeometry(0.036, 0.036, probeTopY - (flaskY0 + 0.36), 16), M.rubber);
  probeBody.position.set(probeX, (probeTopY + flaskY0 + 0.36) / 2, probeZ);
  group.add(probeBody);

  // Stainless steel electrode tip submerged in permeate
  const probeTip = part(new THREE.CylinderGeometry(0.034, 0.030, 0.24, 16), M.steel);
  probeTip.position.set(probeX, tipCenterY, probeZ);
  group.add(probeTip);

  // Rim clamp bracket holding probe to right lip of beaker
  const clampW = (flaskX + flaskR + 0.03) - (probeX - 0.02);
  const rimClip = part(new THREE.BoxGeometry(clampW, 0.06, 0.10), M.steel);
  rimClip.position.set((flaskX + flaskR + 0.03 + probeX - 0.02) / 2, flaskY0 + flaskH + 0.01, probeZ);
  group.add(rimClip);

  /* ---------- 4. Computer Monitoring Display ---------- */
  const monRoot = new THREE.Group();
  monRoot.position.set(monX, 0, 0.08);
  monRoot.rotation.y = -0.22;
  group.add(monRoot);

  const monBase = part(new THREE.BoxGeometry(0.76, 0.08, 0.52), M.dark);
  monBase.position.set(0, 0.04, 0);
  monRoot.add(monBase);

  const monNeck = part(new THREE.BoxGeometry(0.14, 0.46, 0.12), M.steel);
  monNeck.position.set(0, 0.31, -0.06);
  monRoot.add(monNeck);

  const monBezel = part(new THREE.BoxGeometry(1.42, 0.96, 0.10), M.dark);
  monBezel.position.set(0, 1.00, 0);
  monRoot.add(monBezel);

  // Live 2D Canvas screen mounted cleanly on front bezel
  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 360;
  scrCanvas.height = 240;
  const scrCtx = scrCanvas.getContext('2d');
  const scrTex = new THREE.CanvasTexture(scrCanvas);
  scrTex.colorSpace = THREE.SRGBColorSpace;
  const scrMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.30, 0.84),
    new THREE.MeshBasicMaterial({ map: scrTex }),
  );
  scrMesh.position.set(0, 1.00, 0.056);
  monRoot.add(scrMesh);

  /* ---------- 5. Signal Cables (Probe -> Monitor, Balance -> Monitor) ---------- */
  const monBackLeft = new THREE.Vector3(-0.56, 0.92, -0.06).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.22).add(monRoot.position);
  const monStandBack = new THREE.Vector3(-0.10, 0.16, -0.18).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.22).add(monRoot.position);

  const probeCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(probeX, probeTopY, probeZ),
    new THREE.Vector3(flaskX + 0.62, probeTopY + 0.10, 0.02),
    new THREE.Vector3((flaskX + monX) / 2, probeTopY - 0.55, -0.14),
    new THREE.Vector3(monBackLeft.x - 0.12, monBackLeft.y - 0.04, -0.12),
    monBackLeft,
  ]);
  group.add(part(new THREE.TubeGeometry(probeCableCurve, 28, 0.018, 10), M.rubber, { edges: false, outline: false }));

  const balCableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(flaskX + 0.68, 0.08, -0.10),
    new THREE.Vector3((flaskX + monX) / 2, 0.04, -0.24),
    monStandBack,
  ]);
  group.add(part(new THREE.TubeGeometry(balCableCurve, 20, 0.018, 10), M.rubber, { edges: false, outline: false }));

  /* ---------- 6. Throttled Live Screen & Balance LCD Renderer ---------- */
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

  function update(weightG, tdsPpm, feedTdsPpm = 35000) {
    const wClamped = Math.max(0, weightG);
    const colFrac = clamp01(wClamped / collectMax);
    const colH = Math.max(0.02, colFrac * (flaskH - 0.16));
    distillateCol.scale.y = colH;
    meniscusRing.position.y = flaskY0 + 0.01 + colH;

    const wKey = wClamped.toFixed(1);
    const tKey = tdsPpm.toFixed(1);
    const curKey = `${wKey}|${tKey}`;
    if (curKey === lastKey) return;
    lastKey = curKey;

    histWeight.push(wClamped);
    histTds.push(tdsPpm);
    if (histWeight.length > 48) histWeight.shift();
    if (histTds.length > 48) histTds.shift();

    // Update balance front LCD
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

    // Update DAQ computer screen
    const rej = (100 * (1 - tdsPpm / feedTdsPpm)).toFixed(2);
    scrCtx.fillStyle = '#0f172a';
    scrCtx.fillRect(0, 0, 360, 240);
    scrCtx.fillStyle = '#1e293b';
    scrCtx.fillRect(0, 0, 360, 34);
    scrCtx.fillStyle = '#e2e8f0';
    scrCtx.font = 'bold 13px ui-monospace, Menlo, monospace';
    scrCtx.textAlign = 'left';
    scrCtx.textBaseline = 'middle';
    scrCtx.fillText('PERMEATE DAQ MONITOR', 14, 17);
    scrCtx.fillStyle = '#2dd4bf';
    scrCtx.textAlign = 'right';
    scrCtx.fillText('LIVE', 346, 17);

    // Center divider
    scrCtx.strokeStyle = '#334155';
    scrCtx.lineWidth = 1.5;
    scrCtx.beginPath();
    scrCtx.moveTo(180, 44);
    scrCtx.lineTo(180, 228);
    scrCtx.stroke();

    // Left panel: Weight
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

    // Right panel: TDS
    scrCtx.fillStyle = '#94a3b8';
    scrCtx.font = 'bold 12px sans-serif';
    scrCtx.fillText('TDS (PROBE)', 194, 56);
    scrCtx.fillStyle = '#2dd4bf';
    scrCtx.font = 'bold 28px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`${tKey} ppm`, 194, 92);
    scrCtx.fillStyle = '#a7f3d0';
    scrCtx.font = '11px ui-monospace, Menlo, monospace';
    scrCtx.fillText(`Rejection: ${rej}%`, 194, 118);
    drawSpark(scrCtx, histTds, 194, 134, 150, 86, 15, '#2dd4bf');

    scrTex.needsUpdate = true;
  }

  // Initial draw
  update(0, 3.8);

  return {
    group,
    update,
    resetHistory,
    anchors: {
      beaker: new THREE.Vector3(flaskX - 0.10, flaskY0 + 1.08, flaskR),
      probe: new THREE.Vector3(probeX, flaskY0 + 1.50, probeZ + 0.04),
      balance: new THREE.Vector3(flaskX, 0.12, 0.59),
      monitor: new THREE.Vector3(monX + 0.10, 1.00, 0.18),
      dropTop: new THREE.Vector3(flaskX - 0.06, flaskY0 + flaskH + 0.12, 0),
    },
  };
}
