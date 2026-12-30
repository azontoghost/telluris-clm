# Telluris CLM v4.1.1

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25755474.svg)](https://doi.org/10.5281/zenodo.25755474)
[![Concept DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25755473.svg)](https://doi.org/10.5281/zenodo.25755473)
[![crates.io](https://img.shields.io/crates/v/telluris_wasm.svg)](https://crates.io/crates/telluris_wasm)
[![PyPI](https://img.shields.io/pypi/v/telluris-clm.svg)](https://pypi.org/project/telluris-clm/)
[![Open In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/azontoghost/telluris-clm/blob/main/notebooks/Telluris_CLM_Reproducibility.ipynb)

**Causal-Stochastic Contaminated Land Decision Science Workbench & Polyglot Scientific Suite**

Telluris CLM unifies censoring-aware causal econometrics, advection-dispersion SPDEs, distributionally robust CVaR optimization, split-conformal compliance certification, 2D nonlinear reactive transport, and cryptographically verifiable regulatory audit certificates in one open-source platform.

---

## Core Modules & v2.0 Frontiers

1. **Compliance Econometrics (`EconometricsModule`)** — Censoring-aware Tobit Control-Function Difference-in-Differences (CF-DiD) event study eliminating $\frac{1}{2}$-LOR substitution and resampling selection biases.
2. **Spatial SPDE Kriging (`SpatialSpdeModule`)** — Anisotropic Matérn SPDE plume solver with Permeable Reactive Barrier (PRB) placement and exceedance mapping.
3. **Beneficial Reuse DRO-CVaR (`CvarReuseModule`)** — Two-stage Wasserstein distributionally robust Rockafellar–Uryasev CVaR$_{0.95}$ linear program with Tobit-lognormal posteriors and Expected Value of Sample Information (EVSI).
4. **Dynamic Causal CSM (`CausalCsmModule`)** — Bayesian Conceptual Site Model DAG with exact Shapley-SPR pathway attribution and dormant fracture alerts.
5. **50-Year Stewardship Digital Twin (`DigitalTwinModule`)** — Surrogate-coupled receptor breakthrough simulator tracking institutional control survival $S_I(t)$ and statutory review risk.
6. **Frontier Decision Science Lab (`FrontierLabModule`)**
   - *Split-Conformal Compliance Certification*: Distribution-free finite-sample bounds under left-censoring and heavy-tailed Student-$t$ plume shocks.
   - *Global Multi-Site Portfolio Optimizer*: Equity- and carbon-shadow-priced knapsack allocation across 9 international benchmark sites.
   - *Inverse-Design Feasibility Solver*: Inverts exceedance, tail CVaR, and Scope 1–3 carbon caps into a minimum-cost engineering vector $(\gamma^*, \varepsilon^*, \text{PRB}\%, n^*, T_{\text{cut}}^*)$.
7. **Telluris Nexus v2.0 (`NexusStudioModule`)**
   - *Live Data Connectors*: US EPA Water Quality Portal (WQP), EU NORMAN EMPODAT, and NATA/EDD CSV ingestion with automated `<` / `ND` / `U` left-censoring detection.
   - *2D Reactive Transport PDE & Tobit MCMC*: Nonlinear Freundlich sorption retardation $R(C)$ with PRB reaction kinetics and Metropolis-Hastings Tobit posterior sampling.
   - *Three-Party Settlement War-Room & Verifiable Audit Proofs*: Exports tamper-evident W3C JSON-LD SHA-256 audit certificates (`auditCertificate.ts`).
   - *Grounded Scientific Copilot*: Strictly grounded Q&A and statutory variance memorandum synthesizer (`regulatoryCopilot.ts`).
   - *Spatial Split-Conformal Kriging & Multi-PFAS Co-Transport*: Kernel-localized spatial conformal exceedance maps, 2.5D hydrogeologic cross-sections, and competitive PFBS/PFOS breakthrough modeling (`spatialConformalAndMixture.ts`).
   - *Open Benchmark Leaderboard & Scenario A/B Diff*: Side-by-side baseline vs. intervention delta tracking (`ScenarioDiffBar.tsx`) and shareable challenge links.
   - *3D Multi-Layer Subsurface Plume & Federated Conformal*: Orbitable 3-layer (vadose → perched/PRB → deep) plume explorer (`Plume3dExplorer.tsx`), privacy-preserving federated calibration (`federatedAnd3dTransport.ts`), embeddable `public/embed-bias-audit.html` widget, and one-click Regulatory Filing Dossier ZIP export.

## Performance, Web Workers & Headless Batch CLI

- **Lazy Code-Splitting & Web Workers**: Heavy modules load on demand via `React.lazy`, while portfolio and inverse-design solvers execute off the main thread in `src/workers/solverWorker.ts`.
- **Headless Batch CLI**:
  ```bash
  npm run cli -- --site site_afff_pfas --jurisdiction tasmania --out report.json
  ```

---

## Polyglot Scientific Packages & Parity Benchmarks

Cross-language numerical parity is verified against `benchmarks/parity_vectors.json` across:
- **TypeScript/Web**: `src/models/`
- **Rust / WebAssembly**: `packages/telluris-wasm/` (2D Freundlich PDE, Tobit log-likelihood, and unstructured 3D faulted FVM reactive transport; `cargo test --manifest-path packages/telluris-wasm/Cargo.toml`)
- **Playwright E2E & Visual Regression**: `e2e/workbench.spec.ts` (`npm run test:e2e`)
- **Python**: `packages/telluris-python/` (`python -m unittest discover -s packages/telluris-python/tests -v`)
- **R**: `packages/telluris-r/`

---

## Quickstart & Verification

```bash
npm install
npm run lint   # TypeScript type-check (tsc --noEmit)
npm test       # 14-test scientific verification suite (tsx --test tests/*.test.ts)
npm run build  # Production bundle (vite build -> dist/)
```

Optional environment variables in `.env` (see `.env.example`):
- `VITE_GEMINI_API_KEY` — Enables live Gemini synthesis in the Grounded Copilot (defaults to deterministic local synthesizer if omitted).
- `VITE_FIREBASE_*` — Enables optional cloud workspace persistence (defaults to local-only mode if omitted).

---

## Citation

```bibtex
@software{sarkodie2026telluris,
  title   = {Telluris CLM: Causal-Stochastic Contaminated Land Decision Science Workbench},
  author  = {Sarkodie, Samuel Asumadu},
  year    = {2026},
  version = {4.1.1},
  doi     = {10.5281/zenodo.25755474},
  url     = {https://doi.org/10.5281/zenodo.25755474},
  note    = {Concept DOI: 10.5281/zenodo.25755473; GitHub: https://github.com/azontoghost/telluris-clm; El99Link Research and Technologies LTD, Kumasi, Ghana; ORCID: 0000-0001-5035-5983}
}
```

**Corresponding Author:** Samuel Asumadu Sarkodie · El99Link Research and Technologies LTD, Kumasi, Ghana · [samuel.sarkodie@el99link.com](mailto:samuel.sarkodie@el99link.com) · [ORCID: 0000-0001-5035-5983](https://orcid.org/0000-0001-5035-5983)

---

## License & IP Protection

`Copyright (c) 2026 El99Link Research and Technologies LTD, Kumasi, Ghana` (Principal Investigator: Dr. Samuel Asumadu Sarkodie, ORCID `0000-0001-5035-5983`).

Telluris CLM follows an asset-separated licensing matrix:

| Asset | License | Notes |
| --- | --- | --- |
| **Core Web Workbench & Modeling Engines** (`src/`, `cli/`) | **Dual License:** `AGPL-3.0-or-later` + El99Link Commercial Enterprise License | Full academic reproducibility; commercial/SaaS/proprietary deployments require a paid license ([COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md)). |
| **Statistical & Econometric Packages** (`packages/telluris-python/`, `packages/telluris-r/`, `packages/telluris-wasm/`) | `Apache-2.0` | Open-core academic adoption with explicit patent protection and trademark reservation. |
| **Harmonized Datasets & Benchmark Indices** (`benchmarks/`) | `CC BY-NC 4.0` | Attribution–NonCommercial; commercial firms require a Commercial Data License. |

External contributions require a Contributor License Agreement (CLA) retaining El99Link Background IP ownership, and all El99Link and Telluris trademarks are reserved. For commercial licensing, contact `info@el99link.com`. See [LICENSE](LICENSE) and [COMMERCIAL_LICENSE.md](COMMERCIAL_LICENSE.md).
