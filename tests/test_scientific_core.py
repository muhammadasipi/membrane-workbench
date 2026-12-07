#!/usr/bin/env python3
"""
Unit Tests & NDA-Guard Suite for Membrane Distillation Characterisation and Performance Virtual Workbench Skills
"""

import importlib.util
import os
import subprocess
import sys
import tempfile
import unittest


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_module(name: str, rel_path: str):
    path = os.path.join(ROOT, rel_path)
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


sfe_mod = load_module("analyze_sfe", ".agents/skills/contact-angle-sfe/scripts/analyze_sfe.py")
lep_mod = load_module("analyze_lep", ".agents/skills/liquid-entry-pressure/scripts/analyze_lep.py")
cfp_mod = load_module("analyze_porometry", ".agents/skills/capillary-flow-porometry/scripts/analyze_porometry.py")
corr_mod = load_module("analyze_correlation", ".agents/skills/membrane-tri-correlation/scripts/analyze_correlation.py")


class TestScientificCore(unittest.TestCase):
    def test_sfe_ptfe_owrk_and_monte_carlo_sd(self):
        # PTFE: Water=112°, Diiodomethane=78° -> low total SFE (~18-21 mJ/m²), minimal polar component
        res = sfe_mod.analyze_sfe(
            "owrk",
            [(sfe_mod.PROBE_LIQUIDS["water_ow"], 112.0), (sfe_mod.PROBE_LIQUIDS["diiodomethane_ow"], 78.0)],
            sds_deg=[2.0, 1.5],
            mc_trials=150,
        )
        comps = res["components_mJ_m2"]
        self.assertGreater(comps["gamma_total"], 16.0)
        self.assertLess(comps["gamma_total"], 23.0)
        self.assertLess(comps["gamma_p"], 2.0)
        self.assertIn("components_sd_mJ_m2", res)
        self.assertGreater(res["components_sd_mJ_m2"]["gamma_total"], 0.1)

    def test_sfe_wu_and_acid_base_and_zisman(self):
        res_wu = sfe_mod.analyze_sfe(
            "wu",
            [(sfe_mod.PROBE_LIQUIDS["water_wu"], 118.0), (sfe_mod.PROBE_LIQUIDS["diiodomethane_wu"], 68.0)],
        )
        self.assertGreater(res_wu["components_mJ_m2"]["gamma_total"], 18.0)

        res_ab = sfe_mod.analyze_sfe(
            "acid_base",
            [
                (sfe_mod.PROBE_LIQUIDS["water_ab"], 124.0),
                (sfe_mod.PROBE_LIQUIDS["diiodomethane_ab"], 72.0),
                (sfe_mod.PROBE_LIQUIDS["formamide_ab"], 96.0),
            ],
        )
        self.assertGreater(res_ab["det_prime"], 0.1)

        res_zis = sfe_mod.analyze_sfe(
            "zisman",
            [
                (sfe_mod.PROBE_LIQUIDS["water_ow"], 112.0),
                (sfe_mod.PROBE_LIQUIDS["formamide_kaelble"], 92.0),
                (sfe_mod.PROBE_LIQUIDS["diiodomethane_ow"], 78.0),
            ],
        )
        self.assertIsNotNone(res_zis["critical_surface_tension_mN_m"])

    def test_iapws_water_surface_tension(self):
        g20 = lep_mod.water_surface_tension_iapws(20.0)
        g80 = lep_mod.water_surface_tension_iapws(80.0)
        self.assertAlmostEqual(g20, 72.74, delta=0.15)
        self.assertAlmostEqual(g80, 62.67, delta=0.15)

    def test_lep_forward_reverse_roundtrip_and_hydrophilic(self):
        dmax = 0.45
        theta = 132.0
        gamma = 72.74
        B = 0.55
        lep = corr_mod.predict_lep_bar(dmax, theta, gamma, B)
        rev = lep_mod.reverse_estimate_cfp_window(lep, 0.0, theta, 0.0, gamma, B=B)
        self.assertAlmostEqual(rev["dmax_est_um"], dmax, delta=1e-3)
        self.assertGreater(rev["recommended_cfp_start_pore_um"], dmax)
        self.assertLess(rev["recommended_cfp_end_pore_um"], dmax)
        # Hydrophilic membrane (θ <= 90°) must give LEP = 0
        self.assertEqual(corr_mod.predict_lep_bar(0.45, 85.0, gamma, B), 0.0)

    def test_porometry_mfp_recovery_and_multi_sample_cli(self):
        with tempfile.TemporaryDirectory() as tmp:
            p1 = os.path.join(tmp, "s1.csv")
            p2 = os.path.join(tmp, "s2.csv")
            cfp_mod.generate_demo_csv(p1, mfp_um=1.0, p_start=0.25, p_end=1.45)
            cfp_mod.generate_demo_csv(p2, mfp_um=0.5, p_start=0.50, p_end=2.90)
            pr, wet, dry = cfp_mod.load_porometry_csv(p1)
            res = cfp_mod.analyze_porometry(pr, wet, dry)
            self.assertAlmostEqual(res["metrics"]["mean_flow_pore_um"], 1.0, delta=0.02)

            out_dir = os.path.join(tmp, "out")
            proc = subprocess.run(
                [sys.executable, os.path.join(ROOT, ".agents/skills/capillary-flow-porometry/scripts/analyze_porometry.py"), p1, p2, "--out-dir", out_dir],
                capture_output=True, text=True, check=True,
            )
            self.assertTrue(os.path.exists(os.path.join(out_dir, "porometry_report.svg")))
            self.assertIn("s1", proc.stdout)

    def test_tri_correlation_cohort_fit(self):
        res = corr_mod.analyze_cohort(corr_mod.DEMO_SAMPLES)
        self.assertGreater(res["parity_r_squared"], 0.98)
        self.assertGreater(res["fitted_B_factor"], 0.4)
        self.assertLess(res["fitted_B_factor"], 0.7)
        self.assertLess(res["tradeoff_perm_vs_lep_r"], -0.5)

    def test_nda_and_proprietary_guard(self):
        """Ensure zero NDA hollow-fiber procedure text or part numbers exist in tracked code/docs."""
        forbidden = ["47044", "96094", "96095", "96062", "hot glue", "upside down and wait 60", "(NDA)"]
        scan_dirs = [".agents", "workbench", "README.md", "index.html", "CITATION.cff"]
        files = []
        for entry in scan_dirs:
            full = os.path.join(ROOT, entry)
            if os.path.isfile(full):
                files.append(full)
            elif os.path.isdir(full):
                for dp, _, fns in os.walk(full):
                    for fn in fns:
                        if fn.endswith((".md", ".py", ".html", ".css", ".js", ".cff")):
                            files.append(os.path.join(dp, fn))
        for fp in files:
            with open(fp, "r", encoding="utf-8") as f:
                txt = f.read().lower()
            for term in forbidden:
                self.assertNotIn(term.lower(), txt, f"Forbidden NDA term '{term}' found in {fp}")


if __name__ == "__main__":
    unittest.main()
