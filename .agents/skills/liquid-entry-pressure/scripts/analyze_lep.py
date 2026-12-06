#!/usr/bin/env python3
"""
Liquid Entry Pressure (LEP) & Reverse Porometry Window Analyzer (Stage 2)
-------------------------------------------------------------------------
Analyzes replicate first-droplet LEP pressures (Mean ± SD, CV%), detects breakthrough
from optional stepwise pressure-vs-flux/mass CSV curves, computes IAPWS water thermal
derating (20–90 °C) and safety factors, and reverse-estimates the conservative
pore-size search window for Stage 3 Capillary Flow Porometry.

Zero external dependencies (Python stdlib only).

Usage:
  python3 analyze_lep.py --demo
  python3 analyze_lep.py --replicates 2.30 2.45 2.28 --theta-deg 126 --theta-sd 2.5 --gamma-mn 72.75
  python3 analyze_lep.py --breakthrough-csv ramp.csv --theta-deg 126 --gamma-mn 72.75
"""

import argparse
import csv
import json
import math
import sys
from typing import Dict, List, Optional, Tuple


def water_surface_tension_iapws(temp_c: float) -> float:
    tc = 647.096
    tau = max(1e-6, 1.0 - (temp_c + 273.15) / tc)
    return 235.8 * (tau ** 1.256) * (1.0 - 0.625 * tau)


def to_bar(val: float, unit: str) -> float:
    scale = {"bar": 1.0, "psi": 0.06894757, "kpa": 0.01, "mpa": 10.0}.get(unit.lower())
    if scale is None:
        raise ValueError(f"Unsupported pressure unit: {unit}")
    return val * scale


def replicate_stats(values_bar: List[float]) -> Dict:
    n = len(values_bar)
    if n == 0:
        raise ValueError("Need at least one LEP replicate value.")
    mean = sum(values_bar) / n
    sd = math.sqrt(sum((v - mean) ** 2 for v in values_bar) / (n - 1)) if n > 1 else 0.0
    cv = (100.0 * sd / mean) if mean > 0 else 0.0
    warnings = []
    if n < 3:
        warnings.append(f"Only {n} replicate(s) provided; recommend n >= 3 fresh coupons for statistical reliability.")
    if cv > 15.0:
        warnings.append(f"High replicate scatter (CV = {cv:.1f}% > 15%): inspect for localized pinholes or O-ring edge leaks.")
    return {
        "n_replicates": n,
        "values_bar": [round(v, 4) for v in values_bar],
        "mean_bar": round(mean, 4),
        "sd_bar": round(sd, 4),
        "cv_pct": round(cv, 2),
        "warnings": warnings,
    }


def detect_breakthrough_csv(path: str, unit: str = "bar") -> Tuple[float, List[Tuple[float, float]]]:
    """Detect lowest pressure where permeate flux/mass/conductivity rises persistently above baseline."""
    with open(path, "r", encoding="utf-8-sig") as f:
        sample = f.read(2048)
        f.seek(0)
        dialect = csv.Sniffer().sniff(sample, delimiters=",;\t ")
        rows = list(csv.reader(f, dialect))

    pts: List[Tuple[float, float]] = []
    for r in rows:
        if len(r) < 2:
            continue
        try:
            p = to_bar(float(r[0].strip()), unit)
            y = float(r[1].strip())
            pts.append((p, y))
        except ValueError:
            continue
    if len(pts) < 4:
        raise ValueError("Breakthrough CSV needs at least 4 numeric (pressure, signal) rows.")
    pts.sort(key=lambda t: t[0])

    # Baseline noise from first 3 points (or 25% of curve)
    base_n = max(2, min(4, len(pts) // 3))
    base_vals = [y for _, y in pts[:base_n]]
    base_mean = sum(base_vals) / len(base_vals)
    base_sd = math.sqrt(sum((v - base_mean) ** 2 for v in base_vals) / max(1, len(base_vals) - 1))
    span = max(y for _, y in pts) - base_mean
    thresh = base_mean + max(3.0 * base_sd, 0.03 * span, 1e-6)

    onset = pts[-1][0]
    for i in range(base_n, len(pts)):
        if pts[i][1] > thresh and (i + 1 >= len(pts) or pts[i + 1][1] > thresh):
            onset = pts[i][0]
            break
    return onset, pts


def reverse_estimate_cfp_window(
    lep_bar: float,
    lep_sd_bar: float,
    theta_deg: float,
    theta_sd_deg: float,
    gamma_mn_m: float,
    B: float = 0.55,
    wetting_sf: float = 0.64,
) -> Dict:
    """Estimate Stage 3 CFP pore size & pressure window from Stage 1 WCA and Stage 2 LEP."""
    if lep_bar <= 0:
        raise ValueError("Measured LEP must be > 0 bar.")
    cos_t = math.cos(math.radians(theta_deg))
    if cos_t >= 0:
        raise ValueError("Contact angle must be > 90° for hydrophobic LEP reverse estimation.")

    neg_cos = -cos_t
    d_nom = (0.04 * B * gamma_mn_m * neg_cos) / lep_bar
    d_low_b = (0.04 * 0.40 * gamma_mn_m * neg_cos) / lep_bar
    d_high_b = (0.04 * 0.65 * gamma_mn_m * neg_cos) / lep_bar

    # First-order uncertainty propagation from LEP ± SD and θ ± SD
    d_theta_rad = math.radians(theta_sd_deg)
    rel_theta = (math.sin(math.radians(theta_deg)) * d_theta_rad / neg_cos) if neg_cos > 1e-6 else 0.0
    rel_lep = (lep_sd_bar / lep_bar) if lep_bar > 0 else 0.0
    d_sd = d_nom * math.sqrt(rel_theta ** 2 + rel_lep ** 2)

    cfp_start_pore = min(500.0, round(2.0 * d_high_b, 3))
    cfp_end_pore = max(0.02, round(d_low_b / 5.0, 4))
    p_bp_est = wetting_sf / d_nom
    p_start_cfp = wetting_sf / cfp_start_pore
    p_end_cfp = wetting_sf / cfp_end_pore
    p_inlet_min = max(3.0, p_end_cfp + 1.0)

    return {
        "assumed_B": B,
        "dmax_est_um": round(d_nom, 4),
        "dmax_est_sd_um": round(d_sd, 4),
        "dmax_range_B040_065_um": [round(d_low_b, 4), round(d_high_b, 4)],
        "recommended_cfp_start_pore_um": cfp_start_pore,
        "recommended_cfp_end_pore_um": cfp_end_pore,
        "expected_wetting_bp_bar": round(p_bp_est, 3),
        "cfp_pressure_window_bar": [round(p_start_cfp, 3), round(p_end_cfp, 3)],
        "recommended_min_inlet_bar": round(p_inlet_min, 2),
    }


def analyze_lep_stage(
    replicates_bar: List[float],
    theta_deg: float,
    theta_sd_deg: float = 0.0,
    gamma_mn_m: float = 72.74,
    temp_c: float = 20.0,
    B: float = 0.55,
    op_dp_bar: float = 1.0,
    wetting_sf: float = 0.64,
) -> Dict:
    rep = replicate_stats(replicates_bar)
    lep_mean = rep["mean_bar"]
    lep_sd = rep["sd_bar"]
    safety_factor = lep_mean / max(op_dp_bar, 1e-6)

    # Temperature derating from 20 °C reference using IAPWS pure water surface tension ratio
    g_ref = water_surface_tension_iapws(temp_c)
    thermal_sweep = []
    for t in (20, 40, 60, 80):
        gt = water_surface_tension_iapws(t)
        lep_t = lep_mean * (gt / g_ref)
        thermal_sweep.append({
            "temp_C": t,
            "gamma_water_mN_m": round(gt, 2),
            "scaled_LEP_bar": round(lep_t, 3),
            "safety_factor": round(lep_t / max(op_dp_bar, 1e-6), 2),
        })

    rev = reverse_estimate_cfp_window(
        lep_bar=lep_mean,
        lep_sd_bar=lep_sd,
        theta_deg=theta_deg,
        theta_sd_deg=theta_sd_deg,
        gamma_mn_m=gamma_mn_m,
        B=B,
        wetting_sf=wetting_sf,
    )

    warnings = list(rep["warnings"])
    if safety_factor < 1.5:
        warnings.append(f"Low wetting safety factor ({safety_factor:.2f}x < 1.5x vs {op_dp_bar} bar ΔP): risk of pore wetting.")

    return {
        "stage": "2_liquid_entry_pressure",
        "replicates": rep,
        "operating_conditions": {
            "theta_deg": theta_deg,
            "theta_sd_deg": theta_sd_deg,
            "gamma_mN_m": gamma_mn_m,
            "temp_C": temp_c,
            "operating_dp_bar": op_dp_bar,
            "safety_factor": round(safety_factor, 2),
        },
        "thermal_derating": thermal_sweep,
        "reverse_cfp_estimate": rev,
        "warnings": warnings,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Stage 2 LEP Replicate & Reverse CFP Window Analyzer.")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--replicates", nargs="+", type=float, help="First-droplet LEP replicates")
    parser.add_argument("--unit", default="bar", choices=["bar", "psi", "kpa", "mpa"])
    parser.add_argument("--breakthrough-csv", help="Optional CSV (pressure, flux_or_mass) for onset detection")
    parser.add_argument("--theta-deg", type=float, default=124.0)
    parser.add_argument("--theta-sd", type=float, default=2.0)
    parser.add_argument("--gamma-mn", type=float, default=None)
    parser.add_argument("--temp-c", type=float, default=20.0)
    parser.add_argument("--B", type=float, default=0.55)
    parser.add_argument("--op-dp", type=float, default=1.0)
    parser.add_argument("--wetting-sf", type=float, default=0.64)
    args = parser.parse_args()

    gamma = args.gamma_mn if args.gamma_mn is not None else water_surface_tension_iapws(args.temp_c)

    if args.demo:
        res = analyze_lep_stage(
            replicates_bar=[2.25, 2.38, 2.31],
            theta_deg=124.0,
            theta_sd_deg=2.0,
            gamma_mn_m=72.74,
            temp_c=20.0,
            B=0.55,
            op_dp_bar=1.0,
        )
        print(json.dumps(res, indent=2))
        return 0

    reps_bar: List[float] = []
    if args.replicates:
        reps_bar = [to_bar(v, args.unit) for v in args.replicates]
    elif args.breakthrough_csv:
        onset, _ = detect_breakthrough_csv(args.breakthrough_csv, unit=args.unit)
        reps_bar = [onset]
    else:
        parser.error("Provide --replicates ..., --breakthrough-csv ..., or --demo.")

    res = analyze_lep_stage(
        replicates_bar=reps_bar,
        theta_deg=args.theta_deg,
        theta_sd_deg=args.theta_sd,
        gamma_mn_m=gamma,
        temp_c=args.temp_c,
        B=args.B,
        op_dp_bar=args.op_dp,
        wetting_sf=args.wetting_sf,
    )
    print(json.dumps(res, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
