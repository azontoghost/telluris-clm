import React, { useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  computeHhraAndVaporIntrusion,
  computeRemediationMcda,
  HhraParams,
  McdaWeights,
  ReceptorScenario,
} from '../models/hhraAndMcda';
import { PUB_COLORS } from './EditorialFigure';
import { Activity, ShieldAlert, ShieldCheck, SlidersHorizontal, Wind, X } from 'lucide-react';

interface HhraMcdaStudioModalProps {
  open: boolean;
  onClose: () => void;
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  baseDirectCost: number;
  initialTab?: 'hhra' | 'mcda';
}

export const HhraMcdaStudioModal: React.FC<HhraMcdaStudioModalProps> = ({
  open,
  onClose,
  site,
  jurisdiction,
  baseDirectCost,
  initialTab = 'hhra',
}) => {
  const [tab, setTab] = useState<'hhra' | 'mcda'>(initialTab);
  const [hhraParams, setHhraParams] = useState<HhraParams>({
    receptor: 'residential',
    gwConcFactor: 2.5,
    depthToGwM: 4.5,
    soilPermeabilityLog10: -11.0,
    slabCrackFraction: 0.001,
    exposureYears: 24,
    vaporMitigationEnabled: false,
  });

  const [weights, setWeights] = useState<McdaWeights>({
    costNpv: 30,
    carbonFootprint: 20,
    timeToClosure: 20,
    regulatoryCertainty: 30,
  });

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, initialTab, onClose]);

  const hhra = useMemo(
    () => computeHhraAndVaporIntrusion(site, jurisdiction, hhraParams),
    [site, jurisdiction, hhraParams]
  );

  const mcdaRows = useMemo(
    () => computeRemediationMcda(site, jurisdiction, baseDirectCost, weights),
    [site, jurisdiction, baseDirectCost, weights]
  );

  if (!open) return null;

  const topRemedy = mcdaRows[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hhra-mcda-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[#faf8f4] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2c2c2c] rounded-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#f4f1ea] dark:bg-[#1a1a1a] border-b border-[#cfc8bc] dark:border-[#2c2c2c] flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#9f1d35] dark:text-[#f87171]">
              Deterministic Exposure Science &amp; Remedy Selection Studio
            </div>
            <h2
              id="hhra-mcda-title"
              className="font-editorial text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-0.5"
            >
              Human Health Risk (HHRA / Vapor Intrusion) &amp; Remedy MCDA · {site.code}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[#524d46] dark:text-[#a8a298] hover:bg-[#e5dfd4] dark:hover:bg-[#2a2a2a]"
            aria-label="Close HHRA and MCDA studio"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="px-6 bg-[#efebe3] dark:bg-[#101010] border-b border-[#cfc8bc] dark:border-[#262626] flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('hhra')}
            className={`py-3 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap ${
              tab === 'hhra'
                ? 'border-[#9f1d35] text-[#18181b] dark:text-white'
                : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
            }`}
          >
            <Wind className="w-3.5 h-3.5" />
            Johnson-Ettinger Vapor Intrusion &amp; Multi-Pathway HHRA
          </button>
          <button
            type="button"
            onClick={() => setTab('mcda')}
            className={`py-3 text-xs font-semibold inline-flex items-center gap-1.5 border-b-2 whitespace-nowrap ${
              tab === 'mcda'
                ? 'border-[#9f1d35] text-[#18181b] dark:text-white'
                : 'border-transparent text-[#645f57] dark:text-[#9c968d] hover:text-[#18181b] dark:hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Remediation Technology Trade-Off Matrix (MCDA)
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'hhra' && (
            <>
              {/* Receptor & Physical Controls */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f4f1ea] dark:bg-[#191919] space-y-3.5 text-xs">
                  <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Receptor &amp; Sub-Slab Exposure Envelope
                  </div>

                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111] border border-[#cfc8bc] dark:border-[#2e2e2e] rounded">
                    {(
                      [
                        ['residential', 'Residential'],
                        ['commercial', 'Commercial'],
                        ['construction', 'Trench Worker'],
                      ] as [ReceptorScenario, string][]
                    ).map(([id, lbl]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setHhraParams((p) => ({ ...p, receptor: id }))}
                        className={`py-1.5 px-1.5 text-[11px] font-medium rounded whitespace-nowrap ${
                          hhraParams.receptor === id
                            ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111]'
                            : 'text-[#524d46] dark:text-[#9c968d]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Groundwater Multiplier (× C_crit)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {hhraParams.gwConcFactor.toFixed(1)}× ({hhra.gwConcMgL.toExponential(2)} mg/L)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={12}
                      step={0.2}
                      value={hhraParams.gwConcFactor}
                      onChange={(e) =>
                        setHhraParams((p) => ({ ...p, gwConcFactor: parseFloat(e.target.value) }))
                      }
                      className="sci-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Depth to Groundwater (L_T)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {hhraParams.depthToGwM.toFixed(1)} m
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1.5}
                      max={14}
                      step={0.5}
                      value={hhraParams.depthToGwM}
                      onChange={(e) =>
                        setHhraParams((p) => ({ ...p, depthToGwM: parseFloat(e.target.value) }))
                      }
                      className="sci-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Vadose Permeability log₁₀(k_v m²)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        10^{hhraParams.soilPermeabilityLog10.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-13}
                      max={-9.5}
                      step={0.25}
                      value={hhraParams.soilPermeabilityLog10}
                      onChange={(e) =>
                        setHhraParams((p) => ({
                          ...p,
                          soilPermeabilityLog10: parseFloat(e.target.value),
                        }))
                      }
                      className="sci-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Exposure Duration (ED)</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {hhraParams.exposureYears} yr
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={30}
                      step={1}
                      value={hhraParams.exposureYears}
                      onChange={(e) =>
                        setHhraParams((p) => ({ ...p, exposureYears: parseInt(e.target.value, 10) }))
                      }
                      className="sci-slider"
                    />
                  </div>

                  <label className="flex items-center gap-2 pt-2 border-t border-[#d6d0c4] dark:border-[#2c2c2c] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hhraParams.vaporMitigationEnabled}
                      onChange={(e) =>
                        setHhraParams((p) => ({ ...p, vaporMitigationEnabled: e.target.checked }))
                      }
                      className="accent-[#0f766e] h-4 w-4"
                    />
                    <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      Active Sub-Slab Depressurization (SSDS · 96% VI cut)
                    </span>
                  </label>
                </div>

                {/* HHRA Outputs */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
                      <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                        Non-Cancer Hazard Index (HI)
                      </div>
                      <div
                        className={`text-xl font-mono font-bold tabular-nums mt-0.5 ${
                          hhra.hazardIndex <= hhra.hiThreshold
                            ? 'text-[#0f766e] dark:text-[#34d399]'
                            : 'text-[#9f1d35] dark:text-[#f87171]'
                        }`}
                      >
                        {hhra.hazardIndex.toFixed(2)}
                      </div>
                      <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                        Statutory limit ≤ {hhra.hiThreshold.toFixed(1)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
                      <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                        Excess Cancer Risk (ELCR)
                      </div>
                      <div
                        className={`text-xl font-mono font-bold tabular-nums mt-0.5 ${
                          hhra.totalElcr <= hhra.elcrThreshold
                            ? 'text-[#0f766e] dark:text-[#34d399]'
                            : 'text-[#9f1d35] dark:text-[#f87171]'
                        }`}
                      >
                        {hhra.totalElcr.toExponential(2)}
                      </div>
                      <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                        Limit ≤ {hhra.elcrThreshold.toExponential(0)} ({jurisdiction.frameworkCode})
                      </div>
                    </div>
                    <div className="p-3.5 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-white dark:bg-[#18181b]">
                      <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                        J&amp;E Indoor Air Conc.
                      </div>
                      <div className="text-xl font-mono font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd] mt-0.5">
                        {hhra.indoorAirUgM3.toFixed(2)}{' '}
                        <span className="text-xs font-normal">µg/m³</span>
                      </div>
                      <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
                        α = {hhra.vaporAttenuationAlpha.toExponential(2)}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`px-4 py-2.5 rounded border flex items-center justify-between gap-3 text-xs ${
                      hhra.overallCompliant
                        ? 'border-[#0f766e]/40 bg-[#ecfdf5] dark:bg-[#0d241f] text-[#0f766e] dark:text-[#34d399]'
                        : 'border-[#9f1d35]/40 bg-[#fef2f2] dark:bg-[#2a1215] text-[#9f1d35] dark:text-[#f87171]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 font-semibold">
                      {hhra.overallCompliant ? (
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                      ) : (
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                      )}
                      {hhra.overallCompliant
                        ? 'Human Health Risk Acceptable Under Current Exposure Envelope'
                        : 'Statutory Remediation or Institutional Control Triggered (HI > 1 or ELCR > Limit)'}
                    </span>
                    <span className="font-mono text-[11px] shrink-0">
                      Dominant: {hhra.dominantPathway.split(' ')[0]}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-[#cfc8bc] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b]">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="bg-[#f4f1ea] dark:bg-[#1f1f1f] border-b border-[#cfc8bc] dark:border-[#2c2c2c] text-[11px] text-[#524d46] dark:text-[#a8a298]">
                          <th className="py-2.5 px-3 font-semibold">Exposure Pathway</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Intake (mg/kg-d)</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Hazard Quotient</th>
                          <th className="py-2.5 px-3 font-semibold text-right">ELCR</th>
                          <th className="py-2.5 px-3 font-semibold text-right">Verdict</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e5dfd4] dark:divide-[#262626]">
                        {hhra.pathways.map((row) => (
                          <tr key={row.pathway}>
                            <td className="py-2.5 px-3 font-medium text-[#18181b] dark:text-[#f3f1ec]">
                              {row.pathway}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#524d46] dark:text-[#a8a298]">
                              {row.intakeMgKgDay.toExponential(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                              {row.hq.toFixed(3)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              {row.elcr.toExponential(2)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-semibold">
                              {row.status === 'acceptable' ? (
                                <span className="text-[#0f766e] dark:text-[#34d399]">● PASS</span>
                              ) : (
                                <span className="text-[#9f1d35] dark:text-[#f87171]">✖ ACTION</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'mcda' && (
            <div className="space-y-5">
              {/* Weighting Sliders */}
              <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f4f1ea] dark:bg-[#191919] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                    Stakeholder Multi-Criteria Decision Weights (Normalized Automatically)
                  </span>
                  <span className="font-mono text-[11px] text-[#0f766e] dark:text-[#34d399]">
                    Recommended: {topRemedy.name} ({topRemedy.weightedScore.toFixed(1)} / 100)
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                  {(
                    [
                      ['costNpv', '30-Yr Lifecycle NPV', PUB_COLORS.prussian],
                      ['carbonFootprint', 'Scope 1–3 CO₂e Min.', PUB_COLORS.teal],
                      ['timeToClosure', 'Speed to Closure', PUB_COLORS.gold],
                      ['regulatoryCertainty', 'Statutory Certainty', PUB_COLORS.claret],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <div className="flex justify-between mb-1">
                        <span className="text-[#524d46] dark:text-[#a8a298]">{label}</span>
                        <span className="font-mono font-semibold tabular-nums">{weights[key]}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        value={weights[key]}
                        onChange={(e) =>
                          setWeights((w) => ({ ...w, [key]: parseInt(e.target.value, 10) }))
                        }
                        className="sci-slider"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Ranked MCDA Matrix */}
              <div className="overflow-x-auto border border-[#cfc8bc] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b]">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="bg-[#f4f1ea] dark:bg-[#1f1f1f] border-b border-[#cfc8bc] dark:border-[#2c2c2c] text-[11px] text-[#524d46] dark:text-[#a8a298]">
                      <th className="py-2.5 px-3 font-semibold">Rank &amp; Technology</th>
                      <th className="py-2.5 px-3 font-semibold text-right">30-Yr NPV</th>
                      <th className="py-2.5 px-3 font-semibold text-right">CO₂e (t)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Closure (yr)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Reg. Cert.</th>
                      <th className="py-2.5 px-3 font-semibold">Composite MCDA Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dfd4] dark:divide-[#262626]">
                    {mcdaRows.map((row, idx) => (
                      <tr
                        key={row.id}
                        className={idx === 0 ? 'bg-[#ecfdf5]/50 dark:bg-[#0d241f]/40' : ''}
                      >
                        <td className="py-3 px-3 align-top">
                          <div className="font-semibold text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-1.5">
                            <span className="font-mono text-[#9f1d35] dark:text-[#f87171]">
                              #{idx + 1}
                            </span>
                            <span>{row.name}</span>
                          </div>
                          <div className="text-[11px] text-[#645f57] dark:text-[#9c968d] mt-0.5">
                            {row.suitabilityNote}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                          {jurisdiction.currency} {Math.round(row.npvCost).toLocaleString()}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums align-top">
                          {row.co2eTonnes} t
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums align-top">
                          {row.yearsToClosure.toFixed(1)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums align-top">
                          {row.regulatoryCertaintyPct.toFixed(0)}%
                        </td>
                        <td className="py-3 px-3 align-top min-w-[170px]">
                          <div className="flex items-center justify-between font-mono text-[11px] mb-1">
                            <span className="font-bold text-[#18181b] dark:text-[#f3f1ec]">
                              {row.weightedScore.toFixed(1)}
                            </span>
                            <Activity className="w-3 h-3 text-[#0f766e]" />
                          </div>
                          <div className="w-full h-2 bg-[#ebe6dc] dark:bg-[#262626] rounded-xs overflow-hidden">
                            <div
                              className="h-full transition-all duration-200"
                              style={{
                                width: `${Math.max(4, row.weightedScore)}%`,
                                backgroundColor: idx === 0 ? PUB_COLORS.teal : PUB_COLORS.prussian,
                              }}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
