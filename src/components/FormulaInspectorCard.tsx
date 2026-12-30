import React, { useMemo, useState } from 'react';
import katex from 'katex';
import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';

export interface FormulaInputItem {
  symbol: string;
  label: string;
  value: string;
}

interface FormulaInspectorCardProps {
  label: string;
  value: string;
  sublabel: string;
  valueClassName?: string;
  /** Accepts either publication LaTeX (preferred) or shorthand math expressions (auto-normalized to LaTeX) */
  formulaExpr: string;
  /** Optional right-aligned equation number such as "(1)" or "(C.1)" */
  equationNumber?: string;
  inputs: FormulaInputItem[];
  sensitivityDriver: string;
  sourceModel: string;
}

/**
 * Normalizes shorthand math notation into clean LaTeX when raw LaTeX macros are not already present,
 * ensuring every FormulaInspectorCard across the workbench renders publication-grade KaTeX.
 */
function normalizeToLatex(expr: string): string {
  const trimmed = expr.trim();
  if (!trimmed) return '';
  // If already written in explicit LaTeX, preserve directly
  if (/\\(frac|sum|int|prod|sqrt|mathrm|text|mathbb|mathbf|inf|sup|min|max|exp|ln|log|alpha|beta|gamma|delta|epsilon|varepsilon|eta|theta|lambda|mu|pi|rho|sigma|tau|phi|Phi|Delta|Sigma|cdot|times|le|ge|pm|approx|to|rightarrow|left|right)/.test(trimmed)) {
    return trimmed;
  }

  let s = trimmed
    .replace(/·/g, ' \\cdot ')
    .replace(/×/g, ' \\times ')
    .replace(/−/g, ' - ')
    .replace(/±/g, ' \\pm ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/≈/g, ' \\approx ')
    .replace(/→/g, ' \\to ')
    .replace(/∞/g, ' \\infty ')
    .replace(/½/g, '\\tfrac{1}{2}')
    .replace(/∑/g, '\\sum ')
    .replace(/∏/g, '\\prod ')
    .replace(/√\(([^)]+)\)/g, '\\sqrt{$1}')
    .replace(/√([A-Za-z0-9_]+)/g, '\\sqrt{$1}')
    .replace(/‖([^‖]+)‖/g, '\\lVert $1 \\rVert')
    .replace(/α/g, '\\alpha')
    .replace(/β/g, '\\beta')
    .replace(/γ/g, '\\gamma')
    .replace(/δ/g, '\\delta')
    .replace(/ε/g, '\\varepsilon')
    .replace(/η/g, '\\eta')
    .replace(/θ/g, '\\theta')
    .replace(/λ/g, '\\lambda')
    .replace(/μ/g, '\\mu')
    .replace(/π/g, '\\pi')
    .replace(/ρ/g, '\\rho')
    .replace(/σ/g, '\\sigma')
    .replace(/τ/g, '\\tau')
    .replace(/φ/g, '\\phi')
    .replace(/ξ/g, '\\xi')
    .replace(/Δ/g, '\\Delta ')
    .replace(/Φ/g, '\\Phi')
    .replace(/⁻¹/g, '^{-1}')
    .replace(/²/g, '^{2}')
    .replace(/³/g, '^{3}')
    .replace(/⁴/g, '^{4}')
    .replace(/₀/g, '_{0}')
    .replace(/₁/g, '_{1}')
    .replace(/₂/g, '_{2}')
    .replace(/₊/g, '_{+}')
    .replace(/v̂/g, '\\hat{v}')
    .replace(/ŷ/g, '\\hat{y}')
    .replace(/θ\*/g, '\\theta^{*}')
    .replace(/\binf_/g, '\\inf_')
    .replace(/\berfc\b/g, '\\operatorname{erfc}')
    .replace(/\bsgn\b/g, '\\operatorname{sgn}')
    .replace(/\bmedian\b/g, '\\operatorname{median}')
    .replace(/\bln\b/g, '\\ln')
    .replace(/\bexp\b/g, '\\exp')
    .replace(/\bCVaR\b/g, '\\mathrm{CVaR}')
    .replace(/\bATT\b/g, '\\mathrm{ATT}')
    .replace(/\bEVSI\b/g, '\\mathrm{EVSI}')
    .replace(/\bNPV\b/g, '\\mathrm{NPV}')
    .replace(/\bDAF\b/g, '\\mathrm{DAF}')
    .replace(/\bHQ\b/g, '\\mathrm{HQ}')
    .replace(/\bLOR\b/g, '\\mathrm{LOR}')
    .replace(/\bROI\b/g, '\\mathrm{ROI}')
    .replace(/\bEBCT\b/g, '\\mathrm{EBCT}')
    .replace(/\bUCL\b/g, '\\mathrm{UCL}')
    .replace(/_([A-Za-z0-9.]{2,})/g, '_{\\mathrm{$1}}');

  return s;
}

function renderKatexSafe(raw: string, displayMode: boolean): string {
  const latex = normalizeToLatex(raw);
  try {
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return raw;
  }
}

/**
 * Clickable KPI card with an embedded deterministic Live Formula & Assumption Inspector.
 * Renders the symbolic equation and every input symbol with publication-grade KaTeX typesetting
 * in both Charcoal Dark and Editorial Cream themes.
 */
export const FormulaInspectorCard: React.FC<FormulaInspectorCardProps> = ({
  label,
  value,
  sublabel,
  valueClassName = 'text-[#18181b] dark:text-[#f3f1ec]',
  formulaExpr,
  equationNumber,
  inputs,
  sensitivityDriver,
  sourceModel,
}) => {
  const [expanded, setExpanded] = useState(false);

  const formulaHtml = useMemo(
    () => (expanded ? renderKatexSafe(formulaExpr, true) : ''),
    [expanded, formulaExpr]
  );

  const fxBadgeHtml = useMemo(
    () =>
      katex.renderToString('f(x)', {
        displayMode: false,
        throwOnError: false,
        trust: false,
        maxExpand: 500,
      }),
    []
  );

  return (
    <div className="bg-[#faf8f4] dark:bg-[#1b1b1b] border border-[#d6d0c4] dark:border-[#2c2c2c] rounded p-3.5 flex flex-col justify-between transition-colors hover:border-[#1d4e89]/60">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="text-[11px] font-medium text-[#645f57] dark:text-[#9c968d] leading-snug">
            {label}
          </div>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            title="Inspect live LaTeX formula, inputs & sensitivity driver"
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] border shrink-0 transition-colors ${
              expanded
                ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                : 'bg-white dark:bg-[#141414] text-[#524d46] dark:text-[#a8a298] border-[#cfc8bc] dark:border-[#333] hover:border-[#1d4e89]'
            }`}
          >
            <Calculator className="w-2.5 h-2.5" />
            <span
              className="leading-none [&_.katex]:text-[10.5px]"
              dangerouslySetInnerHTML={{ __html: fxBadgeHtml }}
            />
            {expanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
          </button>
        </div>
        <div className={`font-mono tabular-nums text-xl font-bold mt-1 ${valueClassName}`}>
          {value}
        </div>
        <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5 leading-snug">
          {sublabel}
        </div>
      </div>

      {expanded && (
        <div className="mt-3 pt-2.5 border-t border-[#ddd6ca] dark:border-[#2e2e2e] space-y-2 text-[11px]">
          <div className="px-2.5 py-2 rounded bg-[#f4f1ea] dark:bg-[#141414] border border-[#e2dcd2] dark:border-[#282828] text-[#18181b] dark:text-[#f3f1ec] flex items-center justify-between gap-2 overflow-x-auto">
            <div
              className="flex-1 min-w-0 [&_.katex]:text-[0.86em] [&_.katex-display]:py-0.5"
              dangerouslySetInnerHTML={{ __html: formulaHtml }}
            />
            {equationNumber && (
              <span className="font-mono tabular-nums text-[10px] text-[#716b63] dark:text-[#9c968d] shrink-0 select-none">
                {equationNumber}
              </span>
            )}
          </div>
          <div className="space-y-1">
            {inputs.map((inp) => (
              <div key={inp.symbol} className="flex items-center justify-between gap-2 text-[10px]">
                <span className="text-[#645f57] dark:text-[#9c968d] truncate flex items-center gap-1.5">
                  <span
                    className="text-[#18181b] dark:text-[#f3f1ec] shrink-0 [&_.katex]:text-[11px]"
                    dangerouslySetInnerHTML={{ __html: renderKatexSafe(inp.symbol, false) }}
                  />
                  <span className="truncate">{inp.label}</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-[#1d4e89] dark:text-[#93c5fd] shrink-0">
                  {inp.value}
                </span>
              </div>
            ))}
          </div>
          <div className="text-[10px] text-[#524d46] dark:text-[#a8a298] pt-1 border-t border-[#e8e3dc] dark:border-[#262626]">
            <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">Driver:</span>{' '}
            {sensitivityDriver} · <span className="font-mono">{sourceModel}</span>
          </div>
        </div>
      )}
    </div>
  );
};
