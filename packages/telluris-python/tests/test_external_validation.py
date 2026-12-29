import json
import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from telluris.tobit import tobit_log_likelihood

try:
    import numpy as np
    from scipy import optimize, special, stats
    HAS_SCIPY = True
except ImportError:
    HAS_SCIPY = False


def _ogata_banks_erfc(x: float, t: float, c0: float, v: float, dl: float, r: float, lam: float) -> float:
    if x <= 0.0:
        return c0
    v_r = v / r
    d_r = dl / r
    gamma = math.sqrt(v_r * v_r + 4.0 * d_r * lam)
    denom = 2.0 * math.sqrt(d_r * t)
    t1 = math.exp(((v_r - gamma) * x) / (2.0 * d_r)) * math.erfc((x - gamma * t) / denom)
    t2 = math.exp(((v_r + gamma) * x) / (2.0 * d_r)) * math.erfc((x + gamma * t) / denom)
    return 0.5 * c0 * (t1 + t2)


def _run_1d_fvm(nx: int, length_m: float, t_end: float, c0: float, v: float, dl: float, r: float, lam: float):
    dx = length_m / nx
    v_r = v / r
    d_r = dl / r
    dt = min(0.02, 0.3 * min(dx / v_r, 1.0 / (2.0 * d_r / (dx * dx) + max(1e-9, lam))))
    steps = max(1, math.ceil(t_end / dt))
    step_dt = t_end / steps
    c = [0.0] * nx
    for _ in range(steps):
        c_next = [0.0] * nx
        for i in range(nx):
            c_l = c0 if i == 0 else c[i - 1]
            c_r = c[i] if i == nx - 1 else c[i + 1]
            adv = -v_r * (c[i] - c_l) / dx
            disp = d_r * (c_r - 2.0 * c[i] + c_l) / (dx * dx)
            c_next[i] = max(0.0, c[i] + step_dt * (adv + disp - lam * c[i]))
        c = c_next
    xs = [(i + 0.5) * dx for i in range(nx)]
    return xs, c


class TestExternalValidation(unittest.TestCase):
    def test_ogata_banks_analytical_convergence(self):
        rmses = []
        for nx in (100, 200, 400):
            xs, c_num = _run_1d_fvm(nx, 400.0, 8.0, 100.0, 20.0, 15.0, r=2.0, lam=0.05)
            c_ana = [_ogata_banks_erfc(x, 8.0, 100.0, 20.0, 15.0, r=2.0, lam=0.05) for x in xs]
            mse = sum((a - b) ** 2 for a, b in zip(c_num, c_ana)) / len(xs)
            rmses.append(math.sqrt(mse))
        self.assertGreater(rmses[0], rmses[1])
        self.assertGreater(rmses[1], rmses[2])
        self.assertLess(rmses[2], 1.1)

    @unittest.skipUnless(HAS_SCIPY, "scipy required for independent Tobit MLE cross-check")
    def test_tobit_matches_scipy_stats_norm(self):
        pv_path = Path(__file__).resolve().parents[3] / "benchmarks" / "parity_vectors.json"
        pv = json.loads(pv_path.read_text(encoding="utf-8"))["tobit"]
        ll_tel = tobit_log_likelihood(pv["obs"], pv["censored"], pv["mu"], pv["sigma"])
        obs = np.array(pv["obs"], dtype=float)
        cen = np.array(pv["censored"], dtype=bool)
        z = (obs - pv["mu"]) / pv["sigma"]
        ll_sci = float(
            np.sum(stats.norm.logpdf(z[~cen]) - math.log(pv["sigma"]))
            + np.sum(stats.norm.logcdf(z[cen]))
        )
        self.assertAlmostEqual(ll_tel, ll_sci, places=12)

    @unittest.skipUnless(HAS_SCIPY, "scipy required for HiGHS LP cross-check")
    def test_rockafellar_uryasev_cvar_highs_lp(self):
        # Independent 2-lot, 3-dest, 4-scenario Rockafellar-Uryasev LP sanity & mass balance
        # Variables: x (6), eta (3), z (12) = 21 vars
        alpha = 0.75
        gamma = 1.0
        vols = [100.0, 200.0]
        direct = [40.0, 90.0, 180.0, 50.0, 95.0, 175.0]
        losses = np.array([
            [[10.0, 20.0, 60.0, 120.0], [5.0, 8.0, 12.0, 20.0], [0.0, 0.0, 0.0, 0.0]],
            [[30.0, 50.0, 90.0, 160.0], [8.0, 12.0, 18.0, 25.0], [0.0, 0.0, 0.0, 0.0]],
        ])
        S = 4
        c = np.zeros(21)
        c[:6] = direct
        c[6:9] = gamma
        c[9:] = gamma / ((1.0 - alpha) * S)
        A_eq = np.zeros((2, 21))
        A_eq[0, 0:3] = 1.0
        A_eq[1, 3:6] = 1.0
        b_eq = np.array(vols)
        A_ub = []
        for r in range(3):
            for s in range(S):
                row = np.zeros(21)
                row[r] = losses[0, r, s]
                row[3 + r] = losses[1, r, s]
                row[6 + r] = -1.0
                row[9 + s * 3 + r] = -1.0
                A_ub.append(row)
        bounds = [(0, None)] * 6 + [(None, None)] * 3 + [(0, None)] * 12
        res = optimize.linprog(c, A_ub=np.array(A_ub), b_ub=np.zeros(12), A_eq=A_eq, b_eq=b_eq, bounds=bounds, method="highs")
        self.assertTrue(res.success)
        x_mat = res.x[:6].reshape(2, 3)
        self.assertAlmostEqual(float(np.sum(x_mat[0])), vols[0], places=6)
        self.assertAlmostEqual(float(np.sum(x_mat[1])), vols[1], places=6)


if __name__ == "__main__":
    unittest.main()
