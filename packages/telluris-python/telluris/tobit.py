import math
from typing import Sequence


def _normal_pdf(z: float) -> float:
    return math.exp(-0.5 * z * z) / math.sqrt(2.0 * math.pi)


def _normal_cdf(z: float) -> float:
    return 0.5 * (1.0 + math.erf(z / math.sqrt(2.0)))


def tobit_log_likelihood(
    obs: Sequence[float],
    censored: Sequence[bool],
    mu: float,
    sigma: float,
) -> float:
    """Exact left-censored Tobit log-likelihood."""
    if sigma <= 1e-4:
        return -1e12
    ll = 0.0
    for y, cens in zip(obs, censored):
        z = (y - mu) / sigma
        if cens:
            ll += math.log(max(1e-12, _normal_cdf(z)))
        else:
            ll += math.log(max(1e-12, _normal_pdf(z) / sigma))
    return ll
