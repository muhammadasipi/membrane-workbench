#!/usr/bin/env python3
"""
Capillary Flow Porometry (CFP) Single & Multi-Sample Analyzer (Stage 3)
-----------------------------------------------------------------------
Computes Washburn pore diameters, LOWESS smoothing, 2nd-derivative Bubble Point (d_max),
Mean Flow Pore Size (MFP), Minimum Pore Size (98%), Cumulative & Differential Flow %,
Hagen–Poiseuille Relative Number %, Gas & Darcy Permeability, and automated curve diagnostics.

Supports single CSV or multiple CSVs for multi-sample overlay comparison + explicit-background SVG.
Zero external dependencies (Python stdlib only).

Usage:
  python3 analyze_porometry.py --demo --out-dir ./cfp_demo
  python3 analyze_porometry.py sample1.csv sample2.csv --gamma 16.0 --theta 0.0 --out-dir ./cfp_out
"""

import argparse
import csv
import json
import math
import os
import sys
from typing import Dict, List, Optional, Tuple


PALETTE = ["#2563eb", "#0d9488", "#7c3aed", "#d97706", "#dc2626"]


def lowess_smooth(x: List[float], y: List[float], frac: float = 0.06) -> List[float]:
    n = len(x)
    if n < 5 or frac <= 0.0:
        return list(y)
    k = max(3, min(n, int(math.ceil(frac * n))))
    y_out = [0.0] * n
    for i in range(n):
        xi = x[i]
        dists = sorted((abs(x[j] - xi), j) for j in range(n))
        max_d = dists[k - 1][0]
        if max_d <= 1e-12:
            y_out[i] = y[i]
            continue
        sw = swx = swy = swxx = swxy = 0.0
        for d, j in dists[:k]:
            u = min(1.0, d / (max_d * 1.000001))
            w = (1.0 - u ** 3) ** 3
            xj, yj = x[j], y[j]
            sw += w
            swx += w * xj
            swy += w * yj
            swxx += w * xj * xj
            swxy += w * xj * yj
        denom = sw * swxx - swx * swx
        if abs(denom) < 1e-18:
            y_out[i] = swy / sw if sw > 0 else y[i]
        else:
            b1 = (sw * swxy - swx * swy) / denom
            b0 = (swy - b1 * swx) / sw
            y_out[i] = b0 + b1 * xi
    return y_out


def find_crossing_x(xs: List[float], y1: List[float], y2: List[float]) -> Optional[float]:
    for i in range(1, len(xs)):
        d0 = y1[i - 1] - y2[i - 1]
        d1 = y1[i] - y2[i]
        if d0 <= 0.0 <= d1 and (d1 - d0) > 1e-15:
            t = -d0 / (d1 - d0)
            return xs[i - 1] + t * (xs[i] - xs[i - 1])
    return None


def generate_demo_csv(path: str, mfp_um: float = 1.0, p_start: float = 0.25, p_end: float = 1.45) -> None:
    p_center = 0.64 / mfp_um
    n = 128
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["pressure_bar", "wet_flow_Lmin", "dry_flow_Lmin"])
        for i in range(n):
            p = p_start + (p_end - p_start) * i / (n - 1)
            q_dry = (18.5 * mfp_um) * p + 1.2 * (p ** 2)
            z = (math.log(p) - math.log(p_center)) / 0.16
            cdf = 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))
            if p < 0.65 * p_center:
                cdf = max(0.0, 0.0008 * (p / (0.65 * p_center)))
            q_wet = q_dry * max(0.0, min(1.0, cdf))
            w.writerow([f"{p:.5f}", f"{q_wet:.5f}", f"{q_dry:.5f}"])


def load_porometry_csv(path: str) -> Tuple[List[float], List[float], List[float]]:
    with open(path, "r", encoding="utf-8-sig") as f:
        sample = f.read(2048)
        f.seek(0)
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t ")
        rows = list(csv.reader(f, dialect))
    rows = [r for r in rows if any(cell.strip() for cell in r)]
    if not rows:
        raise ValueError(f"Empty input file: {path}")

    def is_float(s: str) -> bool:
        try:
            float(s.strip())
            return True
        except ValueError:
            return False

    p_idx, w_idx, d_idx = 0, 1, 2
    start_row = 0
    if not all(is_float(c) for c in rows[0][:3] if c.strip()):
        headers = [h.strip().lower() for h in rows[0]]
        start_row = 1
        for idx, h in enumerate(headers):
            if "pres" in h or h in ("p", "bar", "psi"):
                p_idx = idx
            elif "wet" in h:
                w_idx = idx
            elif "dry" in h:
                d_idx = idx

    data = []
    for r in rows[start_row:]:
        if len(r) <= max(p_idx, w_idx, d_idx):
            continue
        try:
            p = float(r[p_idx].strip())
            qw = float(r[w_idx].strip())
            qd = float(r[d_idx].strip())
            if p > 0:
                data.append((p, max(0.0, qw), max(0.0, qd)))
        except ValueError:
            continue
    if len(data) < 5:
        raise ValueError(f"Need >= 5 numeric rows in {path}, found {len(data)}.")
    data.sort(key=lambda t: t[0])
    return [t[0] for t in data], [t[1] for t in data], [t[2] for t in data]


def load_porometry_por(path: str) -> Tuple[List[float], List[float], List[float], Dict]:
    with open(path, "r", encoding="latin-1") as f:
        lines = f.read().splitlines()
    kv: Dict[str, str] = {}
    sections: Dict[str, List[float]] = {}
    cur: Optional[str] = None
    for raw in lines:
        line = raw.strip()
        if not line:
            continue
        if line.startswith("[") and line.endswith("]"):
            cur = line[1:-1]
            if cur.startswith("#"):
                sections[cur] = []
            continue
        if cur is None:
            continue
        if cur.startswith("#"):
            try:
                sections[cur].append(float(line))
            except ValueError:
                pass
        elif "=" in line:
            k, v = line.split("=", 1)
            kv[k.strip()] = v.strip()

    p_set = sections.get("#PressureWet") or sections.get("#PressureDry") or []
    p_wet = sections.get("#RealPressureWet") or p_set
    f_wet = sections.get("#RawFlowWet") or []
    f_dry = sections.get("#RawFlowDry") or []
    n = min(len(p_wet), len(f_wet), len(f_dry))
    if n < 5:
        raise ValueError(f"Invalid .por file (need >= 5 wet/dry points): {path}")

    peak_idx = max(range(n), key=lambda i: p_wet[i])
    peak_bar = p_wet[peak_idx]
    end_bar = p_wet[n - 1]
    target_bar = max(p_set) if p_set else peak_bar
    has_drop = (peak_idx < n - 3 and end_bar < peak_bar * 0.96) or (target_bar > 0 and peak_bar < target_bar * 0.90)
    use_n = (peak_idx + 1) if (has_drop and peak_idx >= 5) else n

    data = [(p_wet[i], max(0.0, f_wet[i]), max(0.0, f_dry[i])) for i in range(use_n) if p_wet[i] > 0]
    data.sort(key=lambda t: t[0])

    def opt_float(key: str) -> Optional[float]:
        try:
            v = float(kv[key])
            return v if v > 0 else None
        except (KeyError, ValueError):
            return None

    meta = {
        "sample_id": kv.get("SampleID") or os.path.splitext(os.path.basename(path))[0],
        "gamma_mn_m": opt_float("SurfaceTens"),
        "theta_deg": float(kv["ContactAng"]) if "ContactAng" in kv else None,
        "area_cm2": opt_float("SampleHA"),
        "thickness_um": opt_float("SampleThk"),
        "pressure_drop": {"peak_bar": peak_bar, "end_bar": end_bar, "target_bar": target_bar} if has_drop else None,
    }
    return [t[0] for t in data], [t[1] for t in data], [t[2] for t in data], meta


def analyze_porometry(
    pressures: List[float],
    wet_flow: List[float],
    dry_flow: List[float],
    gamma_mn_m: float = 16.0,
    theta_deg: float = 0.0,
    area_cm2: float = 3.14159,
    thickness_um: float = 100.0,
    tortuosity: float = 1.0,
    smooth_frac: float = 0.06,
    pressure_unit: str = "bar",
    label: str = "Sample",
    pressure_drop: Optional[Dict] = None,
) -> Dict:
    unit_scale = {"bar": 1.0, "psi": 0.06894757, "kpa": 0.01, "mpa": 10.0, "pa": 1e-5}
    scale = unit_scale.get(pressure_unit.lower())
    if scale is None:
        raise ValueError(f"Unsupported pressure unit: {pressure_unit}")
    p_bar = [p * scale for p in pressures]

    cos_theta = math.cos(math.radians(theta_deg))
    if cos_theta <= 0:
        raise ValueError("Contact angle must be < 90° for liquid expulsion porometry.")
    size_factor = 0.04 * gamma_mn_m * cos_theta

    wet_s = [max(0.0, q) for q in lowess_smooth(p_bar, wet_flow, frac=smooth_frac)]
    dry_s = [max(1e-9, q) for q in lowess_smooth(p_bar, dry_flow, frac=smooth_frac)]
    half_dry = [0.5 * q for q in dry_s]
    diameters = [size_factor / p for p in p_bar]
    cum_flow_pct = [min(100.0, max(0.0, 100.0 * (w / d))) for w, d in zip(wet_s, dry_s)]

    cum_mono = []
    rmax = 0.0
    for c in cum_flow_pct:
        rmax = max(rmax, c)
        cum_mono.append(rmax)

    p_mfp = find_crossing_x(p_bar, wet_s, half_dry)
    d_mfp = (size_factor / p_mfp) if p_mfp else None
    p_min_pore = find_crossing_x(p_bar, wet_s, [0.98 * q for q in dry_s])
    d_min_pore = (size_factor / p_min_pore) if p_min_pore else None

    n = len(p_bar)
    d1, d2 = [0.0] * n, [0.0] * n
    for i in range(1, n - 1):
        dp = p_bar[i + 1] - p_bar[i - 1]
        if dp > 0:
            d1[i] = (wet_s[i + 1] - wet_s[i - 1]) / dp
    for i in range(2, n - 2):
        dp = p_bar[i + 1] - p_bar[i - 1]
        if dp > 0:
            d2[i] = (d1[i + 1] - d1[i - 1]) / dp

    bp_candidates = [i for i in range(2, n - 2) if 0.2 <= cum_flow_pct[i] <= 25.0 and (p_mfp is None or p_bar[i] < p_mfp)]
    if bp_candidates:
        p_bp = p_bar[max(bp_candidates, key=lambda idx: d2[idx])]
    else:
        p_bp = find_crossing_x(p_bar, cum_flow_pct, [1.0] * n)
    d_bp = (size_factor / p_bp) if p_bp else None

    diff_flow_pct, diff_flow_density, hp_weights = [0.0] * n, [0.0] * n, [0.0] * n
    for i in range(1, n):
        df = max(0.0, cum_mono[i] - cum_mono[i - 1])
        diff_flow_pct[i] = df
        dd = abs(diameters[i - 1] - diameters[i])
        diff_flow_density[i] = (df / dd) if dd > 1e-12 else 0.0
        d_mid = 0.5 * (diameters[i - 1] + diameters[i])
        hp_weights[i] = (df * (dry_s[i] / p_bar[i])) / (max(d_mid, 1e-6) ** 4)

    total_hp = sum(hp_weights)
    diff_number_pct = [(100.0 * w / total_hp) if total_hp > 0 else 0.0 for w in hp_weights]
    cum_number_pct, acc = [], 0.0
    for dn in diff_number_pct:
        acc += dn
        cum_number_pct.append(min(100.0, acc))

    s_pp = sum(p * p for p in p_bar)
    s_pq = sum(p * q for p, q in zip(p_bar, dry_s))
    slope = (s_pq / s_pp) if s_pp > 0 else 0.0
    gas_perm = slope / area_cm2
    k_darcy_um2 = ((slope * (1e-3 / 60.0) * 1.81e-5 * (thickness_um * 1e-6)) / ((area_cm2 * 1e-4) * 1e5)) * 1e12

    diagnostics = []
    if pressure_drop:
        diagnostics.append({
            "severity": "ERROR",
            "code": "INLET_PRESSURE_DROP",
            "message": f"Inlet gas pressure stalled at {pressure_drop['peak_bar']:.2f} bar (dropped to {pressure_drop['end_bar']:.2f} bar vs {pressure_drop['target_bar']:.2f} bar target).",
        })
    if cum_flow_pct[0] > 5.0:
        diagnostics.append({"severity": "WARNING", "code": "MAX_PORE_TOO_SMALL", "message": f"Wet flow starts at {cum_flow_pct[0]:.1f}% of dry flow — start pressure too high."})
    if cum_flow_pct[-1] < 95.0:
        diagnostics.append({"severity": "WARNING", "code": "MIN_PORE_TOO_LARGE", "message": f"Wet flow reaches {cum_flow_pct[-1]:.1f}% (< 98%) — end pressure too low."})
    if p_bp and p_bar[0] < 0.4 * p_bp:
        diagnostics.append({"severity": "INFO", "code": "START_PRESSURE_LOW", "message": f"Start pressure ({p_bar[0]:.3f} bar) < 40% of P_bp ({p_bp:.3f} bar); raising start pressure to ~70% P_bp improves resolution."})
    max_q = max(max(wet_s), max(dry_s), 1e-9)
    active_pts = [(w, d) for w, d in zip(wet_s, dry_s) if max(w, d) > 0.02 * max_q]
    inv_pts = sum(1 for w, d in active_pts if w > d * 1.05)
    if active_pts and inv_pts / len(active_pts) >= 0.25:
        diagnostics.append({"severity": "ERROR", "code": "WET_EXCEEDS_DRY_INVERSION", "message": f"Wet flow exceeds dry flow across {100 * inv_pts / len(active_pts):.0f}% of active points — check swelling/compaction, incomplete drying, or swapped runs."})
    elif inv_pts > 0:
        diagnostics.append({"severity": "WARNING", "code": "WET_EXCEEDS_DRY", "message": "Wet flow exceeds dry flow by > 5% — check sample stretching or O-ring seal."})
    if not diagnostics:
        diagnostics.append({"severity": "OK", "code": "IDEAL_RUN", "message": "Clean S-curve transition, clear Bubble Point, and >= 98% wet/dry convergence."})

    table = [
        {
            "pressure_bar": round(p_bar[i], 6),
            "pore_diameter_um": round(diameters[i], 6),
            "wet_flow_Lmin": round(wet_s[i], 6),
            "dry_flow_Lmin": round(dry_s[i], 6),
            "half_dry_Lmin": round(half_dry[i], 6),
            "cum_flow_pct": round(cum_mono[i], 4),
            "diff_flow_pct": round(diff_flow_pct[i], 4),
            "diff_flow_density_per_um": round(diff_flow_density[i], 4),
            "diff_number_pct": round(diff_number_pct[i], 4),
            "cum_number_pct": round(cum_number_pct[i], 4),
        }
        for i in range(n)
    ]

    return {
        "label": label,
        "inputs": {"gamma_mN_m": gamma_mn_m, "theta_deg": theta_deg, "size_factor_um_bar": round(size_factor, 5), "area_cm2": area_cm2, "thickness_um": thickness_um, "tortuosity": tortuosity, "n_points": n},
        "metrics": {
            "bubble_point_um": round(d_bp, 4) if d_bp else None,
            "bubble_point_bar": round(p_bp, 4) if p_bp else None,
            "mean_flow_pore_um": round(d_mfp, 4) if d_mfp else None,
            "mean_flow_pressure_bar": round(p_mfp, 4) if p_mfp else None,
            "min_pore_size_um_98pct": round(d_min_pore, 4) if d_min_pore else None,
            "dmax_to_mfp_ratio": round(d_bp / d_mfp, 3) if (d_bp and d_mfp) else None,
            "gas_permeability_Lmin_cm2_bar": round(gas_perm, 4),
            "darcy_permeability_um2": round(k_darcy_um2, 6),
            "recommended_min_inlet_bar": round(max(3.0, max(p_bar) + 1.0), 2),
        },
        "diagnostics": diagnostics,
        "table": table,
    }


def write_svg_overlay(results: List[Dict], svg_path: str) -> None:
    w, h = 980, 430
    p1x0, p1x1, p1y0, p1y1 = 68, 455, 58, 355
    p2x0, p2x1, p2y0, p2y1 = 545, 935, 58, 355

    all_p = [r["pressure_bar"] for res in results for r in res["table"]]
    all_q = [max(r["dry_flow_Lmin"], r["wet_flow_Lmin"]) for res in results for r in res["table"]]
    all_d = [r["pore_diameter_um"] for res in results for r in res["table"]]
    all_df = [r["diff_flow_pct"] for res in results for r in res["table"]]

    p_min, p_max = min(all_p), max(all_p)
    q_max = max(all_q) * 1.08
    d_min, d_max = min(all_d), max(all_d)
    df_max = max(max(all_df), 1.0) * 1.15

    mx = lambda v, vmin, vmax, x0, x1: x0 + (v - vmin) / (vmax - vmin or 1.0) * (x1 - x0)
    my = lambda v, vmin, vmax, y0, y1: y1 - (v - vmin) / (vmax - vmin or 1.0) * (y1 - y0)

    p1_lines, p2_lines, legend = [], [], []
    for idx, res in enumerate(results):
        col = PALETTE[idx % len(PALETTE)]
        tbl = res["table"]
        dry_pts = " ".join(f"{mx(r['pressure_bar'], p_min, p_max, p1x0, p1x1):.1f},{my(r['dry_flow_Lmin'], 0, q_max, p1y0, p1y1):.1f}" for r in tbl)
        wet_pts = " ".join(f"{mx(r['pressure_bar'], p_min, p_max, p1x0, p1x1):.1f},{my(r['wet_flow_Lmin'], 0, q_max, p1y0, p1y1):.1f}" for r in tbl)
        p1_lines.append(f'<polyline fill="none" stroke="{col}" stroke-width="1.3" stroke-dasharray="4 3" opacity="0.55" points="{dry_pts}"/>')
        p1_lines.append(f'<polyline fill="none" stroke="{col}" stroke-width="2.2" points="{wet_pts}"/>')

        tbl_d = sorted(tbl, key=lambda r: r["pore_diameter_um"])
        diff_pts = " ".join(f"{mx(r['pore_diameter_um'], d_min, d_max, p2x0, p2x1):.1f},{my(r['diff_flow_pct'], 0, df_max, p2y0, p2y1):.1f}" for r in tbl_d)
        p2_lines.append(f'<polyline fill="none" stroke="{col}" stroke-width="2.2" points="{diff_pts}"/>')
        m = res["metrics"]
        legend.append(f'<text x="{24 + idx * 230}" y="42" font-size="11" font-weight="600" fill="{col}">● {res["label"]}: BP {m["bubble_point_um"]} µm | MFP {m["mean_flow_pore_um"]} µm</text>')

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" font-family="system-ui, -apple-system, sans-serif">
  <rect width="{w}" height="{h}" fill="#ffffff"/>
  <text x="24" y="24" font-size="15" font-weight="700" fill="#0f172a">Capillary Flow Porometry Analysis ({len(results)} Sample{"s" if len(results) > 1 else ""})</text>
  {"".join(legend)}
  <rect x="{p1x0}" y="{p1y0}" width="{p1x1-p1x0}" height="{p1y1-p1y0}" fill="#f8fafc" stroke="#cbd5e1"/>
  {"".join(p1_lines)}
  <text x="{(p1x0+p1x1)/2:.0f}" y="{p1y1+32}" text-anchor="middle" font-size="12" fill="#334155">Pressure (bar) [{p_min:.2f} – {p_max:.2f}] (solid = Wet, dashed = Dry)</text>
  <text x="20" y="{(p1y0+p1y1)/2:.0f}" text-anchor="middle" font-size="12" fill="#334155" transform="rotate(-90 20 {(p1y0+p1y1)/2:.0f})">Flow Rate (L/min)</text>
  <rect x="{p2x0}" y="{p2y0}" width="{p2x1-p2x0}" height="{p2y1-p2y0}" fill="#f8fafc" stroke="#cbd5e1"/>
  {"".join(p2_lines)}
  <text x="{(p2x0+p2x1)/2:.0f}" y="{p2y1+32}" text-anchor="middle" font-size="12" fill="#334155">Pore Throat Diameter (µm) [{d_min:.3f} – {d_max:.3f}]</text>
  <text x="502" y="{(p2y0+p2y1)/2:.0f}" text-anchor="middle" font-size="12" fill="#334155" transform="rotate(-90 502 {(p2y0+p2y1)/2:.0f})">Differential Flow (%)</text>
</svg>
"""
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)


def main() -> int:
    parser = argparse.ArgumentParser(description="Brand-neutral Capillary Flow Porometry Analyzer.")
    parser.add_argument("input_csv", nargs="*", help="One or more CSV/TXT/.POR files (pressure, wet_flow, dry_flow)")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--gamma", type=float, default=None)
    parser.add_argument("--theta", type=float, default=None)
    parser.add_argument("--area-cm2", type=float, default=None)
    parser.add_argument("--thickness-um", type=float, default=None)
    parser.add_argument("--tortuosity", type=float, default=1.0)
    parser.add_argument("--pressure-unit", default="bar", choices=["bar", "psi", "kpa", "mpa", "pa"])
    parser.add_argument("--smooth", type=float, default=0.06)
    parser.add_argument("--out-dir", default="./cfp_out")
    args = parser.parse_args()

    os.makedirs(args.out_dir, exist_ok=True)
    paths = list(args.input_csv)
    if args.demo:
        demo_p = os.path.join(args.out_dir, "demo_1um_membrane.csv")
        generate_demo_csv(demo_p, mfp_um=1.0)
        paths = [demo_p]
    elif not paths:
        parser.error("Provide one or more CSV/.POR paths or --demo.")

    results = []
    for idx, p in enumerate(paths):
        meta = {}
        if p.lower().endswith(".por"):
            pr, wet, dry, meta = load_porometry_por(p)
        else:
            pr, wet, dry = load_porometry_csv(p)
        lbl = meta.get("sample_id") or os.path.splitext(os.path.basename(p))[0]
        res = analyze_porometry(
            pr, wet, dry,
            gamma_mn_m=args.gamma if args.gamma is not None else (meta.get("gamma_mn_m") or 16.0),
            theta_deg=args.theta if args.theta is not None else (meta.get("theta_deg") if meta.get("theta_deg") is not None else 0.0),
            area_cm2=args.area_cm2 if args.area_cm2 is not None else (meta.get("area_cm2") or 3.14159),
            thickness_um=args.thickness_um if args.thickness_um is not None else (meta.get("thickness_um") or 100.0),
            tortuosity=args.tortuosity,
            smooth_frac=args.smooth,
            pressure_unit=args.pressure_unit,
            label=lbl,
            pressure_drop=meta.get("pressure_drop"),
        )
        results.append(res)
        csv_path = os.path.join(args.out_dir, f"{lbl}_processed.csv")
        with open(csv_path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=list(res["table"][0].keys()))
            writer.writeheader()
            writer.writerows(res["table"])

    summary_path = os.path.join(args.out_dir, "summary.json")
    summary_payload = [{k: v for k, v in r.items() if k != "table"} for r in results]
    with open(summary_path, "w", encoding="utf-8") as f:
        json.dump(summary_payload[0] if len(summary_payload) == 1 else summary_payload, f, indent=2)

    svg_path = os.path.join(args.out_dir, "porometry_report.svg")
    write_svg_overlay(results, svg_path)
    print(json.dumps(summary_payload[0] if len(summary_payload) == 1 else summary_payload, indent=2))
    print(f"\nSaved: {summary_path}\nSaved: {svg_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
