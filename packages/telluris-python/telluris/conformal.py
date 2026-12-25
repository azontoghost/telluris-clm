import math
from typing import Sequence


def finite_sample_conformal_quantile(scores: Sequence[float], alpha: float) -> float:
    """Compute the finite-sample split-conformal quantile at miscoverage level alpha."""
    if not scores:
        raise ValueError("scores must be non-empty")
    ordered = sorted(scores)
    n = len(ordered)
    rank = min(n, max(1, math.ceil((n + 1) * (1.0 - alpha))))
    return float(ordered[rank - 1])
