import React, { useMemo, useState } from 'react';
import katex from 'katex';
import { BookOpen, Check, Copy } from 'lucide-react';

interface MathEquationProps {
  latex: string;
  displayMode?: boolean;
  equationNumber?: string;
  label?: string;
  className?: string;
}

interface SymbolGloss {
  token: string;
  symbolLatex: string;
  meaning: string;
}

const SYMBOL_GLOSSARY: SymbolGloss[] = [
  { token: '\\tau', symbolLatex: '\\tau_k', meaning: 'Dynamic causal event-study treatment effect at event time k relative to SMN notice.' },
  { token: 'LOR', symbolLatex: '\\mathrm{LOR}_{it}', meaning: 'NATA laboratory Limit of Reporting (left-censoring detection floor).' },
  { token: '\\gamma', symbolLatex: '\\gamma', meaning: 'Risk-aversion / shadow-liability weight pricing 95% tail clawback exposure.' },
  { token: '\\alpha', symbolLatex: '\\alpha', meaning: 'Tail confidence level (typically 0.95 for upper-5% CVaR) or well fixed effect.' },
  { token: '\\eta', symbolLatex: '\\eta_r', meaning: 'Rockafellar–Uryasev Value-at-Risk (VaR) auxiliary threshold for destination r.' },
  { token: '\\varepsilon', symbolLatex: '\\varepsilon_W', meaning: 'Wasserstein-1 distributional ambiguity radius penalizing worst-case posterior shift.' },
  { token: '\\Phi', symbolLatex: '\\Phi_j', meaning: 'Statutory rule-graph threshold or regulatory compliance operator for jurisdiction j.' },
  { token: '\\phi', symbolLatex: '\\phi_p', meaning: 'Exact Shapley-SPR attribution share quantifying pathway p marginal contribution.' },
  { token: 'h_I', symbolLatex: 'h_I(t)', meaning: 'Institutional control failure hazard rate governing covenant/cap survival S_I(t).' },
  { token: 'S_I', symbolLatex: 'S_I(t)', meaning: 'Survival probability that institutional land-use controls remain intact at year t.' },
  { token: 'T_{\\text{arrive}}', symbolLatex: 'T_{\\text{arrive}}', meaning: 'Counterfactual receptor plume arrival time under advection-dispersion transport.' },
  { token: '\\mathbf{v}', symbolLatex: '\\mathbf{v}', meaning: 'Darcy seepage velocity vector along the dominant anisotropic hydraulic bearing.' },
  { token: '\\kappa', symbolLatex: '\\kappa', meaning: 'Matérn SPDE spatial correlation range parameter governing plume smoothness.' },
  { token: 'x_{b,r}', symbolLatex: 'x_{b,r}', meaning: 'Stockpile sub-lot b volume (m³) routed to reuse or disposal destination r.' },
  { token: 'W(u)', symbolLatex: 'W(u)', meaning: 'Theis exponential-integral well function governing transient radial drawdown.' },
  { token: 'T_n', symbolLatex: 'T_n', meaning: 'ASTM E2856 NAPL transmissivity governing hydraulic recoverability.' },
  { token: 'k_{rn}', symbolLatex: 'k_{rn}', meaning: 'Brooks–Corey NAPL relative permeability as a function of mobile saturation.' },
  { token: '\\mathrm{EBCT}', symbolLatex: '\\mathrm{EBCT}', meaning: 'Empty Bed Contact Time governing adsorptive GAC/IX breakthrough bed-volumes.' },
  { token: '\\mathrm{ROI}', symbolLatex: '\\mathrm{ROI}', meaning: 'Soil vapor extraction pneumatic Radius of Influence at threshold vacuum.' },
  { token: '\\mathrm{DAF}', symbolLatex: '\\mathrm{DAF}', meaning: 'Surface-water dilution-attenuation factor across the stream mixing zone.' },
  { token: '\\mathrm{NPV}', symbolLatex: '\\mathrm{NPV}', meaning: 'Discounted net present value of lifecycle CapEx, OpEx, and contingency cash flows.' },
];

/**
 * Publication-grade KaTeX LaTeX renderer supporting both inline math and
 * numbered display equations with one-click LaTeX copy and interactive notation glossary.
 */
export const MathEquation: React.FC<MathEquationProps> = React.memo(({
  latex,
  displayMode = false,
  equationNumber,
  label,
  className = '',
}) => {
  const [copied, setCopied] = useState(false);
  const [showGlossary, setShowGlossary] = useState(false);

  const html = useMemo(() => {
    try {
      return katex.renderToString(latex, {
        displayMode,
        throwOnError: false,
        strict: false,
        trust: false,
      });
    } catch {
      return latex;
    }
  }, [latex, displayMode]);

  const matchedSymbols = useMemo(() => {
    if (!displayMode) return [];
    const hits = SYMBOL_GLOSSARY.filter((item) => latex.includes(item.token));
    return hits.length > 0 ? hits : SYMBOL_GLOSSARY.slice(0, 4);
  }, [latex, displayMode]);

  const handleCopyLatex = async () => {
    try {
      await navigator.clipboard.writeText(latex);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  if (!displayMode) {
    return (
      <span
        className={`inline-block align-baseline text-current ${className}`}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  return (
    <div
      className={`rounded border border-[#d6d0c4] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] px-4 py-3 text-[#18181b] dark:text-[#f3f1ec] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
        <div className="text-[11px] font-medium text-[#716b63] dark:text-[#9c968d]">
          {label ?? 'Formal Model Specification'}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGlossary((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border border-[#d6d0c4] dark:border-[#2e2e2e] bg-white/70 dark:bg-[#1d1d1d] text-[#524e47] dark:text-[#b5b0a6] hover:text-[#18181b] dark:hover:text-white transition-colors"
            title="Inspect symbol definitions"
          >
            <BookOpen className="w-3 h-3 text-[#9a7332]" />
            Glossary
          </button>
          <button
            type="button"
            onClick={handleCopyLatex}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded border border-[#d6d0c4] dark:border-[#2e2e2e] bg-white/70 dark:bg-[#1d1d1d] text-[#524e47] dark:text-[#b5b0a6] hover:text-[#18181b] dark:hover:text-white transition-colors"
            title="Copy raw LaTeX source"
          >
            {copied ? (
              <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {copied ? 'Copied' : 'LaTeX'}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 overflow-x-auto">
        <div
          className="flex-1 min-w-0 py-0.5 text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
        {equationNumber && (
          <span className="font-mono tabular-nums text-xs font-medium text-[#716b63] dark:text-[#9c968d] shrink-0 select-none">
            {equationNumber}
          </span>
        )}
      </div>

      {showGlossary && (
        <div className="mt-2.5 pt-2.5 border-t border-[#d6d0c4]/80 dark:border-[#2c2c2c] grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
          {matchedSymbols.map((sym) => (
            <div
              key={sym.token}
              className="flex items-start gap-2 bg-white/60 dark:bg-[#1a1a1a] px-2.5 py-1.5 rounded border border-[#e3ddd2] dark:border-[#262626]"
            >
              <span
                className="shrink-0 font-medium text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(sym.symbolLatex, {
                    displayMode: false,
                    throwOnError: false,
                    trust: false,
                    maxExpand: 500,
                  }),
                }}
              />
              <span className="text-[#524e47] dark:text-[#a8a299] leading-snug">
                {sym.meaning}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});
