import JSZip from 'jszip';
import {
  BenchmarkSite,
  MAKEFILE_CONTENT,
  PARQUET_CONTRACTS,
  POLYGLOT_SNIPPETS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import { CvarOptimizationResult } from '../models/cvarReuse';
import {
  EvsiAnalysisResult,
  SuiteVerificationItem,
} from '../models/advancedDecisionScience';
import { computeConformalComplianceBounds } from '../models/novelDecisionEngine';
import { buildBibtexCitation } from './reproducibility';

export async function downloadOverleafStarterZip(params: {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cvar: CvarOptimizationResult;
  evsi: EvsiAnalysisResult;
  verification: SuiteVerificationItem[];
}): Promise<void> {
  const { site, jurisdiction, receipt, cvar, evsi, verification } = params;
  const zip = new JSZip();

  const bibtex = buildBibtexCitation(site, jurisdiction);
  const conformal = computeConformalComplianceBounds({
    site,
    jurisdiction,
    alpha: 0.05,
    censoringFraction: 0.45,
    heavyTailDf: 4.0,
  });

  const conformalTableTex = `\\begin{tabular}{rrrrrr}
\\toprule
Nominal $(1-\\alpha)$ & Conformal Cov. & Tobit MLE Cov. & $\\frac{1}{2}$-LOR Cov. & Conformal Bound & $\\frac{1}{2}$-LOR Bound \\\\
\\midrule
${conformal.coverageCurve
  .map(
    (p) =>
      `${(p.targetCoverage * 100).toFixed(0)}\\% & ${(p.conformalCoverage * 100).toFixed(1)}\\% & ${(p.parametricCoverage * 100).toFixed(1)}\\% & ${(p.halfLorCoverage * 100).toFixed(1)}\\% & ${p.conformalBound.toFixed(2)} & ${p.halfLorBound.toFixed(2)} \\\\`
  )
  .join('\n')}
\\bottomrule
\\end{tabular}
`;

  const mainTex = `\\documentclass[11pt,a4paper]{article}
\\usepackage[margin=1in]{geometry}
\\usepackage{amsmath,amssymb,booktabs,graphicx,hyperref}
\\title{Causal-Stochastic Contaminated Land Decision Science: ${site.code} (${site.name})}
\\author{Samuel Asumadu Sarkodie\\\\ \\small El99Link Research and Technologies LTD, Kumasi, Ghana\\\\ \\small \\href{mailto:asumadusarkodiesamuel@yahoo.com}{asumadusarkodiesamuel@yahoo.com} \\quad|\\quad ORCID: \\href{https://orcid.org/0000-0001-5035-5983}{0000-0001-5035-5983}}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
We evaluate left-censored ${site.analyte} compliance and beneficial reuse routing under ${jurisdiction.name} (${jurisdiction.frameworkCode}) using a two-stage Wasserstein distributionally robust CVaR linear program coupled with Tobit-lognormal posterior inference. Optimal allocation achieves ${cvar.savingsPct.toFixed(1)}\\% cost savings relative to binary landfill disposal while pricing 95\\% tail clawback liability at ${cvar.currentNode.cvarAud.toFixed(0)}\\,${cvar.currency}. Deterministic run receipt: \\texttt{${receipt}}.
\\end{abstract}

\\section{Stochastic DRO-CVaR Formulation}
\\begin{equation}
\\min_{\\mathbf{x},\\boldsymbol{\\eta},\\mathbf{z}} \\sum_{b=1}^{B}\\sum_{r=1}^{R} \\bar{c}_{b,r} x_{b,r} + \\gamma \\sum_{r=1}^{R} \\left( \\eta_r + \\frac{1}{(1-\\alpha)S}\\sum_{s=1}^{S} z_{s,r} \\right)
\\end{equation}

\\section{Empirical Pareto Frontier (${site.code})}
\\input{tables/pareto_frontier.tex}

\\section{Expected Value of Sample Information (EVSI)}
${evsi.recommendation}

\\section{Distribution-Free Conformal Certification \\& Inverse-Design Feasibility}
${conformal.summaryNote} Certification status: \\textbf{${conformal.certificationStatus.replace(/_/g, ' ')}}.

\\input{tables/conformal_certification.tex}

\\bibliographystyle{plain}
\\bibliography{references}
\\end{document}
`;

  const csvRows = [
    'gamma,direct_cost,cvar_95,total_objective,vol_reuse_m3,vol_encap_m3,vol_landfill_m3,shadow_price_reuse,is_knee',
    ...cvar.frontier.map((n) =>
      [
        n.gamma.toFixed(3),
        n.directCostAud.toFixed(2),
        n.cvarAud.toFixed(2),
        n.totalObjectiveAud.toFixed(2),
        n.volReuseM3.toFixed(2),
        n.volEncapM3.toFixed(2),
        n.volLandfillM3.toFixed(2),
        n.shadowPriceReuse.toFixed(4),
        n.isKnee ? 'true' : 'false',
      ].join(',')
    ),
  ].join('\n');

  const readme = `# Telluris CLM — Overleaf / Zenodo / Quarto Starter Kit

- **Benchmark Site**: ${site.code} — ${site.name} (${site.analyte})
- **Regulatory Rule Graph**: ${jurisdiction.name} (${jurisdiction.frameworkCode})
- **Run Fingerprint**: \`${receipt}\`
- **Verification Status**: ${verification.filter((v) => v.passed).length}/${verification.length} cross-module invariants passed

## Contents
- \`main.tex\` — Upload directly to Overleaf to compile a draft manuscript PDF
- \`tables/pareto_frontier.tex\` — Publication-ready \`booktabs\` table synchronized to active run
- \`references.bib\` — BibTeX citation entry
- \`Makefile\` — Reproducible YAML-driven polyglot DAG (Python, R, Stata, pytest)
- \`config/telluris_cvar.yaml\` — Externalized stockpile & regulatory YAML schema
- \`src/python/telluris_cvar_sensitivity.py\` — Validated YAML CLI runner
- \`data/pareto_frontier.csv\` & \`data/parquet_contracts.json\` — Data contracts
- \`audit_certificate.json\` — Deterministic verification suite audit log
`;

  zip.file('README.md', readme);
  zip.file('main.tex', mainTex);
  zip.file('references.bib', bibtex);
  zip.file('Makefile', MAKEFILE_CONTENT);
  zip.file('config/telluris_cvar.yaml', POLYGLOT_SNIPPETS.yaml);
  zip.file('tables/pareto_frontier.tex', cvar.latexTable);
  zip.file('tables/conformal_certification.tex', conformalTableTex);
  zip.file('data/pareto_frontier.csv', csvRows);
  zip.file('data/parquet_contracts.json', JSON.stringify(PARQUET_CONTRACTS, null, 2));
  zip.file('src/python/telluris_cvar_pareto.py', POLYGLOT_SNIPPETS.python);
  zip.file('src/python/telluris_cvar_sensitivity.py', POLYGLOT_SNIPPETS.sensitivity);
  zip.file('src/r/plot_pareto_frontier.R', POLYGLOT_SNIPPETS.r);
  zip.file('src/stata/plot_pareto_frontier.do', POLYGLOT_SNIPPETS.stata);
  zip.file('tests/test_telluris_cvar_pareto.py', POLYGLOT_SNIPPETS.pytest);
  zip.file(
    'audit_certificate.json',
    JSON.stringify(
      {
        platform: 'Telluris CLM',
        receipt,
        exportedAt: new Date().toISOString(),
        site: site.code,
        jurisdiction: jurisdiction.id,
        checks: verification,
      },
      null,
      2
    )
  );

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `telluris_clm_overleaf_zenodo_kit_${site.code.toLowerCase()}_${jurisdiction.id}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
