import React, { useState } from 'react';
import {
  computeScenarioDiff,
  loadPinnedScenarios,
  PinnedScenarioSnapshot,
  savePinnedScenario,
} from '../utils/scenarioStore';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  GitCompare,
  Pin,
  Trash2,
} from 'lucide-react';

interface ScenarioDiffBarProps {
  currentSnapshot: Omit<PinnedScenarioSnapshot, 'label' | 'pinnedAtIso'>;
}

interface DiffMetricRow {
  model: string;
  metric: string;
  valA: string;
  valB: string;
  deltaText: string;
  favorable: boolean | null; // true = green, false = red, null = neutral
}

function fmtMoney(val: number, currency = 'AUD'): string {
  return `${currency} ${Math.round(val).toLocaleString()}`;
}

export const ScenarioDiffBar: React.FC<ScenarioDiffBarProps> = ({ currentSnapshot }) => {
  const [pins, setPins] = useState<{
    a: PinnedScenarioSnapshot | null;
    b: PinnedScenarioSnapshot | null;
  }>(() => loadPinnedScenarios());
  const [expanded, setExpanded] = useState<boolean>(false);
  const [copiedMd, setCopiedMd] = useState<boolean>(false);

  const handlePin = (slot: 'a' | 'b') => {
    const snap: PinnedScenarioSnapshot = {
      ...currentSnapshot,
      label: slot === 'a' ? 'Baseline A' : 'Intervention B',
      pinnedAtIso: new Date().toISOString(),
    };
    savePinnedScenario(slot, snap);
    setPins((prev) => {
      const next = { ...prev, [slot]: snap };
      if (next.a && next.b) {
        setExpanded(true);
      }
      return next;
    });
  };

  const handleClear = () => {
    savePinnedScenario('a', null);
    savePinnedScenario('b', null);
    setPins({ a: null, b: null });
    setExpanded(false);
  };

  const diff = pins.a && pins.b ? computeScenarioDiff(pins.a, pins.b) : null;

  const matrixRows: DiffMetricRow[] = [];
  if (pins.a && pins.b && diff) {
    const curA = pins.a.currency ?? 'AUD';
    const curB = pins.b.currency ?? curA;
    matrixRows.push({
      model: 'Model C',
      metric: 'Direct Remediation Cost',
      valA: fmtMoney(pins.a.directCost, curA),
      valB: fmtMoney(pins.b.directCost, curB),
      deltaText: `${diff.deltaCost >= 0 ? '+' : '−'}${Math.round(Math.abs(diff.deltaCost)).toLocaleString()}`,
      favorable: diff.deltaCost <= 0,
    });
    matrixRows.push({
      model: 'Model C',
      metric: '95% Tail Liability (CVaR₉₅)',
      valA: fmtMoney(pins.a.cvar95, curA),
      valB: fmtMoney(pins.b.cvar95, curB),
      deltaText: `${diff.deltaCvar95 >= 0 ? '+' : '−'}${Math.round(Math.abs(diff.deltaCvar95)).toLocaleString()}`,
      favorable: diff.deltaCvar95 <= 0,
    });
    matrixRows.push({
      model: 'Model C',
      metric: 'Beneficial Reuse Savings',
      valA: `${pins.a.savingsPct.toFixed(1)}%`,
      valB: `${pins.b.savingsPct.toFixed(1)}%`,
      deltaText: `${diff.deltaSavingsPct >= 0 ? '+' : ''}${diff.deltaSavingsPct.toFixed(1)} pp`,
      favorable: diff.deltaSavingsPct >= 0,
    });
    if (pins.a.divertedSharePct !== undefined && pins.b.divertedSharePct !== undefined) {
      const d = diff.deltaDivertedPct ?? 0;
      matrixRows.push({
        model: 'Model C',
        metric: 'Landfill Diversion Share',
        valA: `${pins.a.divertedSharePct.toFixed(1)}%`,
        valB: `${pins.b.divertedSharePct.toFixed(1)}%`,
        deltaText: `${d >= 0 ? '+' : ''}${d.toFixed(1)} pp`,
        favorable: d >= 0,
      });
    }
    if (pins.a.evsiNetAud !== undefined && pins.b.evsiNetAud !== undefined) {
      const d = diff.deltaEvsiAud ?? 0;
      matrixRows.push({
        model: 'EVSI',
        metric: 'Net Value of Sample Info',
        valA: fmtMoney(pins.a.evsiNetAud, curA),
        valB: fmtMoney(pins.b.evsiNetAud, curB),
        deltaText: `${d >= 0 ? '+' : '−'}${Math.round(Math.abs(d)).toLocaleString()}`,
        favorable: d >= 0,
      });
    }
    matrixRows.push({
      model: 'Model A',
      metric: 'Post-Notice ATT (log-scale)',
      valA: pins.a.postAtt.toFixed(3),
      valB: pins.b.postAtt.toFixed(3),
      deltaText: `${diff.deltaPostAtt >= 0 ? '+' : ''}${diff.deltaPostAtt.toFixed(3)}`,
      favorable: diff.deltaPostAtt <= 0,
    });
    if (pins.a.censoringPct !== undefined && pins.b.censoringPct !== undefined) {
      const d = pins.b.censoringPct - pins.a.censoringPct;
      matrixRows.push({
        model: 'Model A',
        metric: 'Left-Censoring (<LOR) Share',
        valA: `${pins.a.censoringPct.toFixed(0)}%`,
        valB: `${pins.b.censoringPct.toFixed(0)}%`,
        deltaText: `${d >= 0 ? '+' : ''}${d.toFixed(0)} pp`,
        favorable: d <= 0,
      });
    }
    if (pins.a.plumeAreaM2 !== undefined && pins.b.plumeAreaM2 !== undefined) {
      const d = diff.deltaPlumeAreaM2 ?? 0;
      matrixRows.push({
        model: 'Model B',
        metric: 'Exceedance Plume Footprint',
        valA: `${Math.round(pins.a.plumeAreaM2).toLocaleString()} m²`,
        valB: `${Math.round(pins.b.plumeAreaM2).toLocaleString()} m²`,
        deltaText: `${d >= 0 ? '+' : '−'}${Math.round(Math.abs(d)).toLocaleString()} m²`,
        favorable: d <= 0,
      });
    }
    if (pins.a.medianArrivalYr !== undefined && pins.b.medianArrivalYr !== undefined) {
      const aLbl =
        pins.a.medianArrivalYr !== null && pins.a.medianArrivalYr > 0
          ? `Yr ${pins.a.medianArrivalYr.toFixed(1)}`
          : '>50 yr (contained)';
      const bLbl =
        pins.b.medianArrivalYr !== null && pins.b.medianArrivalYr > 0
          ? `Yr ${pins.b.medianArrivalYr.toFixed(1)}`
          : '>50 yr (contained)';
      const d = diff.deltaArrivalYr;
      matrixRows.push({
        model: 'Model E',
        metric: '50-Yr Receptor Breakthrough',
        valA: aLbl,
        valB: bLbl,
        deltaText: d !== null ? `${d >= 0 ? '+' : ''}${d.toFixed(1)} yr` : 'Regime shift',
        favorable: d !== null ? d >= 0 : null,
      });
    }
  }

  const buildMarkdownDiff = (): string => {
    if (!pins.a || !pins.b) return '';
    const header = [
      `## Telluris CLM — Scenario A/B Cross-Model Diff`,
      `- **Baseline A**: ${pins.a.siteCode} · ${pins.a.jurisdictionCode} (\`${pins.a.receipt}\`)`,
      `- **Intervention B**: ${pins.b.siteCode} · ${pins.b.jurisdictionCode} (\`${pins.b.receipt}\`)`,
      '',
      '| Model | Metric | Baseline A | Intervention B | Delta (B − A) |',
      '|---|---|---:|---:|---:|',
      ...matrixRows.map(
        (r) => `| ${r.model} | ${r.metric} | ${r.valA} | ${r.valB} | ${r.deltaText} |`
      ),
    ];
    return header.join('\n');
  };

  const handleCopyMarkdown = () => {
    const md = buildMarkdownDiff();
    if (!md) return;
    navigator.clipboard?.writeText(md);
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1800);
  };

  const handleExportCsv = () => {
    if (!pins.a || !pins.b) return;
    const rows = [
      ['Model', 'Metric', `Baseline A (${pins.a.siteCode} / ${pins.a.jurisdictionCode})`, `Intervention B (${pins.b.siteCode} / ${pins.b.jurisdictionCode})`, 'Delta (B - A)'],
      ...matrixRows.map((r) => [r.model, r.metric, r.valA, r.valB, r.deltaText]),
    ];
    const csv = rows
      .map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `telluris_ab_diff_${pins.a.siteCode}_vs_${pins.b.siteCode}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="no-print mb-5 rounded-lg border border-[#cfc8bc] dark:border-[#262626] bg-[#f8f5ef] dark:bg-[#141414] overflow-hidden text-xs">
      {/* Compact Inline Diff Strip */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#524d46] dark:text-[#a8a298]">
            <GitCompare className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
            Scenario A/B Diff:
          </span>
          <button
            type="button"
            onClick={() => handlePin('a')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c] text-[#18181b] dark:text-[#f3f1ec]"
          >
            <Pin className="w-3 h-3 text-[#1d4e89] dark:text-[#60a5fa]" />
            {pins.a ? `A: ${pins.a.siteCode} (${pins.a.jurisdictionCode})` : 'Pin Baseline A'}
          </button>
          <button
            type="button"
            onClick={() => handlePin('b')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#b91c1c] text-[#18181b] dark:text-[#f3f1ec]"
          >
            <Pin className="w-3 h-3 text-[#b91c1c] dark:text-[#f87171]" />
            {pins.b ? `B: ${pins.b.siteCode} (${pins.b.jurisdictionCode})` : 'Pin Intervention B'}
          </button>
          {(pins.a || pins.b) && (
            <button
              type="button"
              onClick={handleClear}
              title="Clear pinned scenarios"
              className="p-1.5 text-[#6b645c] hover:text-[#b91c1c]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {diff ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tabular-nums">
              <span className={diff.deltaCost <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}>
                ΔCost: {diff.deltaCost >= 0 ? '+' : '−'}
                {Math.round(Math.abs(diff.deltaCost)).toLocaleString()}
              </span>
              <span className={diff.deltaCvar95 <= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}>
                ΔCVaR₉₅: {diff.deltaCvar95 >= 0 ? '+' : '−'}
                {Math.round(Math.abs(diff.deltaCvar95)).toLocaleString()}
              </span>
              <span className={diff.deltaSavingsPct >= 0 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b91c1c] dark:text-[#f87171]'}>
                ΔSavings: {diff.deltaSavingsPct >= 0 ? '+' : ''}
                {diff.deltaSavingsPct.toFixed(1)} pp
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f4f1ea] dark:bg-[#1a1a1a] hover:border-[#0f766e] text-[11px] font-medium"
            >
              {expanded ? (
                <>
                  Hide Matrix <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Full Models A–E Diff <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-[#6b645c] dark:text-[#8c857b]">
            Pin Baseline A and Intervention B across sites, jurisdictions, or presets to inspect side-by-side deltas across Models A–E.
          </span>
        )}
      </div>

      {/* Expandable Full Side-by-Side Models A–E Diff Matrix */}
      {expanded && pins.a && pins.b && diff && (
        <div className="border-t border-[#cfc8bc] dark:border-[#262626] bg-[#f4f1ea]/70 dark:bg-[#101010] px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-[#524d46] dark:text-[#a8a298] font-mono">
              A: <strong className="text-[#18181b] dark:text-[#f3f1ec]">{pins.a.siteCode}</strong> ({pins.a.jurisdictionCode})
              {' · '}
              B: <strong className="text-[#18181b] dark:text-[#f3f1ec]">{pins.b.siteCode}</strong> ({pins.b.jurisdictionCode})
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#0f766e] text-[11px] font-medium"
              >
                {copiedMd ? <Check className="w-3 h-3 text-[#0f766e]" /> : <Copy className="w-3 h-3" />}
                {copiedMd ? 'Copied Markdown' : 'Copy Markdown'}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#cfc8bc] dark:border-[#2e2e2e] bg-[#f8f5ef] dark:bg-[#1a1a1a] hover:border-[#1d4e89] text-[11px] font-medium"
              >
                <Download className="w-3 h-3 text-[#1d4e89] dark:text-[#60a5fa]" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded border border-[#cfc8bc] dark:border-[#262626]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#e8e3dc] dark:bg-[#1a1a1a] text-[10px] uppercase tracking-wider text-[#524d46] dark:text-[#9c968d]">
                <tr>
                  <th className="px-3 py-2">Model</th>
                  <th className="px-3 py-2">Metric</th>
                  <th className="px-3 py-2 text-right">Baseline A</th>
                  <th className="px-3 py-2 text-right">Intervention B</th>
                  <th className="px-3 py-2 text-right">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e0d9ce] dark:divide-[#242424] bg-white dark:bg-[#141414]">
                {matrixRows.map((row) => (
                  <tr key={`${row.model}-${row.metric}`}>
                    <td className="px-3 py-2 font-mono text-[11px] text-[#645f57] dark:text-[#9c968d] whitespace-nowrap">
                      {row.model}
                    </td>
                    <td className="px-3 py-2 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      {row.metric}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#524d46] dark:text-[#b5afa5]">
                      {row.valA}
                    </td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-[#18181b] dark:text-[#f3f1ec] font-medium">
                      {row.valB}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-mono tabular-nums font-semibold ${
                        row.favorable === true
                          ? 'text-[#0f766e] dark:text-[#34d399]'
                          : row.favorable === false
                            ? 'text-[#b91c1c] dark:text-[#f87171]'
                            : 'text-[#645f57] dark:text-[#9c968d]'
                      }`}
                    >
                      {row.deltaText}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
