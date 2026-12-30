# `telluris-clm`

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25755474.svg)](https://doi.org/10.5281/zenodo.25755474)

Python statistical, conformal certification, and reactive transport companion package (`import telluris`) for **Telluris CLM v4.1.1**.

## Installation
```bash
pip install telluris-clm
```

## Features
- **Left-Censored Tobit Log-Likelihood (`telluris.tobit`):** Exact normal PDF/CDF left-censored likelihood matching TypeScript, R, and Rust (`telluris_wasm`) parity vectors.
- **Finite-Sample Split-Conformal Bounds (`telluris.conformal`):** Distribution-free quantile calibration under left-censoring and heavy-tailed shocks.
- **2D Nonlinear Freundlich Reactive Transport (`telluris.reactive_transport`):** Advection–dispersion–retardation PDE solver with Permeable Reactive Barrier (PRB) attenuation.

## Quickstart
```python
from telluris.tobit import tobit_log_likelihood
from telluris.conformal import finite_sample_conformal_quantile

ll = tobit_log_likelihood([1.5, 0.5, 2.1, 0.5, 1.8], [False, True, False, True, False], 1.2, 0.65)
q = finite_sample_conformal_quantile([0.4, 0.8, 1.1, 1.5, 2.0, 2.4, 3.1, 4.5, 6.2, 9.8], alpha=0.10)
```

## Links
- **Live Web Workbench:** https://azontoghost.github.io/telluris-clm/
- **Repository:** https://github.com/azontoghost/telluris-clm
- **Zenodo Archive (v4.1.1 DOI):** https://doi.org/10.5281/zenodo.25755474
- **Rust Crate (`telluris_wasm`):** https://crates.io/crates/telluris_wasm

## License
Licensed under **Apache-2.0**.  
`Copyright (c) 2026 El99Link Research and Technologies LTD, Kumasi, Ghana` (Principal Investigator: Dr. Samuel Asumadu Sarkodie, ORCID `0000-0001-5035-5983`).
