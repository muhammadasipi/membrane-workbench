/* ============================================================================
 * Membrane Distillation Characterisation and Performance Virtual Workbench — SVG Charts, Interactive Tooltips & Export
 * Supports clean SVG download (solid white bg) + 300 DPI PNG export via Canvas
 * ============================================================================ */
(function (global) {
  "use strict";
  const MW = (global.MW = global.MW || {});

  let tipEl = null;
  function getTooltip() {
    if (!tipEl) {
      tipEl = document.createElement("div");
      tipEl.className = "chart-tooltip";
      tipEl.hidden = true;
      document.body.appendChild(tipEl);
    }
    return tipEl;
  }

  function attachChartTooltips(container) {
    const tip = getTooltip();
    const targets = container.querySelectorAll("[data-tip]");
    targets.forEach((el) => {
      el.style.cursor = "pointer";
      el.addEventListener("mouseenter", (e) => {
        tip.textContent = el.getAttribute("data-tip");
        tip.hidden = false;
        tip.style.left = `${Math.min(window.innerWidth - 240, e.clientX + 12)}px`;
        tip.style.top = `${Math.max(10, e.clientY - 34)}px`;
      });
      el.addEventListener("mousemove", (e) => {
        tip.style.left = `${Math.min(window.innerWidth - 240, e.clientX + 12)}px`;
        tip.style.top = `${Math.max(10, e.clientY - 34)}px`;
      });
      el.addEventListener("mouseleave", () => {
        tip.hidden = true;
      });
    });
  }

  function renderSvg(container, svgMarkup) {
    container.innerHTML = svgMarkup;
    attachChartTooltips(container);
  }

  function buildLineSvg({
    width = 560, height = 265, xLabel, yLabel,
    xMin, xMax, yMin, yMax, logX = false,
    series = [], markers = [], samplePoints = true,
  }) {
    const padL = 54, padR = 22, padT = 18, padB = 42;
    const xT = (v) => {
      if (logX) {
        const lv = Math.log10(Math.max(v, 1e-6));
        const l0 = Math.log10(Math.max(xMin, 1e-6));
        const l1 = Math.log10(Math.max(xMax, 1e-5));
        return padL + ((lv - l0) / (l1 - l0 || 1)) * (width - padL - padR);
      }
      return padL + ((v - xMin) / (xMax - xMin || 1)) * (width - padL - padR);
    };
    const yT = (v) => height - padB - ((v - yMin) / (yMax - yMin || 1)) * (height - padT - padB);

    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const yv = yMin + ((yMax - yMin) * i) / 4;
      const yp = yT(yv);
      grid += `<line x1="${padL}" y1="${yp.toFixed(1)}" x2="${width - padR}" y2="${yp.toFixed(1)}" stroke="currentColor" stroke-opacity="0.11"/>`;
      grid += `<text x="${padL - 7}" y="${(yp + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="currentColor" opacity="0.68">${yv >= 100 ? yv.toFixed(0) : yv.toFixed(yv < 1 ? 2 : 1)}</text>`;
      const xv = logX
        ? Math.pow(10, Math.log10(Math.max(xMin, 1e-5)) + ((Math.log10(Math.max(xMax, 1e-4)) - Math.log10(Math.max(xMin, 1e-5))) * i) / 4)
        : xMin + ((xMax - xMin) * i) / 4;
      const xp = xT(xv);
      grid += `<line x1="${xp.toFixed(1)}" y1="${padT}" x2="${xp.toFixed(1)}" y2="${height - padB}" stroke="currentColor" stroke-opacity="0.09"/>`;
      grid += `<text x="${xp.toFixed(1)}" y="${height - padB + 15}" text-anchor="middle" font-size="10" fill="currentColor" opacity="0.68">${xv < 0.1 ? xv.toFixed(3) : xv < 10 ? xv.toFixed(2) : xv.toFixed(1)}</text>`;
    }

    const paths = series.map((s) => {
      const pts = s.xs.map((x, idx) => `${xT(x).toFixed(1)},${yT(s.ys[idx]).toFixed(1)}`).join(" ");
      let fillEl = "";
      if (s.area && s.xs.length > 1) {
        const base = yT(yMin).toFixed(1);
        fillEl = `<polygon points="${xT(s.xs[0]).toFixed(1)},${base} ${pts} ${xT(s.xs[s.xs.length - 1]).toFixed(1)},${base}" fill="${s.color}" fill-opacity="0.14"/>`;
      }
      let hoverDots = "";
      if (samplePoints && s.xs.length > 2) {
        const step = Math.max(1, Math.floor(s.xs.length / 16));
        for (let k = 0; k < s.xs.length; k += step) {
          const tip = `${s.name || "Curve"}: (${s.xs[k].toFixed(3)}, ${s.ys[k].toFixed(2)})`;
          hoverDots += `<circle cx="${xT(s.xs[k]).toFixed(1)}" cy="${yT(s.ys[k]).toFixed(1)}" r="5" fill="transparent" data-tip="${tip}"/>`;
        }
      }
      return `${fillEl}<polyline fill="none" stroke="${s.color}" stroke-width="${s.width || 2.1}" stroke-opacity="${s.opacity ?? 1}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} points="${pts}"/>${hoverDots}`;
    }).join("");

    const mEls = markers.filter((m) => m.x != null && m.x >= xMin && m.x <= xMax).map((m, idx) => {
      const xm = xT(m.x);
      return `<line x1="${xm.toFixed(1)}" y1="${padT}" x2="${xm.toFixed(1)}" y2="${height - padB}" stroke="${m.color}" stroke-dasharray="4 3" stroke-width="1.3"/>
              <text x="${Math.min(width - padR - 4, xm + 4).toFixed(1)}" y="${padT + 12 + idx * 13}" font-size="10" font-weight="600" fill="${m.color}">${m.label}</text>`;
    }).join("");

    const clipId = `clip_${Math.random().toString(36).slice(2, 9)}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
      <defs><clipPath id="${clipId}"><rect x="${padL}" y="${padT}" width="${width - padL - padR}" height="${height - padT - padB}"/></clipPath></defs>
      ${grid}
      <rect x="${padL}" y="${padT}" width="${width - padL - padR}" height="${height - padT - padB}" fill="none" stroke="currentColor" stroke-opacity="0.25"/>
      <g clip-path="url(#${clipId})">${paths}</g>
      ${mEls}
      <text x="${(padL + width - padR) / 2}" y="${height - 7}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.82">${xLabel}</text>
      <text x="14" y="${(padT + height - padB) / 2}" text-anchor="middle" font-size="11" fill="currentColor" opacity="0.82" transform="rotate(-90 14 ${(padT + height - padB) / 2})">${yLabel}</text>
    </svg>`;
  }

  function makePublicationSvgString(svgEl, titleText) {
    const vb = (svgEl.getAttribute("viewBox") || "0 0 560 270").split(/\s+/).map(Number);
    const w = vb[2] || 560, h = vb[3] || 270;
    const padTop = titleText ? 34 : 8;
    // Clone and replace currentColor with explicit dark slate for universal viewer contrast
    let inner = svgEl.innerHTML.replace(/currentColor/g, "#1e293b");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h + padTop}" width="${w}" height="${h + padTop}" font-family="system-ui, -apple-system, sans-serif">
      <rect width="${w}" height="${h + padTop}" fill="#ffffff"/>
      ${titleText ? `<text x="18" y="22" font-size="13.5" font-weight="700" fill="#0f172a">${titleText}</text>` : ""}
      <g transform="translate(0,${padTop})">${inner}</g>
    </svg>`;
  }

  function downloadSvg(svgEl, filename, titleText) {
    if (!svgEl) return;
    const str = makePublicationSvgString(svgEl, titleText);
    const blob = new Blob([str], { type: "image/svg+xml;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function downloadPng300Dpi(svgEl, filename, titleText) {
    if (!svgEl) return;
    const str = makePublicationSvgString(svgEl, titleText);
    const vb = (svgEl.getAttribute("viewBox") || "0 0 560 270").split(/\s+/).map(Number);
    const w = vb[2] || 560, h = (vb[3] || 270) + (titleText ? 34 : 8);
    const scale = 3.125; // ~300 DPI equivalent relative to 96 DPI screen
    const img = new Image();
    const url = URL.createObjectURL(new Blob([str], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
      }, "image/png");
    };
    img.src = url;
  }

  MW.charts = {
    renderSvg,
    buildLineSvg,
    downloadSvg,
    downloadPng300Dpi,
  };
})(window);
