#!/usr/bin/env python3
"""
Tri-Instrument Membrane Correlation Analyzer (Stage 4: WCA × LEP × CFP)
-----------------------------------------------------------------------
Correlates Contact Angle / SFE (Stage 1), Liquid Entry Pressure (Stage 2),
and Capillary Flow Porometry d_max / MFP / Gas Permeability (Stage 3).

Zero external dependencies (Python stdlib only).

Usage:
  python3 analyze_correlation.py --demo --out-dir ./corr_demo
  python3 analyze_correlation.py --csv membranes.csv --out-dir ./corr_out
"""

import argparse
import csv
import json
import math
import os
import sys
from typing import Dict, List, Optional


DEMO_SAMPLES = [
    {"sample": "PTFE-0.22 (Stretched)", "dmax_um": 0.28, "mfp_um": 0.21, "theta_deg": 138.0, "sfe_mJ": 18.4, "perm": 3.8, "lep_exp_bar": 4.25, "gamma_mn": 72.8},
    {"sample": "PTFE-0.45 (Stretched)", "dmax_um": 0.56, "mfp_um": 0.43, "theta_deg": 136.0, "sfe_mJ": 19.1, "perm": 9.4, "lep_exp_bar": 2.15, "gamma_mn": 72.8},
    {"sample": "PVDF-NIPS-A (Flat)", "dmax_um": 0.42, "mfp_um": 0.29, "theta_deg": 118.0, "sfe_mJ": 28.5, "perm": 5.2, "lep_exp_bar": 1.85, "gamma_mn": 72.8},
    {"sample": "PVDF-Fluorosilane", "dmax_um": 0.44, "mfp_um": 0.31, "theta_deg": 144.0, "sfe_mJ": 14.2, "perm": 5.5, "lep_exp_bar": 3.15, "gamma_mn": 72.8},
    {"sample": "PP-HollowFiber", "dmax_um": 0.35, "mfp_um": 0.22, "theta_deg": 122.0, "sfe_mJ": 26.8, "perm": 4.1, "lep_exp_bar": 2.55, "gamma_mn": 72.8},
    {"sample": "Electrospun-PVDF", "dmax_um": 0.92, "mfp_um": 0.65, "theta_deg": 134.0, "sfe_mJ": 21.0, "perm": 16.8, "lep_exp_bar": 1.18, "gamma_mn": 72.8},
]


def predict_lep_bar(dmax_um: float, theta_deg: float, gamma_mn_m: float = 72.8, B: float = 0.55) -> float:
    if dmax_um <= 0:
        raise ValueError("dmax_um must be > 0.")
    cos_t = math.cos(math.radians(theta_deg))
    if cos_t >= 0:
        return 0.0
    return (-0.04 * B * gamma_mn_m * cos_t) / dmax_um


def empirical_B(lep_exp_bar: float, dmax_um: float, theta_deg: float, gamma_mn_m: float = 72.8) -> Optional[float]:
    denom = -0.04 * gamma_mn_m * math.cos(math.radians(theta_deg))
    if denom <= 1e-9 or lep_exp_bar < 0:
        return None
    return (lep_exp_bar * dmax_um) / denom


def pearson_r(xs: List[float], ys: List[float]) -> Optional[float]:
    n = len(xs)
    if n < 3:
        return None
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    syy = sum((y - my) ** 2 for y in ys)
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    return (sxy / math.sqrt(sxx * syy)) if (sxx > 1e-15 and syy > 1e-15) else None


def load_csv_samples(path: str) -> List[Dict]:
    with open(path, "r", encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    return [
        {
            "sample": r.get("sample", r.get("name", "Sample")),
            "dmax_um": float(r["dmax_um"]),
            "mfp_um": float(r.get("mfp_um", r["dmax_um"])),
            "theta_deg": float(r["theta_deg"]),
            "sfe_mJ": float(r.get("sfe_mJ", 25.0)),
            "perm": float(r.get("perm", 0.0)),
            "lep_exp_bar": float(r["lep_exp_bar"]),
            "gamma_mn": float(r.get("gamma_mn", 72.8)),
        }
        for r in rows
    ]


def analyze_cohort(samples: List[Dict], B_override: Optional[float] = None) -> Dict:
    cyl_vals, exp_vals, enriched = [], [], []
    for s in samples:
        gamma = s.get("gamma_mn", 72.8)
        lep_cyl = predict_lep_bar(s["dmax_um"], s["theta_deg"], gamma, B=1.0)
        b_i = empirical_B(s["lep_exp_bar"], s["dmax_um"], s["theta_deg"], gamma)
        cyl_vals.append(lep_cyl)
        exp_vals.append(s["lep_exp_bar"])
        enriched.append({
            **s,
            "p_bp_sf064_bar": round(0.64 / s["dmax_um"], 3),
            "dmax_to_mfp_ratio": round(s["dmax_um"] / max(s["mfp_um"], 1e-6), 3),
            "lep_cyl_B1_bar": round(lep_cyl, 3),
            "B_empirical": round(b_i, 3) if b_i is not None else None,
        })

    s_cc = sum(c * c for c in cyl_vals)
    s_ce = sum(c * e for c, e in zip(cyl_vals, exp_vals))
    b_fit = B_override if B_override is not None else (s_ce / s_cc if s_cc > 1e-12 else 0.55)

    preds = []
    for row in enriched:
        lep_pred = row["lep_cyl_B1_bar"] * b_fit
        flag = "OK"
        if row["B_empirical"] is not None:
            if row["B_empirical"] > 1.0:
                flag = "B>1.0 (Cassie-Baxter apparent θ* likely exceeds intrinsic pore-wall θ_Y)"
            elif row["B_empirical"] < 0.3:
                flag = "B<0.3 (Suspect pinhole defect, pore stretching, or internal wetting)"
        row["lep_pred_bar"] = round(lep_pred, 3)
        row["error_bar"] = round(row["lep_exp_bar"] - lep_pred, 3)
        row["diagnostic"] = flag
        preds.append(lep_pred)

    n = len(exp_vals)
    mean_e = sum(exp_vals) / n
    ss_tot = sum((e - mean_e) ** 2 for e in exp_vals)
    ss_res = sum((e - p) ** 2 for e, p in zip(exp_vals, preds))
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 1e-12 else 1.0
    rmse = math.sqrt(ss_res / n)

    metrics_map = {
        "d_max (µm)": [s["dmax_um"] for s in samples],
        "1/d_max (µm^-1)": [1.0 / s["dmax_um"] for s in samples],
        "MFP (µm)": [s["mfp_um"] for s in samples],
        "theta (°)": [s["theta_deg"] for s in samples],
        "-cos(theta)": [-math.cos(math.radians(s["theta_deg"])) for s in samples],
        "SFE (mJ/m2)": [s["sfe_mJ"] for s in samples],
        "Gas Perm": [s["perm"] for s in samples],
        "LEP_exp (bar)": [s["lep_exp_bar"] for s in samples],
    }
    corr_with_lep = {
        k: (round(pearson_r(vals, metrics_map["LEP_exp (bar)"]), 4) if pearson_r(vals, metrics_map["LEP_exp (bar)"]) is not None else None)
        for k, vals in metrics_map.items() if k != "LEP_exp (bar)"
    }
    r_perm_lep = pearson_r(metrics_map["Gas Perm"], metrics_map["LEP_exp (bar)"])
    r_sfe_theta = pearson_r(metrics_map["SFE (mJ/m2)"], metrics_map["theta (°)"])

    return {
        "n_samples": n,
        "fitted_B_factor": round(b_fit, 4),
        "parity_r_squared": round(r2, 4),
        "parity_rmse_bar": round(rmse, 4),
        "correlations_with_LEP": corr_with_lep,
        "tradeoff_perm_vs_lep_r": round(r_perm_lep, 4) if r_perm_lep is not None else None,
        "sfe_vs_theta_r": round(r_sfe_theta, 4) if r_sfe_theta is not None else None,
        "samples": enriched,
    }


def write_svg_correlation(res: Dict, svg_path: str) -> None:
    w, h = 980, 420
    samps = res["samples"]
    B = res["fitted_B_factor"]
    p1x0, p1x1, p1y0, p1y1 = 68, 445, 52, 355
    lmax = max(max(s["lep_exp_bar"] for s in samps), max(s["lep_pred_bar"] for s in samps), 1.0) * 1.15
    x1 = lambda v: p1x0 + (v / lmax) * (p1x1 - p1x0)
    y1 = lambda v: p1y1 - (v / lmax) * (p1y1 - p1y0)
    pts1 = "".join(
        f'<circle cx="{x1(s["lep_pred_bar"]):.1f}" cy="{y1(s["lep_exp_bar"]):.1f}" r="5.5" fill="#2563eb"/>'
        f'<text x="{x1(s["lep_pred_bar"]) + 7:.1f}" y="{y1(s["lep_exp_bar"]) - 5:.1f}" font-size="10" fill="#1e293b">{s["sample"].split(" ")[0]}</text>'
        for s in samps
    )

    p2x0, p2x1, p2y0, p2y1 = 545, 935, 52, 355
    d_min, d_max_ax = 0.1, max(1.2, max(s["dmax_um"] for s in samps) * 1.18)
    th_min, th_max = 95.0, 155.0
    x2 = lambda d: p2x0 + ((d - d_min) / (d_max_ax - d_min)) * (p2x1 - p2x0)
    y2 = lambda th: p2y1 - ((th - th_min) / (th_max - th_min)) * (p2y1 - p2y0)

    contours = []
    for lep_iso, col in [(1.0, "#dc2626"), (2.0, "#d97706"), (3.0, "#0d9488"), (4.5, "#2563eb")]:
        cpts = []
        for k in range(60):
            th = th_min + (th_max - th_min) * k / 59.0
            d_iso = (-0.04 * B * 72.8 * math.cos(math.radians(th))) / lep_iso
            if d_min <= d_iso <= d_max_ax:
                cpts.append(f"{x2(d_iso):.1f},{y2(th):.1f}")
        if len(cpts) > 2:
            contours.append(f'<polyline fill="none" stroke="{col}" stroke-width="1.5" stroke-dasharray="4 3" points="{" ".join(cpts)}"/>')
            lx, ly = cpts[-1].split(",")
            contours.append(f'<text x="{float(lx) + 3:.1f}" y="{float(ly) + 3:.1f}" font-size="9.5" fill="{col}">{lep_iso:.1f}b</text>')

    pts2 = "".join(
        f'<circle cx="{x2(s["dmax_um"]):.1f}" cy="{y2(s["theta_deg"]):.1f}" r="5.5" fill="#0d9488" stroke="#ffffff" stroke-width="1.2"/>'
        f'<text x="{x2(s["dmax_um"]) + 7:.1f}" y="{y2(s["theta_deg"]) - 5:.1f}" font-size="9.5" fill="#1e293b">{s["sample"].split(" ")[0]}</text>'
        for s in samps
    )

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" font-family="system-ui, -apple-system, sans-serif">
  <rect width="{w}" height="{h}" fill="#ffffff"/>
  <text x="24" y="28" font-size="15" font-weight="700" fill="#0f172a">WCA × LEP × CFP Tri-Correlation — Fitted B = {B:.3f} | R² = {res["parity_r_squared"]:.3f} | RMSE = {res["parity_rmse_bar"]:.2f} bar</text>
  <rect x="{p1x0}" y="{p1y0}" width="{p1x1-p1x0}" height="{p1y1-p1y0}" fill="#f8fafc" stroke="#cbd5e1"/>
  <line x1="{p1x0}" y1="{p1y1}" x2="{p1x1}" y2="{p1y0}" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.4"/>
  {pts1}
  <text x="{(p1x0+p1x1)/2:.0f}" y="{p1y1+34}" text-anchor="middle" font-size="12" fill="#334155">Franken Predicted LEP (bar) [B = {B:.3f}]</text>
  <text x="20" y="{(p1y0+p1y1)/2:.0f}" text-anchor="middle" font-size="12" fill="#334155" transform="rotate(-90 20 {(p1y0+p1y1)/2:.0f})">Experimental LEP (bar)</text>
  <rect x="{p2x0}" y="{p2y0}" width="{p2x1-p2x0}" height="{p2y1-p2y0}" fill="#f8fafc" stroke="#cbd5e1"/>
  {"".join(contours)}
  {pts2}
  <text x="{(p2x0+p2x1)/2:.0f}" y="{p2y1+34}" text-anchor="middle" font-size="12" fill="#334155">CFP Max Throat Diameter d_max (µm)</text>
  <text x="502" y="{(p2y0+p2y1)/2:.0f}" text-anchor="middle" font-size="12" fill="#334155" transform="rotate(-90 502 {(p2y0+p2y1)/2:.0f})">Water Contact Angle θ (°)</text>
</svg>
"""
    with open(svg_path, "w", encoding="utf-8") as f:
        f.write(svg)


def main() -> int:
    parser = argparse.ArgumentParser(description="Brand-neutral WCA × LEP × CFP Tri-Correlation Analyzer.")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--csv")
    parser.add_argument("--B", type=float, default=None)
    parser.add_argument("--out-dir", default="./corr_out")
    args = parser.parse_args()

    samples = DEMO_SAMPLES if args.demo else (load_csv_samples(args.csv) if args.csv else None)
    if not samples:
        parser.error("Provide --demo or --csv <file>.")
    os.makedirs(args.out_dir, exist_ok=True)
    res = analyze_cohort(samples, B_override=args.B)
    json_path = os.path.join(args.out_dir, "correlation_summary.json")
    svg_path = os.path.join(args.out_dir, "correlation_report.svg")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(res, f, indent=2)
    write_svg_correlation(res, svg_path)
    print(json.dumps(res, indent=2))
    print(f"\nSaved: {json_path}\nSaved: {svg_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
