import json
import pathlib
import sys
import unittest

PKG_ROOT = pathlib.Path(__file__).resolve().parents[1]
REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]
sys.path.insert(0, str(PKG_ROOT))

from telluris import (  # noqa: E402
    finite_sample_conformal_quantile,
    run_reactive_transport_pde,
    tobit_log_likelihood,
)


class TellurisParityTests(unittest.TestCase):
    def setUp(self) -> None:
        parity_path = REPO_ROOT / "benchmarks" / "parity_vectors.json"
        self.parity = json.loads(parity_path.read_text(encoding="utf-8"))

    def test_conformal_quantile_parity(self) -> None:
        cfg = self.parity["conformal"]
        q = finite_sample_conformal_quantile(cfg["scores"], cfg["alpha"])
        self.assertAlmostEqual(q, cfg["expectedQuantile"], places=8)

    def test_tobit_loglik_parity(self) -> None:
        cfg = self.parity["tobit"]
        ll = tobit_log_likelihood(cfg["obs"], cfg["censored"], cfg["mu"], cfg["sigma"])
        self.assertAlmostEqual(ll, cfg["expectedLogLik"], places=6)

    def test_reactive_transport_prb_attenuation(self) -> None:
        cfg = self.parity["reactiveTransport"]
        no_prb = run_reactive_transport_pde(
            nx=cfg["nx"],
            ny=cfg["ny"],
            velocity_m_yr=cfg["velocityMYr"],
            dispersion_long=cfg["dispersionLong"],
            dispersion_trans=cfg["dispersionTrans"],
            freundlich_kf=cfg["freundlichKf"],
            freundlich_n=cfg["freundlichN"],
            prb_rate_yr=0.0,
            years=cfg["years"],
        )
        with_prb = run_reactive_transport_pde(
            nx=cfg["nx"],
            ny=cfg["ny"],
            velocity_m_yr=cfg["velocityMYr"],
            dispersion_long=cfg["dispersionLong"],
            dispersion_trans=cfg["dispersionTrans"],
            freundlich_kf=cfg["freundlichKf"],
            freundlich_n=cfg["freundlichN"],
            prb_rate_yr=cfg["prbRateYr"],
            years=cfg["years"],
        )
        self.assertLess(with_prb["total_mass"], no_prb["total_mass"])
        self.assertGreater(with_prb["prb_mass_degraded"], 0.0)


if __name__ == "__main__":
    unittest.main()
