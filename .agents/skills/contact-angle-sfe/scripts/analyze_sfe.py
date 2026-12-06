#!/usr/bin/env python3
"""
Contact Angle & Surface Free Energy (WCA / SFE) Analyzer (Brand-Neutral)
------------------------------------------------------------------------
Implements 6 SFE theories with exact active-set non-negative least squares (NNLS),
standardized matrix conditioning (det'), fitting Residual (mJ/m²), and deterministic
Monte Carlo uncertainty propagation from contact angle ± SD inputs.

Zero external dependencies (Python stdlib only).

Usage:
  python3 analyze_sfe.py --demo
  python3 analyze_sfe.py --theory owrk --pair water_ow:126.0:2.5 --pair diiodomethane_ow:74.0:1.8
  python3 analyze_sfe.py --sliding --volume-ul 20 --density 0.998 --alpha-deg 28 --radius-mm 2.1 --theta-a 130 --theta-r 108
"""

import argparse
import itertools
import json
import math
import random
import sys
from typing import Dict, List, Optional, Tuple


PROBE_LIQUIDS: Dict[str, Dict] = {
    # 2-component (d, p / d, h)
    "water_ow": {"name": "Water (Owens-Wendt / Kaelble)", "mode": "2c", "g1": 21.8, "g2": 51.0, "total": 72.8},
    "water_wu": {"name": "Water (Wu 1971)", "mode": "2c", "g1": 22.1, "g2": 50.7, "total": 72.8},
    "diiodomethane_ow": {"name": "Diiodomethane (Owens-Wendt)", "mode": "2c", "g1": 49.5, "g2": 1.3, "total": 50.8},
    "diiodomethane_kaelble": {"name": "Diiodomethane (Kaelble)", "mode": "2c", "g1": 48.5, "g2": 2.3, "total": 50.8},
    "diiodomethane_wu": {"name": "Diiodomethane (Wu 1971)", "mode": "2c", "g1": 44.1, "g2": 6.7, "total": 50.8},
    "formamide_kaelble": {"name": "Formamide (Kaelble)", "mode": "2c", "g1": 39.5, "g2": 18.7, "total": 58.2},
    "ethylene_glycol_mw": {"name": "Ethylene Glycol (Mantel-Wightman)", "mode": "2c", "g1": 29.0, "g2": 19.0, "total": 48.0},
    "glycerol_kaelble": {"name": "Glycerol (Kaelble)", "mode": "2c", "g1": 37.0, "g2": 26.4, "total": 63.4},
    "bromonaphthalene_mw": {"name": "1-Bromonaphthalene (M&W)", "mode": "2c", "g1": 44.6, "g2": 0.0, "total": 44.6},
    "hexadecane_kh": {"name": "n-Hexadecane (Kitazaki-Hata)", "mode": "2c", "g1": 27.6, "g2": 0.0, "total": 27.6},
    # 3-component Kitazaki-Hata (d, p, h)
    "water_kh": {"name": "Water (Kitazaki-Hata)", "mode": "kh", "g1": 29.1, "g2": 1.3, "g3": 42.4, "total": 72.8},
    "diiodomethane_kh": {"name": "Diiodomethane (Kitazaki-Hata)", "mode": "kh", "g1": 46.8, "g2": 4.0, "g3": 0.0, "total": 50.8},
    "formamide_kh": {"name": "Formamide (Kitazaki-Hata)", "mode": "kh", "g1": 35.1, "g2": 1.6, "g3": 21.5, "total": 58.2},
    "ethylene_glycol_kh": {"name": "Ethylene Glycol (Kitazaki-Hata)", "mode": "kh", "g1": 30.1, "g2": 0.0, "g3": 17.6, "total": 47.7},
    "glycerol_kh": {"name": "Glycerol (Kitazaki-Hata)", "mode": "kh", "g1": 37.4, "g2": 0.2, "g3": 25.8, "total": 63.4},
    "bromonaphthalene_kh": {"name": "1-Bromonaphthalene (Kitazaki-Hata)", "mode": "kh", "g1": 44.4, "g2": 0.2, "g3": 0.0, "total": 44.6},
    "hexadecane_kh3": {"name": "n-Hexadecane (Kitazaki-Hata)", "mode": "kh", "g1": 27.6, "g2": 0.0, "g3": 0.0, "total": 27.6},
    # 3-component Acid-Base (LW, +, -)
    "water_ab": {"name": "Water (vOCG standard)", "mode": "ab", "g1": 21.8, "g2": 25.5, "g3": 25.5, "total": 72.8},
    "diiodomethane_ab": {"name": "Diiodomethane (vOCG)", "mode": "ab", "g1": 50.8, "g2": 0.0, "g3": 0.0, "total": 50.8},
    "bromonaphthalene_ab": {"name": "1-Bromonaphthalene (vOCG)", "mode": "ab", "g1": 43.5, "g2": 0.0, "g3": 0.0, "total": 44.4},
    "formamide_ab": {"name": "Formamide (vOCG)", "mode": "ab", "g1": 39.0, "g2": 2.3, "g3": 39.6, "total": 58.0},
    "ethylene_glycol_ab": {"name": "Ethylene Glycol (vOCG)", "mode": "ab", "g1": 29.0, "g2": 1.9, "g3": 47.0, "total": 48.0},
    "glycerol_ab": {"name": "Glycerol (vOCG)", "mode": "ab", "g1": 34.0, "g2": 3.9, "g3": 57.4, "total": 64.0},
}


def solve_linear(A: List[List[float]], b: List[float]) -> Optional[List[float]]:
    k = len(b)
    if k == 0:
        return []
    M = [row[:] + [b[i]] for i, row in enumerate(A)]
    for col in range(k):
        piv = max(range(col, k), key=lambda r: abs(M[r][col]))
        if abs(M[piv][col]) < 1e-12:
            return None
        M[col], M[piv] = M[piv], M[col]
        div = M[col][col]
        for j in range(col, k + 1):
            M[col][j] /= div
        for r in range(k):
            if r != col:
                f = M[r][col]
                for j in range(col, k + 1):
                    M[r][j] -= f * M[col][j]
    return [M[i][k] for i in range(k)]


def nnls_small(A: List[List[float]], b: List[float]) -> Tuple[List[float], float]:
    m, n = len(A), len(A[0])
    best_x = [0.0] * n
    best_err = sum(bi * bi for bi in b)
    for r in range(1, n + 1):
        for cols in itertools.combinations(range(n), r):
            ATA = [[0.0] * r for _ in range(r)]
            ATb = [0.0] * r
            for i in range(m):
                for p, cp in enumerate(cols):
                    ATb[p] += A[i][cp] * b[i]
                    for q, cq in enumerate(cols):
                        ATA[p][q] += A[i][cp] * A[i][cq]
            sol = solve_linear(ATA, ATb)
            if sol is None or any(v < -1e-12 for v in sol):
                continue
            cand = [0.0] * n
            for p, cp in enumerate(cols):
                cand[cp] = max(0.0, sol[p])
            err = sum((sum(A[i][j] * cand[j] for j in range(n)) - b[i]) ** 2 for i in range(m))
            if err < best_err - 1e-12:
                best_err = err
                best_x = cand
    resid = math.sqrt(best_err / m) * 2.0
    return best_x, resid


def standardized_det(A: List[List[float]]) -> float:
    m, n = len(A), len(A[0])
    R = []
    for row in A:
        norm = math.sqrt(sum(v * v for v in row))
        if norm < 1e-12:
            return 0.0
        R.append([v / norm for v in row])
    G = [[sum(R[i][p] * R[i][q] for i in range(m)) for q in range(n)] for p in range(n)]
    if n == 2:
        det_g = max(0.0, G[0][0] * G[1][1] - G[0][1] * G[1][0])
    else:
        det_g = max(
            0.0,
            G[0][0] * (G[1][1] * G[2][2] - G[1][2] * G[2][1])
            - G[0][1] * (G[1][0] * G[2][2] - G[1][2] * G[2][0])
            + G[0][2] * (G[1][0] * G[2][1] - G[1][1] * G[2][0]),
        )
    return min(1.0, math.sqrt(det_g) / ((m / n) ** (n / 2.0)))


def solve_wu(liq1: Dict, theta1: float, liq2: Dict, theta2: float) -> Dict:
    warnings = []
    def in_l1(l): return (16.0 <= l["g1"] <= 36.0) and (38.0 <= l["g2"] <= 58.0)
    def in_l2(l): return (36.0 <= l["g1"] <= 100.0) and (0.0 <= l["g2"] <= 12.0)
    if not ((in_l1(liq1) and in_l2(liq2)) or (in_l1(liq2) and in_l2(liq1))):
        warnings.append(
            "Wu liquid-range warning: pair one polar liquid (16<=γd<=36, 38<=γp<=58, e.g. Water) "
            "with one dispersive liquid (36<=γd<=100, 0<=γp<=12, e.g. Diiodomethane)."
        )
    b1 = 0.25 * liq1["total"] * (1.0 + math.cos(math.radians(theta1)))
    b2 = 0.25 * liq2["total"] * (1.0 + math.cos(math.radians(theta2)))

    def loss(gd: float, gp: float) -> float:
        f1 = (gd * liq1["g1"] / (gd + liq1["g1"]) if (gd + liq1["g1"]) > 0 else 0.0) + (
            gp * liq1["g2"] / (gp + liq1["g2"]) if (gp + liq1["g2"]) > 0 else 0.0
        )
        f2 = (gd * liq2["g1"] / (gd + liq2["g1"]) if (gd + liq2["g1"]) > 0 else 0.0) + (
            gp * liq2["g2"] / (gp + liq2["g2"]) if (gp + liq2["g2"]) > 0 else 0.0
        )
        return (f1 - b1) ** 2 + (f2 - b2) ** 2

    best_gd, best_gp = 20.0, 5.0
    best_l = loss(best_gd, best_gp)
    for gd in range(0, 121, 2):
        for gp in range(0, 121, 2):
            v = loss(float(gd), float(gp))
            if v < best_l:
                best_l, best_gd, best_gp = v, float(gd), float(gp)

    step = 2.0
    for _ in range(32):
        improved = False
        for dgd in (-step, 0.0, step):
            for dgp in (-step, 0.0, step):
                ngd, ngp = max(0.0, best_gd + dgd), max(0.0, best_gp + dgp)
                v = loss(ngd, ngp)
                if v < best_l:
                    best_l, best_gd, best_gp, improved = v, ngd, ngp, True
        if not improved:
            step *= 0.5
            if step < 1e-6:
                break

    return {
        "theory": "wu",
        "components_mJ_m2": {"gamma_d": round(best_gd, 3), "gamma_p": round(best_gp, 3), "gamma_total": round(best_gd + best_gp, 3)},
        "det_prime": None,
        "residual_mJ_m2": round(math.sqrt(best_l / 2.0) * 4.0, 4),
        "warnings": warnings,
    }


def _analyze_sfe_point(theory: str, measurements: List[Tuple[Dict, float]]) -> Dict:
    theory = theory.lower()
    warnings: List[str] = []
    if theory in ("owrk", "kaelble", "owens_wendt"):
        if len(measurements) < 2:
            raise ValueError(f"{theory} requires at least 2 probe liquids.")
        A = [[math.sqrt(max(0.0, liq["g1"])), math.sqrt(max(0.0, liq["g2"]))] for liq, _ in measurements]
        b = [0.5 * liq["total"] * (1.0 + math.cos(math.radians(th))) for liq, th in measurements]
        det_p = standardized_det(A)
        x, resid = nnls_small(A, b)
        gd, gp = x[0] ** 2, x[1] ** 2
        if det_p <= 0.1:
            warnings.append(f"Low det' ({det_p:.3f}): pair one polar liquid with one dispersive liquid.")
        key2 = "gamma_h" if theory == "owens_wendt" else "gamma_p"
        return {
            "theory": theory,
            "components_mJ_m2": {"gamma_d": round(gd, 3), key2: round(gp, 3), "gamma_total": round(gd + gp, 3)},
            "det_prime": round(det_p, 4),
            "residual_mJ_m2": round(resid, 4),
            "warnings": warnings,
        }
    if theory == "wu":
        if len(measurements) != 2:
            raise ValueError("Wu theory expects exactly 2 probe liquids.")
        return solve_wu(measurements[0][0], measurements[0][1], measurements[1][0], measurements[1][1])
    if theory == "kitazaki_hata":
        if len(measurements) < 3:
            raise ValueError("Kitazaki-Hata requires at least 3 probe liquids.")
        A = [[math.sqrt(max(0.0, liq["g1"])), math.sqrt(max(0.0, liq["g2"])), math.sqrt(max(0.0, liq.get("g3", 0.0)))] for liq, _ in measurements]
        b = [0.5 * liq["total"] * (1.0 + math.cos(math.radians(th))) for liq, th in measurements]
        det_p = standardized_det(A)
        if det_p <= 0.05:
            warnings.append(f"Ill-conditioned 3-component matrix (det' = {det_p:.4f} <= 0.05); choose chemically distinct probe liquids.")
        x, resid = nnls_small(A, b)
        gd, gp, gh = x[0] ** 2, x[1] ** 2, x[2] ** 2
        return {
            "theory": "kitazaki_hata",
            "components_mJ_m2": {"gamma_d": round(gd, 3), "gamma_p": round(gp, 3), "gamma_h": round(gh, 3), "gamma_total": round(gd + gp + gh, 3)},
            "det_prime": round(det_p, 4),
            "residual_mJ_m2": round(resid, 4),
            "warnings": warnings,
        }
    if theory == "acid_base":
        if len(measurements) < 3:
            raise ValueError("Acid-Base (vOCG) requires at least 3 probe liquids.")
        A = [[math.sqrt(max(0.0, liq["g1"])), math.sqrt(max(0.0, liq.get("g3", 0.0))), math.sqrt(max(0.0, liq["g2"]))] for liq, _ in measurements]
        b = [0.5 * liq["total"] * (1.0 + math.cos(math.radians(th))) for liq, th in measurements]
        det_p = standardized_det(A)
        if det_p <= 0.05:
            warnings.append(f"Ill-conditioned Acid-Base matrix (det' = {det_p:.4f} <= 0.05); pair 1 apolar + 2 complementary polar liquids.")
        x, resid = nnls_small(A, b)
        glw, g_plus, g_minus = x[0] ** 2, x[1] ** 2, x[2] ** 2
        g_ab = 2.0 * math.sqrt(g_plus * g_minus)
        return {
            "theory": "acid_base",
            "components_mJ_m2": {
                "gamma_LW": round(glw, 3),
                "gamma_plus_acid": round(g_plus, 3),
                "gamma_minus_base": round(g_minus, 3),
                "gamma_AB": round(g_ab, 3),
                "gamma_total": round(glw + g_ab, 3),
            },
            "det_prime": round(det_p, 4),
            "residual_mJ_m2": round(resid, 4),
            "warnings": warnings,
        }
    if theory == "zisman":
        if len(measurements) < 2:
            raise ValueError("Zisman plot requires at least 2 probe liquids.")
        xs = [liq["total"] for liq, _ in measurements]
        ys = [math.cos(math.radians(th)) for _, th in measurements]
        n = len(xs)
        mx, my = sum(xs) / n, sum(ys) / n
        sxx = sum((x - mx) ** 2 for x in xs)
        sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
        if abs(sxx) < 1e-12:
            raise ValueError("Probe liquids have identical total surface tensions.")
        slope = sxy / sxx
        intercept = my - slope * mx
        gamma_c = (1.0 - intercept) / slope if abs(slope) > 1e-12 else None
        ss_tot = sum((y - my) ** 2 for y in ys)
        ss_res = sum((y - (slope * x + intercept)) ** 2 for x, y in zip(xs, ys))
        r2 = 1.0 - ss_res / ss_tot if ss_tot > 1e-12 else 1.0
        return {
            "theory": "zisman",
            "critical_surface_tension_mN_m": round(gamma_c, 3) if gamma_c is not None else None,
            "slope": round(slope, 6),
            "intercept": round(intercept, 4),
            "r_squared": round(r2, 4),
            "warnings": warnings,
        }
    raise ValueError(f"Unknown theory: {theory}")


def analyze_sfe(
    theory: str,
    measurements: List[Tuple[Dict, float]],
    sds_deg: Optional[List[float]] = None,
    mc_trials: int = 200,
) -> Dict:
    """Compute SFE plus optional Monte Carlo uncertainty propagation from contact-angle ± SD."""
    base = _analyze_sfe_point(theory, measurements)
    if sds_deg and any(sd > 0 for sd in sds_deg) and "components_mJ_m2" in base:
        rng = random.Random(42)
        keys = list(base["components_mJ_m2"].keys())
        samples: Dict[str, List[float]] = {k: [] for k in keys}
        trials = min(mc_trials, 60) if theory.lower() == "wu" else mc_trials
        for _ in range(trials):
            pert = []
            for (liq, th), sd in zip(measurements, sds_deg):
                th_p = min(179.9, max(0.1, rng.gauss(th, sd))) if sd > 0 else th
                pert.append((liq, th_p))
            res_p = _analyze_sfe_point(theory, pert)
            for k in keys:
                samples[k].append(res_p["components_mJ_m2"][k])
        sd_out = {}
        for k in keys:
            vals = samples[k]
            mu = sum(vals) / len(vals)
            var = sum((v - mu) ** 2 for v in vals) / max(1, len(vals) - 1)
            sd_out[k] = round(math.sqrt(var), 3)
        base["components_sd_mJ_m2"] = sd_out
    return base


def sliding_analysis(volume_ul: float, density_g_cm3: float, alpha_deg: float, radius_mm: float,
                     theta_a: Optional[float] = None, theta_r: Optional[float] = None) -> Dict:
    mass_kg = (volume_ul * 1e-9) * (density_g_cm3 * 1000.0)
    e_n_m = (mass_kg * 9.80665 * math.sin(math.radians(alpha_deg))) / (2.0 * math.pi * radius_mm * 1e-3)
    out = {
        "droplet_mass_mg": round(mass_kg * 1e6, 4),
        "sliding_angle_deg": alpha_deg,
        "adhesive_energy_mJ_m2": round(e_n_m * 1000.0, 4),
    }
    if theta_a is not None and theta_r is not None:
        out["hysteresis_deg"] = round(theta_a - theta_r, 3)
    return out


def main() -> int:
    parser = argparse.ArgumentParser(description="Brand-neutral WCA & Surface Free Energy Analyzer.")
    parser.add_argument("--demo", action="store_true")
    parser.add_argument("--list-liquids", action="store_true")
    parser.add_argument("--theory", default="owrk", choices=["owrk", "kaelble", "owens_wendt", "wu", "kitazaki_hata", "acid_base", "zisman"])
    parser.add_argument("--pair", action="append", default=[], help="<liquid_id>:<theta_deg>[:<sd_deg>]")
    parser.add_argument("--sliding", action="store_true")
    parser.add_argument("--volume-ul", type=float, default=20.0)
    parser.add_argument("--density", type=float, default=0.998)
    parser.add_argument("--alpha-deg", type=float, default=25.0)
    parser.add_argument("--radius-mm", type=float, default=2.0)
    parser.add_argument("--theta-a", type=float, default=None)
    parser.add_argument("--theta-r", type=float, default=None)
    parser.add_argument("--sessile-half", nargs=2, type=float, metavar=("H_MM", "R_MM"))
    args = parser.parse_args()

    if args.list_liquids:
        for k, v in PROBE_LIQUIDS.items():
            print(f"{k:22s} | {v['mode']:3s} | total={v['total']:5.1f} | {v['name']}")
        return 0
    if args.sessile_half:
        h, r = args.sessile_half
        print(json.dumps({"method": "theta/2", "height_mm": h, "radius_mm": r, "contact_angle_deg": round(math.degrees(2.0 * math.atan2(h, r)), 3)}, indent=2))
        return 0
    if args.sliding:
        print(json.dumps(sliding_analysis(args.volume_ul, args.density, args.alpha_deg, args.radius_mm, args.theta_a, args.theta_r), indent=2))
        return 0
    if args.demo:
        print(json.dumps({
            "sample": "Demo Hydrophobic PVDF Membrane (Water=124±2°, Diiodomethane=72±1.5°, Formamide=96±2°)",
            "owrk": analyze_sfe("owrk", [(PROBE_LIQUIDS["water_ow"], 124.0), (PROBE_LIQUIDS["diiodomethane_ow"], 72.0)], [2.0, 1.5]),
            "wu": analyze_sfe("wu", [(PROBE_LIQUIDS["water_wu"], 124.0), (PROBE_LIQUIDS["diiodomethane_wu"], 72.0)], [2.0, 1.5]),
            "acid_base": analyze_sfe("acid_base", [(PROBE_LIQUIDS["water_ab"], 124.0), (PROBE_LIQUIDS["diiodomethane_ab"], 72.0), (PROBE_LIQUIDS["formamide_ab"], 96.0)], [2.0, 1.5, 2.0]),
            "sliding_demo": sliding_analysis(20.0, 0.998, 28.5, 2.1, 130.0, 108.0),
        }, indent=2))
        return 0
    if not args.pair:
        parser.error("Provide --pair <liquid_id>:<theta_deg>[:<sd_deg>] or --demo.")

    meas, sds = [], []
    for p in args.pair:
        parts = p.split(":")
        if len(parts) < 2 or parts[0] not in PROBE_LIQUIDS:
            parser.error(f"Invalid --pair '{p}'. Run --list-liquids to view valid IDs.")
        meas.append((PROBE_LIQUIDS[parts[0]], float(parts[1])))
        sds.append(float(parts[2]) if len(parts) >= 3 else 0.0)
    print(json.dumps(analyze_sfe(args.theory, meas, sds), indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
