import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  buildCanonicalSubLots,
  CvarParams,
  FrontierNode,
  NataSubLot,
  solveCvarReuse,
} from '../models/cvarReuse';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { parseNataCsv, SAMPLE_NATA_CSV } from '../utils/reproducibility';
import {
  computeEvsiAnalysis,
  computePfasCopulaMixture,
  LabPreflightReport,
  runLabCsvPreflight,
} from '../models/advancedDecisionScience';
import {
  computeLifecycleCarbonLedger,
  downloadConsultingExcelWorkbook,
} from '../utils/financialCarbonLedger';
import { computeRemediationGantt } from '../models/mnaRedoxEraGantt';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { loadFirmBranding } from '../utils/brandingStore';
import {
  Check,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FlaskConical,
  Layers,
  Leaf,
  Pause,
  Pin,
  PinOff,
  Play,
  RotateCcw,
  Upload,
} from 'lucide-react';

interface CvarReuseModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  presetOverrides?: {
    riskAversionGamma?: number;
    lorMultiplier?: number;
    wassersteinRadius?: number;
  };
  presetRevision?: number;
  receipt?: string;
  personaMode?: 'research' | 'executive';
  onCascadeUpdate?: (info: {
    divertedShare: number;
    directCost: number;
    cvar95: number;
  }) => void;
  onOpenFieldRisk?: (tab: 'mna' | 'redox' | 'era' | 'gantt') => void;
  onOpenRemediationDesign?: (tab?: 'pt' | 'napl' | 'pfas' | 'sve') => void;
  onOpenPractitionerStudio?: (tab?: 'edd' | 'lithology' | 'screening' | 'boq') => void;
}

const DEFAULT_PARAMS: CvarParams = {
  volumeScale: 1.0,
  riskAversionGamma: 0.6,
  alpha: 0.95,
  lorMultiplier: 1.0,
  reuseBlendCap: 5.0,
  encapBlendCap: 15.0,
  allowL3Reuse: false,
  enforceBlendingCaps: true,
  wassersteinRadius: 0.0,
  customLots: null,
};

export const CvarReuseModule: React.FC<CvarReuseModuleProps> = React.memo(({
  site,
  jurisdiction,
  presetOverrides,
  presetRevision = 0,
  receipt,
  personaMode = 'research',
  onCascadeUpdate,
  onOpenFieldRisk,
  onOpenRemediationDesign,
  onOpenPractitionerStudio,
}) => {
  const [params, setParams] = useState<CvarParams>(DEFAULT_PARAMS);
  const [chartTab, setChartTab] = useState<'frontier' | 'censoring_panels' | 'latex'>('frontier');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [copiedLatex, setCopiedLatex] = useState(false);
  const [showLabEditor, setShowLabEditor] = useState(false);
  const [csvStatus, setCsvStatus] = useState<string | null>(null);
  const [csvPreflight, setCsvPreflight] = useState<LabPreflightReport | null>(null);
  const [sampleUnitCost, setSampleUnitCost] = useState(580);
  const [copulaRho, setCopulaRho] = useState(0.65);
  const [pinnedBaseline, setPinnedBaseline] = useState<{
    label: string;
    frontier: FrontierNode[];
    currentNode: FrontierNode;
  } | null>(null);
  const [isSweepingGamma, setIsSweepingGamma] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setParams((prev) => ({ ...prev, customLots: null }));
    setCsvStatus(null);
    setCsvPreflight(null);
  }, [site.id]);

  useEffect(() => {
    if (presetRevision > 0 && presetOverrides) {
      setParams((prev) => ({
        ...prev,
        riskAversionGamma: presetOverrides.riskAversionGamma ?? prev.riskAversionGamma,
        lorMultiplier: presetOverrides.lorMultiplier ?? prev.lorMultiplier,
        wassersteinRadius: presetOverrides.wassersteinRadius ?? prev.wassersteinRadius,
      }));
    }
  }, [presetRevision, presetOverrides]);

  const deferredParams = useDeferredValue(params);
  const deferredSampleUnitCost = useDeferredValue(sampleUnitCost);
  const deferredCopulaRho = useDeferredValue(copulaRho);

  const result = useMemo(
    () => solveCvarReuse(site, jurisdiction, deferredParams),
    [site, jurisdiction, deferredParams]
  );

  useEffect(() => {
    if (!onCascadeUpdate) return;
    const divertedShare =
      (result.currentNode.volReuseM3 + result.currentNode.volEncapM3) /
      Math.max(1, result.totalVolumeM3);
    onCascadeUpdate({
      divertedShare,
      directCost: result.currentNode.directCostAud,
      cvar95: result.currentNode.cvarAud,
    });
  }, [
    result.currentNode.volReuseM3,
    result.currentNode.volEncapM3,
    result.currentNode.directCostAud,
    result.currentNode.cvarAud,
    result.totalVolumeM3,
    onCascadeUpdate,
  ]);

  const evsiResult = useMemo(
    () => computeEvsiAnalysis(result, deferredParams.riskAversionGamma, deferredSampleUnitCost),
    [result, deferredParams.riskAversionGamma, deferredSampleUnitCost]
  );

  const copulaResult = useMemo(
    () => computePfasCopulaMixture(result, jurisdiction, deferredCopulaRho),
    [result, jurisdiction, deferredCopulaRho]
  );

  // Direct binding to currentNode avoids 18x full-component rAF re-renders per option click
  const animNode = result.currentNode;

  // Optional Play/Pause smooth gamma sweep across the Pareto frontier
  useEffect(() => {
    if (!isSweepingGamma) return;
    const timer = window.setInterval(() => {
      setParams((p) => {
        const next = p.riskAversionGamma + 0.15;
        return {
          ...p,
          riskAversionGamma: next > 4.2 ? 0.0 : Number(next.toFixed(2)),
        };
      });
    }, 340);
    return () => window.clearInterval(timer);
  }, [isSweepingGamma]);

  const handleUploadCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const preflight = runLabCsvPreflight(text);
      setCsvPreflight(preflight);
      const parsed = parseNataCsv(text);
      if (parsed.error) {
        setCsvStatus(`CSV Error: ${parsed.error}`);
        return;
      }
      const { lots: canonical } = buildCanonicalSubLots(site, params.volumeScale, params.allowL3Reuse);
      const merged: NataSubLot[] = canonical.map((baseLot, idx) => {
        const inc = parsed.lots[idx];
        if (!inc) return baseLot;
        return {
          ...baseLot,
          id: inc.id || baseLot.id,
          label: `${inc.id || baseLot.id} (Custom NATA CSV)`,
          volumeM3: inc.volumeM3,
          obs: inc.obs,
          lor: inc.lor,
          detected: inc.detected,
        };
      });
      setParams((p) => ({ ...p, customLots: merged }));
      setCsvStatus(`Loaded ${file.name} · ${preflight.detectedFormat} (${preflight.totalReadings} rows)`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_NATA_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'telluris_sample_nata_stockpile.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateLotReadings = (lotIdx: number, rawText: string) => {
    const tokens = rawText
      .split(',')
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return;
    const obs: number[] = [];
    const lor: number[] = [];
    const detected: number[] = [];
    for (const tok of tokens) {
      const isCens = tok.startsWith('<');
      const num = parseFloat(tok.replace(/^<\s*/, ''));
      if (!Number.isFinite(num) || num <= 0) continue;
      obs.push(num);
      lor.push(isCens ? num : Math.min(1.0, num));
      detected.push(isCens ? 0 : 1);
    }
    if (obs.length === 0) return;
    setParams((prev) => {
      const baseLots =
        prev.customLots ?? buildCanonicalSubLots(site, prev.volumeScale, prev.allowL3Reuse).lots;
      const next = baseLots.map((l, i) =>
        i === lotIdx ? { ...l, obs, lor, detected } : l
      );
      return { ...prev, customLots: next };
    });
  };

  const handleUpdateLotVolume = (lotIdx: number, vol: number) => {
    if (!Number.isFinite(vol) || vol < 10) return;
    setParams((prev) => {
      const baseLots =
        prev.customLots ?? buildCanonicalSubLots(site, prev.volumeScale, prev.allowL3Reuse).lots;
      const next = baseLots.map((l, i) => (i === lotIdx ? { ...l, volumeM3: vol } : l));
      return { ...prev, customLots: next };
    });
  };

  // Monograph Pareto SVG geometry
  const W = 760;
  const H = 310;
  const pad = { top: 38, right: 32, bottom: 48, left: 72 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const minCost = Math.min(...result.frontier.map((n) => n.directCostAud)) * 0.95;
  const maxCost = Math.max(...result.frontier.map((n) => n.directCostAud), minCost + 1000) * 1.04;
  const minCvar = 0;
  const maxCvar = Math.max(...result.frontier.map((n) => n.cvarAud), 500) * 1.15;

  const xForCost = (c: number) =>
    pad.left + ((c - minCost) / Math.max(1, maxCost - minCost)) * plotW;
  const yForCvar = (v: number) =>
    pad.top + ((maxCvar - v) / Math.max(1, maxCvar - minCvar)) * plotH;

  const frontierPath = result.frontier
    .map(
      (n, i) =>
        `${i === 0 ? 'M' : 'L'} ${xForCost(n.directCostAud).toFixed(1)} ${yForCvar(n.cvarAud).toFixed(1)}`
    )
    .join(' ');

  const activeHoverNode: FrontierNode =
    hoveredIdx !== null && result.frontier[hoveredIdx]
      ? result.frontier[hoveredIdx]
      : result.currentNode;

  const kneeNode = result.frontier.find((n) => n.isKnee) ?? result.currentNode;
  const kneeX = xForCost(kneeNode.directCostAud);
  const kneeY = yForCvar(kneeNode.cvarAud);

  // Animated active operating point & clipped supporting hyperplane (Cost + gamma * CVaR = Obj*)
  const animX = Math.max(pad.left, Math.min(W - pad.right, xForCost(animNode.directCostAud)));
  const animY = Math.max(pad.top, Math.min(H - pad.bottom, yForCvar(animNode.cvarAud)));

  // Active traversed arc from risk-neutral (gamma=0) up to current animated operating point
  const activeTrailPath = useMemo(() => {
    const pts: string[] = [];
    for (const n of result.frontier) {
      if (n.gamma <= animNode.gamma + 1e-6) {
        pts.push(
          `${pts.length === 0 ? 'M' : 'L'} ${xForCost(n.directCostAud).toFixed(1)} ${yForCvar(n.cvarAud).toFixed(1)}`
        );
      }
    }
    pts.push(`${pts.length === 0 ? 'M' : 'L'} ${animX.toFixed(1)} ${animY.toFixed(1)}`);
    return pts.join(' ');
  }, [result.frontier, animNode.gamma, animX, animY, minCost, maxCost, maxCvar]);

  // Iso-objective supporting hyperplane segment clipped cleanly to the plot box
  const tangentLine = useMemo(() => {
    const g = animNode.gamma;
    const c0 = animNode.directCostAud;
    const v0 = animNode.cvarAud;
    if (g < 0.02) {
      return { x1: animX, y1: pad.top + 6, x2: animX, y2: H - pad.bottom - 2 };
    }
    const obj = c0 + g * v0;
    const candidates: Array<[number, number]> = [];
    // Intersections with left/right cost bounds
    const vAtMinC = (obj - minCost) / g;
    if (vAtMinC >= minCvar && vAtMinC <= maxCvar) candidates.push([xForCost(minCost), yForCvar(vAtMinC)]);
    const vAtMaxC = (obj - maxCost) / g;
    if (vAtMaxC >= minCvar && vAtMaxC <= maxCvar) candidates.push([xForCost(maxCost), yForCvar(vAtMaxC)]);
    // Intersections with bottom/top CVaR bounds
    const cAtMinV = obj - g * minCvar;
    if (cAtMinV >= minCost && cAtMinV <= maxCost) candidates.push([xForCost(cAtMinV), yForCvar(minCvar)]);
    const cAtMaxV = obj - g * maxCvar;
    if (cAtMaxV >= minCost && cAtMaxV <= maxCost) candidates.push([xForCost(cAtMaxV), yForCvar(maxCvar)]);

    if (candidates.length >= 2) {
      // Shorten the tangent line symmetrically around (animX, animY) for clean editorial legibility
      const [p1, p2] = [candidates[0], candidates[candidates.length - 1]];
      const dx = p2[0] - p1[0];
      const dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const halfSpan = Math.min(82, len * 0.42);
      return {
        x1: Math.max(pad.left, Math.min(W - pad.right, animX - ux * halfSpan)),
        y1: Math.max(pad.top, Math.min(H - pad.bottom, animY - uy * halfSpan)),
        x2: Math.max(pad.left, Math.min(W - pad.right, animX + ux * halfSpan)),
        y2: Math.max(pad.top, Math.min(H - pad.bottom, animY + uy * halfSpan)),
      };
    }
    return null;
  }, [animNode.gamma, animNode.directCostAud, animNode.cvarAud, animX, animY, minCost, maxCost, maxCvar]);

  const handleDownloadCsv = () => {
    const header = [
      'censoring_regime',
      'lor_multiplier',
      'censoring_rate',
      'gamma',
      'direct_cost_aud',
      'cvar_95_aud',
      'total_objective_aud',
      'vol_beneficial_reuse_m3',
      'vol_encapsulated_fill_m3',
      'vol_landfill_m3',
      'shadow_price_beneficial_reuse',
      'shadow_price_encapsulated_fill',
      'is_knee',
    ];
    const rows: string[] = [header.join(',')];
    for (const panel of result.regimePanels) {
      for (const n of panel.frontier) {
        rows.push(
          [
            panel.regimeLabel,
            panel.lorMultiplier.toFixed(1),
            panel.censoringRate.toFixed(4),
            n.gamma.toFixed(3),
            n.directCostAud.toFixed(2),
            n.cvarAud.toFixed(2),
            n.totalObjectiveAud.toFixed(2),
            n.volReuseM3.toFixed(2),
            n.volEncapM3.toFixed(2),
            n.volLandfillM3.toFixed(2),
            n.shadowPriceReuse.toFixed(4),
            n.shadowPriceEncap.toFixed(4),
            n.isKnee ? 'true' : 'false',
          ].join(',')
        );
      }
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pareto_frontier_${site.code.toLowerCase()}_${jurisdiction.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLatex = () => {
    navigator.clipboard?.writeText(result.latexTable);
    setCopiedLatex(true);
    window.setTimeout(() => setCopiedLatex(false), 1800);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
      {/* Left Optimization Parameter Rail */}
      <aside className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div>
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Tobit-CVaR LP Controls
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              {result.totalVolumeM3.toFixed(0)} m³ stockpile · 3 strata (L1–L3)
            </p>
          </div>
          <button
            type="button"
            onClick={() => setParams(DEFAULT_PARAMS)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c2b8] hover:text-[#18181b] dark:hover:text-white border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div className="space-y-5">
          {/* Risk Aversion Weight Gamma */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="cvar-gamma" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Risk-Aversion Weight (<MathEquation latex="\gamma" />)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
                  {params.riskAversionGamma.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => setIsSweepingGamma((v) => !v)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-[#b91c1c] dark:text-[#f87171] border border-[#b91c1c]/30 dark:border-[#dc2626]/40 bg-[#b91c1c]/10 rounded hover:bg-[#b91c1c]/20 transition-colors whitespace-nowrap shrink-0"
                  title="Smoothly sweep gamma along the Pareto frontier"
                >
                  {isSweepingGamma ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  {isSweepingGamma ? 'Pause' : 'Sweep'}
                </button>
              </div>
            </div>
            <input
              id="cvar-gamma"
              type="range"
              min={0}
              max={4.2}
              step={0.05}
              value={params.riskAversionGamma}
              onChange={(e) => {
                setIsSweepingGamma(false);
                setParams((p) => ({ ...p, riskAversionGamma: parseFloat(e.target.value) }));
              }}
              className="sci-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#716b63] dark:text-[#8c867e] mt-1">
              <span>0.0 (Risk-neutral)</span>
              <button
                type="button"
                onClick={() => {
                  setIsSweepingGamma(false);
                  setParams((p) => ({ ...p, riskAversionGamma: Number(kneeNode.gamma.toFixed(2)) }));
                }}
                className="text-[#b91c1c] dark:text-[#f87171] hover:underline font-medium"
              >
                Snap Knee ({kneeNode.gamma.toFixed(2)})
              </button>
            </div>
          </div>

          {/* Confidence Level Alpha */}
          <div>
            <div className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc] mb-1.5">
              CVaR Tail Confidence (<MathEquation latex="\alpha" />)
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md">
              {[0.9, 0.95, 0.99].map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, alpha: a }))}
                  className={`py-1.5 text-xs font-mono font-medium rounded transition-colors ${
                    params.alpha === a
                      ? 'bg-[#b91c1c] text-white'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                  }`}
                >
                  {(a * 100).toFixed(0)}%
                </button>
              ))}
            </div>
          </div>

          {/* LOR Censoring Sensitivity Regime */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <span className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                LOR Censoring Regime
              </span>
              <span className="font-mono tabular-nums text-xs text-[#645f57] dark:text-[#9c968d]">
                {(result.censoringRate * 100).toFixed(0)}% &lt;LOR
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md">
              {[
                { mult: 1.0, label: '1.0× Base' },
                { mult: 1.5, label: '1.5× LOR' },
                { mult: 2.0, label: '2.0× LOR' },
              ].map((reg) => (
                <button
                  key={reg.mult}
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, lorMultiplier: reg.mult }))}
                  className={`py-1.5 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap ${
                    params.lorMultiplier === reg.mult
                      ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f]'
                      : 'text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white'
                  }`}
                >
                  {reg.label}
                </button>
              ))}
            </div>
          </div>

          {/* Stockpile Scale */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="cvar-vol" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Total Stockpile Volume (<MathEquation latex="V" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {(300 * params.volumeScale).toFixed(0)} m³
              </span>
            </div>
            <input
              id="cvar-vol"
              type="range"
              min={1}
              max={5}
              step={0.5}
              value={params.volumeScale}
              onChange={(e) =>
                setParams((p) => ({ ...p, volumeScale: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
          </div>

          {/* Wasserstein Distributionally Robust Ambiguity Radius */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="cvar-dro" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Wasserstein DRO Radius (<MathEquation latex="\varepsilon_W" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {(params.wassersteinRadius ?? 0).toFixed(2)}
              </span>
            </div>
            <input
              id="cvar-dro"
              type="range"
              min={0}
              max={0.35}
              step={0.01}
              value={params.wassersteinRadius ?? 0}
              onChange={(e) =>
                setParams((p) => ({ ...p, wassersteinRadius: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
            <div className="flex justify-between text-[11px] font-mono text-[#716b63] dark:text-[#8c867e] mt-1">
              <span>0.00 (Nominal)</span>
              <span>0.35 (Worst-Case Ball)</span>
            </div>
          </div>

          {/* Blending Cap Beneficial Reuse */}
          <div>
            <div className="flex items-baseline justify-between mb-1.5">
              <label htmlFor="cvar-cap-reuse" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
                Reuse Ceiling (<MathEquation latex="\bar{\tau}_{\text{reuse}}" />)
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                {(params.reuseBlendCap * jurisdiction.soilReuseMultiplier).toFixed(1)} {result.unit}
              </span>
            </div>
            <input
              id="cvar-cap-reuse"
              type="range"
              min={2.5}
              max={10.0}
              step={0.5}
              value={params.reuseBlendCap}
              onChange={(e) =>
                setParams((p) => ({ ...p, reuseBlendCap: parseFloat(e.target.value) }))
              }
              className="sci-slider"
            />
          </div>
        </div>

        {/* Custom NATA / EDWizard Data Ingestion */}
        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
              Custom NATA Lab Data
            </span>
            {params.customLots && (
              <button
                type="button"
                onClick={() => {
                  setParams((p) => ({ ...p, customLots: null }));
                  setCsvStatus(null);
                }}
                className="text-[11px] font-medium text-[#b91c1c] dark:text-[#f87171] hover:underline"
              >
                Reset Lots
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleUploadCsv}
            className="hidden"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#f87171]" />
              Upload CSV
            </button>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c2b8] bg-[#f8f5ef] dark:bg-[#1e1e1e] border border-[#cfc8bc] dark:border-[#333333] rounded hover:text-[#18181b] dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Sample CSV
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowLabEditor((v) => !v)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#18181b] dark:text-[#f3f1ec] bg-[#e8e3dc] dark:bg-[#222222] border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c] transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            {showLabEditor ? 'Hide Inline Sub-Lot Editor' : 'Edit Sub-Lot Lab Readings'}
          </button>
          {csvStatus && (
            <div className="space-y-1">
              <p className="text-[11px] font-mono text-[#0f766e] dark:text-[#34d399]">{csvStatus}</p>
              {csvPreflight && csvPreflight.warnings.length > 0 && (
                <ul className="space-y-0.5 text-[10px] text-[#b07d2b] dark:text-[#fbbf24]">
                  {csvPreflight.warnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Regulatory Guardrail Switches */}
        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2.5">
          <div className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
            Regulatory Constraints
          </div>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Enforce mass-balance caps <MathEquation latex="\bar{\tau}_r" /></span>
            <input
              type="checkbox"
              checked={params.enforceBlendingCaps}
              onChange={(e) =>
                setParams((p) => ({ ...p, enforceBlendingCaps: e.target.checked }))
              }
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-[#3f3f46] dark:text-[#d4d0c8] cursor-pointer py-1">
            <span>Permit L3 in unencapsulated reuse</span>
            <input
              type="checkbox"
              checked={params.allowL3Reuse}
              onChange={(e) => setParams((p) => ({ ...p, allowL3Reuse: e.target.checked }))}
              className="accent-[#b91c1c] h-4 w-4"
            />
          </label>
          <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] leading-relaxed">
            {jurisdiction.blendingLegalNote}
          </p>
        </div>

        {/* Live Pytest Invariant Guardrails */}
        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
              LP Contract Guardrails
            </span>
            <span className="text-[11px] font-mono text-[#0f766e] dark:text-[#34d399] font-medium">
              {result.checks.filter((c) => c.passed).length}/{result.checks.length} PASS
            </span>
          </div>
          <ul className="space-y-1.5 text-[11px]">
            {result.checks.map((chk) => (
              <li key={chk.id} className="flex items-start justify-between gap-2">
                <span className="text-[#524d46] dark:text-[#a8a298]">{chk.name}</span>
                <span
                  className={`font-mono font-medium shrink-0 ${
                    chk.passed
                      ? 'text-[#0f766e] dark:text-[#34d399]'
                      : 'text-[#9f1d35] dark:text-[#f87171]'
                  }`}
                >
                  {chk.passed ? '● OK' : '✖ FAIL'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      {/* Right Main Analytical Stage */}
      <div className="space-y-6 min-w-0">
        {/* Formal Specification Header with Publication-Grade KaTeX Equations (3) & (4) */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Model C · Python scipy/HiGHS · Tobit-Lognormal Laplace Posterior · pareto_frontier.parquet
            </div>
            <h1 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Two-Stage Stochastic CVaR Beneficial Reuse &amp; Shadow-Price Engine
            </h1>
          </div>

          {personaMode === 'executive' ? (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
              <strong className="text-[#18181b] dark:text-white">Executive Decision Brief:</strong>{' '}
              Routing {result.currentNode.volReuseM3.toFixed(0)} m³ to beneficial reuse and{' '}
              {result.currentNode.volEncapM3.toFixed(0)} m³ to encapsulated fill saves{' '}
              <strong className="font-mono text-[#0f766e] dark:text-[#34d399]">
                {(result.savingsVsLandfillAud / 1000).toFixed(1)}k {result.currency} ({result.savingsPct.toFixed(1)}%)
              </strong>{' '}
              versus binary landfill disposal while pricing worst-5% regulatory clawback exposure at{' '}
              <strong className="font-mono">
                {(result.currentNode.cvarAud / 1000).toFixed(2)}k {result.currency}
              </strong>. {evsiResult.recommendation}
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <MathEquation
                displayMode
                equationNumber="(3)"
                label="Rockafellar–Uryasev Linearized CVaR Program"
                latex="\min_{\mathbf{x},\boldsymbol{\eta},\mathbf{z}} \sum_{b=1}^{B}\sum_{r=1}^{R} \bar{c}_{b,r} x_{b,r} + \gamma \sum_{r=1}^{R}\!\left(\eta_r + \frac{1}{(1-\alpha)S}\sum_{s=1}^{S} z_{s,r}\right)"
              />
              <MathEquation
                displayMode
                equationNumber="(4)"
                label="Left-Censored Tobit-Lognormal Sub-Lot Log-Likelihood"
                latex="\log L(\mu_b,\psi_b) = \sum_{d_{b,i}=1}\!\left[\log\phi\!\left(\frac{w_{b,i}-\mu_b}{e^{\psi_b}}\right)-\psi_b\right] + \sum_{d_{b,i}=0}\log\Phi\!\left(\frac{\ell_{b,i}-\mu_b}{e^{\psi_b}}\right)"
              />
            </div>
          )}

          {/* 4-Column KPI Strip with Live f(x) Formula Inspectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <FormulaInspectorCard
              label="Optimal Direct Cost"
              value={`${(result.currentNode.directCostAud / 1000).toFixed(1)}k ${result.currency}`}
              sublabel={`Saves ${(result.savingsVsLandfillAud / 1000).toFixed(1)}k (${result.savingsPct.toFixed(1)}%) vs landfill`}
              valueClassName="text-[#0f766e] dark:text-[#34d399]"
              formulaExpr="\mathrm{Cost} = \sum_{b,p} c_p \, x_{b,p} \quad \text{s.t.} \quad \sum_p x_{b,p} = V_b"
              equationNumber="(C.1)"
              inputs={[
                { symbol: 'V_{\\mathrm{tot}}', label: 'Stockpile', value: `${result.totalVolumeM3.toFixed(0)} m³` },
                { symbol: 'C_{\\mathrm{LF}}', label: 'All-Landfill', value: `${(result.naiveLandfillCostAud / 1000).toFixed(1)}k` },
              ]}
              sensitivityDriver="Reuse blend cap & sub-lot censoring rate"
              sourceModel="Model C · DRO-CVaR LP"
            />
            <FormulaInspectorCard
              label={`${(params.alpha * 100).toFixed(0)}% Tail Liability CVaR`}
              value={`${(result.currentNode.cvarAud / 1000).toFixed(2)}k ${result.currency}`}
              sublabel={`Total Obj: ${(result.currentNode.totalObjectiveAud / 1000).toFixed(1)}k ${result.currency}`}
              formulaExpr="\mathrm{CVaR}_{\alpha} = \eta + \frac{1}{(1-\alpha)S}\sum_{s=1}^{S}\!\left[L_s(\mathbf{x}) - \eta\right]_+ + \varepsilon_W \|\mathbf{x}\|_2"
              equationNumber="(C.2)"
              inputs={[
                { symbol: '\\gamma', label: 'Risk Aversion', value: params.riskAversionGamma.toFixed(2) },
                { symbol: '\\varepsilon_W', label: 'Wasserstein', value: (params.wassersteinRadius ?? 0).toFixed(2) },
              ]}
              sensitivityDriver="Risk aversion γ & Wasserstein ambiguity ε_W"
              sourceModel="Rockafellar-Uryasev"
            />
            <FormulaInspectorCard
              label="Reuse Blending Shadow Price"
              value={`${result.currentNode.shadowPriceReuse.toFixed(2)} ${result.currency}/u`}
              sublabel={`Encap dual: ${result.currentNode.shadowPriceEncap.toFixed(2)}`}
              valueClassName="text-[#b91c1c] dark:text-[#f87171]"
              formulaExpr="\lambda_{\mathrm{reuse}} = -\frac{\partial J^*(\mathbf{x})}{\partial \bar{\tau}_{\mathrm{reuse}}}"
              equationNumber="(C.3)"
              inputs={[
                { symbol: '\\bar{\\tau}_{\\mathrm{reuse}}', label: 'Reuse Ceiling', value: `${params.reuseBlendCap.toFixed(1)} ${result.unit}` },
                { symbol: '\\bar{\\tau}_{\\mathrm{encap}}', label: 'Encap Ceiling', value: `${params.encapBlendCap.toFixed(1)} ${result.unit}` },
              ]}
              sensitivityDriver="Statutory End-of-Waste threshold"
              sourceModel="LP Dual Sensitivity"
            />
            <FormulaInspectorCard
              label="Diverted from Landfill"
              value={`${(((result.currentNode.volReuseM3 + result.currentNode.volEncapM3) / Math.max(1, result.totalVolumeM3)) * 100).toFixed(0)}%`}
              sublabel={`${(result.currentNode.volReuseM3 + result.currentNode.volEncapM3).toFixed(0)} m³ · Knee γ = ${kneeNode.gamma.toFixed(2)}`}
              formulaExpr="\mathrm{Divert}_{\%} = 100 \cdot \frac{V_{\mathrm{reuse}} + V_{\mathrm{encap}}}{V_{\mathrm{total}}}"
              equationNumber="(C.4)"
              inputs={[
                { symbol: 'V_{\\mathrm{reuse}}', label: 'Beneficial Reuse', value: `${result.currentNode.volReuseM3.toFixed(0)} m³` },
                { symbol: 'V_{\\mathrm{encap}}', label: 'Encap Fill', value: `${result.currentNode.volEncapM3.toFixed(0)} m³` },
              ]}
              sensitivityDriver="Sub-lot L2 posterior upper tail"
              sourceModel="Mass Balance"
            />
          </div>
        </section>

        {/* Publication Figure */}
        <EditorialFigure
          kicker={`TELLURIS CLM · STOCHASTIC BENEFICIAL REUSE · ${result.totalVolumeM3.toFixed(0)} M³ STOCKPILE`}
          title="Direct Cost vs. Tail-Liability DRO-CVaR Pareto Frontier & Volume Allocation"
          subtitle={`Rockafellar–Uryasev LP across 3 stratified sub-lots (L1–L3, ${(result.censoringRate * 100).toFixed(0)}% <LOR, α = ${params.alpha.toFixed(2)}, ε_W = ${(params.wassersteinRadius ?? 0).toFixed(2)}) on Tobit-lognormal posterior draws.`}
          sourceNote={`Source: Telluris CLM Tobit-CVaR Engine (${site.code} · ${jurisdiction.shortName})`}
          methodNote="scipy/HiGHS linearized DRO-CVaR · Knee via max normalized endpoint distance · 300 DPI plate"
          exportFilename={`fig_cvar_pareto_${site.code.toLowerCase()}`}
          receipt={receipt}
          toolbarRight={
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setPinnedBaseline((prev) =>
                    prev
                      ? null
                      : {
                          label: `γ=${params.riskAversionGamma.toFixed(2)}, ε=${(params.wassersteinRadius ?? 0).toFixed(2)}`,
                          frontier: result.frontier,
                          currentNode: result.currentNode,
                        }
                  )
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded transition-colors whitespace-nowrap shrink-0 ${
                  pinnedBaseline
                    ? 'bg-[#0f172a] text-white border-[#0f172a]'
                    : 'text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border-[#d6d3cb]'
                }`}
              >
                {pinnedBaseline ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5 text-[#9a7332]" />}
                {pinnedBaseline ? 'Clear Pin' : 'Pin Baseline'}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] hover:bg-[#f1eee6] border border-[#d6d3cb] rounded transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-[#475569]" />
                Export CSV
              </button>
            </div>
          }
        >
          {/* Sub-view Switcher inside White Canvas */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-1 p-1 bg-[#f9f8f4] border border-[#d6d3cb] rounded">
              <button
                type="button"
                onClick={() => setChartTab('frontier')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartTab === 'frontier'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                Pareto Frontier &amp; Allocation
              </button>
              <button
                type="button"
                onClick={() => setChartTab('censoring_panels')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartTab === 'censoring_panels'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                LOR Censoring Regimes (3 Panels)
              </button>
              <button
                type="button"
                onClick={() => setChartTab('latex')}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  chartTab === 'latex'
                    ? 'bg-[#0f172a] text-white'
                    : 'text-[#475569] hover:text-[#0f172a]'
                }`}
              >
                LaTeX Booktabs Table
              </button>
            </div>
          </div>

          {chartTab === 'frontier' && (
            <div className="space-y-6">
              {/* Panel A: Direct Cost vs CVaR Pareto Frontier */}
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${W} ${H}`}
                  className="w-full h-auto min-w-[580px] select-none cursor-crosshair"
                  onMouseLeave={() => setHoveredIdx(null)}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const sx = ((e.clientX - rect.left) / rect.width) * W;
                    const sy = ((e.clientY - rect.top) / rect.height) * H;
                    let bestIdx = 0;
                    let bestDist = Infinity;
                    result.frontier.forEach((node, idx) => {
                      const d = Math.hypot(xForCost(node.directCostAud) - sx, yForCvar(node.cvarAud) - sy);
                      if (d < bestDist) {
                        bestDist = d;
                        bestIdx = idx;
                      }
                    });
                    setHoveredIdx(bestIdx);
                  }}
                >
                  <text
                    x={pad.left}
                    y={16}
                    className="font-editorial font-bold text-[12px]"
                    fill={PUB_COLORS.obsidian}
                  >
                    A. Cost vs. {(params.alpha * 100).toFixed(0)}% Tail-Liability CVaR Frontier (Click any node to set γ)
                  </text>

                  {/* Light horizontal gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1.0].map((f) => {
                    const val = minCvar + f * (maxCvar - minCvar);
                    const y = yForCvar(val);
                    return (
                      <g key={f}>
                        <line
                          x1={pad.left}
                          y1={y}
                          x2={W - pad.right}
                          y2={y}
                          stroke={PUB_COLORS.grid}
                          strokeWidth={0.7}
                          strokeDasharray="2.5 2.5"
                        />
                        <text
                          x={pad.left - 10}
                          y={y + 4}
                          textAnchor="end"
                          fill={PUB_COLORS.footer}
                          className="font-mono text-[10.5px]"
                        >
                          {(val / 1000).toFixed(1)}k
                        </text>
                      </g>
                    );
                  })}

                  {/* X ticks */}
                  {[0, 0.25, 0.5, 0.75, 1.0].map((f) => {
                    const val = minCost + f * (maxCost - minCost);
                    const x = xForCost(val);
                    return (
                      <g key={f}>
                        <line
                          x1={x}
                          y1={H - pad.bottom}
                          x2={x}
                          y2={H - pad.bottom + 4}
                          stroke={PUB_COLORS.spine}
                          strokeWidth={0.85}
                        />
                        <text
                          x={x}
                          y={H - pad.bottom + 18}
                          textAnchor="middle"
                          fill={PUB_COLORS.footer}
                          className="font-mono text-[10.5px]"
                        >
                          {(val / 1000).toFixed(1)}k
                        </text>
                      </g>
                    );
                  })}

                  {/* Left & Bottom Spines Only */}
                  <line
                    x1={pad.left}
                    y1={pad.top}
                    x2={pad.left}
                    y2={H - pad.bottom}
                    stroke={PUB_COLORS.spine}
                    strokeWidth={0.85}
                  />
                  <line
                    x1={pad.left}
                    y1={H - pad.bottom}
                    x2={W - pad.right}
                    y2={H - pad.bottom}
                    stroke={PUB_COLORS.spine}
                    strokeWidth={0.85}
                  />

                  {/* Pinned Counterfactual Baseline Pareto Frontier (dashed Antique Gold) */}
                  {pinnedBaseline && (
                    <path
                      d={pinnedBaseline.frontier
                        .map(
                          (n, i) =>
                            `${i === 0 ? 'M' : 'L'} ${xForCost(n.directCostAud).toFixed(1)} ${yForCvar(n.cvarAud).toFixed(1)}`
                        )
                        .join(' ')}
                      fill="none"
                      stroke={PUB_COLORS.gold}
                      strokeWidth={1.9}
                      strokeDasharray="5 3"
                    />
                  )}

                  {/* Proposed Pareto Frontier Curve in Royal Prussian Blue */}
                  <path
                    d={frontierPath}
                    fill="none"
                    stroke={PUB_COLORS.prussian}
                    strokeOpacity={0.35}
                    strokeWidth={2.2}
                  />

                  {/* Smoothly Animated Active Frontier Segment up to current gamma */}
                  <path
                    d={activeTrailPath}
                    fill="none"
                    stroke={PUB_COLORS.prussian}
                    strokeWidth={2.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Smoothly Rotating Iso-Objective Supporting Hyperplane (Cost + gamma * CVaR = Obj*) */}
                  {tangentLine && (
                    <line
                      x1={tangentLine.x1}
                      y1={tangentLine.y1}
                      x2={tangentLine.x2}
                      y2={tangentLine.y2}
                      stroke={PUB_COLORS.claret}
                      strokeOpacity={0.55}
                      strokeWidth={1.35}
                      strokeDasharray="4 3"
                    />
                  )}

                  {/* Smoothly Sliding Axis Projection Guides & Axis Callouts for Active Point */}
                  <g className="pointer-events-none">
                    <line
                      x1={animX}
                      y1={animY}
                      x2={animX}
                      y2={H - pad.bottom}
                      stroke={PUB_COLORS.claret}
                      strokeOpacity={0.42}
                      strokeWidth={1}
                      strokeDasharray="2.5 2.5"
                    />
                    <line
                      x1={pad.left}
                      y1={animY}
                      x2={animX}
                      y2={animY}
                      stroke={PUB_COLORS.claret}
                      strokeOpacity={0.42}
                      strokeWidth={1}
                      strokeDasharray="2.5 2.5"
                    />
                    {/* Sliding X-Axis Cost Readout */}
                    <g transform={`translate(${animX}, ${H - pad.bottom + 4})`}>
                      <rect
                        x={-24}
                        y={2}
                        width={48}
                        height={15}
                        rx={2}
                        fill={PUB_COLORS.claret}
                      />
                      <text
                        x={0}
                        y={12.5}
                        textAnchor="middle"
                        fill="#ffffff"
                        className="font-mono tabular-nums text-[9.5px] font-semibold"
                      >
                        {(animNode.directCostAud / 1000).toFixed(1)}k
                      </text>
                    </g>
                    {/* Sliding Y-Axis CVaR Readout */}
                    <g transform={`translate(${pad.left - 6}, ${animY})`}>
                      <rect
                        x={-46}
                        y={-8}
                        width={44}
                        height={15}
                        rx={2}
                        fill={PUB_COLORS.claret}
                      />
                      <text
                        x={-24}
                        y={2.5}
                        textAnchor="middle"
                        fill="#ffffff"
                        className="font-mono tabular-nums text-[9.5px] font-semibold"
                      >
                        {(animNode.cvarAud / 1000).toFixed(1)}k
                      </text>
                    </g>
                  </g>

                  {/* White-bordered Editorial Knee Callout Pill with Leader Arrow */}
                  <g>
                    <line
                      x1={kneeX + 6}
                      y1={kneeY - 6}
                      x2={Math.min(W - 195, kneeX + 42)}
                      y2={Math.max(pad.top + 28, kneeY - 38)}
                      stroke={PUB_COLORS.hairlineGold}
                      strokeWidth={0.95}
                    />
                    <rect
                      x={Math.min(W - 210, kneeX + 34)}
                      y={Math.max(pad.top + 8, kneeY - 58)}
                      width={172}
                      height={24}
                      rx={3}
                      fill="#ffffff"
                      stroke={PUB_COLORS.hairlineGold}
                      strokeWidth={0.9}
                    />
                    <text
                      x={Math.min(W - 210, kneeX + 34) + 86}
                      y={Math.max(pad.top + 8, kneeY - 58) + 15.5}
                      textAnchor="middle"
                      fill={PUB_COLORS.gold}
                      className="font-mono text-[10px] font-semibold"
                    >
                      Pareto Knee (γ = {kneeNode.gamma.toFixed(2)})
                    </text>
                  </g>

                  {/* White-Centered Frontier Grid Nodes */}
                  {result.frontier.map((n, idx) => {
                    const cx = xForCost(n.directCostAud);
                    const cy = yForCvar(n.cvarAud);
                    const isHov = hoveredIdx === idx;
                    return (
                      <g
                        key={`${n.gamma}-${idx}`}
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onClick={() => {
                          setIsSweepingGamma(false);
                          setParams((p) => ({
                            ...p,
                            riskAversionGamma: Number(n.gamma.toFixed(2)),
                          }));
                        }}
                        className="cursor-pointer"
                      >
                        <circle cx={cx} cy={cy} r={12} fill="transparent" />
                        <circle
                          cx={cx}
                          cy={cy}
                          r={n.isKnee ? 5.5 : isHov ? 5.2 : 3.8}
                          fill="#ffffff"
                          stroke={n.isKnee ? PUB_COLORS.gold : PUB_COLORS.prussian}
                          strokeWidth={n.isKnee ? 2.4 : 1.7}
                          style={{ transition: 'r 160ms ease, stroke-width 160ms ease' }}
                        />
                      </g>
                    );
                  })}

                  {/* Smoothly Gliding Active Gamma Target Marker */}
                  <g
                    transform={`translate(${animX.toFixed(2)}, ${animY.toFixed(2)})`}
                    className="pointer-events-none"
                  >
                    <circle
                      cx={0}
                      cy={0}
                      r={10.5}
                      fill={PUB_COLORS.claret}
                      fillOpacity={0.14}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={7.5}
                      fill="none"
                      stroke={PUB_COLORS.claret}
                      strokeWidth={1.4}
                    />
                    <circle
                      cx={0}
                      cy={0}
                      r={5.2}
                      fill={PUB_COLORS.claret}
                      stroke="#ffffff"
                      strokeWidth={1.8}
                    />
                  </g>

                  {/* Interactive Crosshair Guide + Live Coordinate Readout */}
                  {hoveredIdx !== null && result.frontier[hoveredIdx] && (() => {
                    const hn = result.frontier[hoveredIdx];
                    const hx = xForCost(hn.directCostAud);
                    const hy = yForCvar(hn.cvarAud);
                    const bx = Math.min(W - pad.right - 178, Math.max(pad.left + 6, hx + 10));
                    const by = Math.max(pad.top + 6, hy - 34);
                    return (
                      <g pointerEvents="none">
                        <line x1={hx} y1={pad.top} x2={hx} y2={H - pad.bottom} stroke={PUB_COLORS.prussian} strokeWidth={1} strokeDasharray="3 2" opacity={0.7} />
                        <line x1={pad.left} y1={hy} x2={W - pad.right} y2={hy} stroke={PUB_COLORS.prussian} strokeWidth={1} strokeDasharray="3 2" opacity={0.7} />
                        <rect x={bx} y={by} width={172} height={24} rx={2} fill="#18181b" fillOpacity={0.92} />
                        <text x={bx + 86} y={by + 15} textAnchor="middle" fill="#ffffff" className="font-mono text-[9.5px]">
                          γ={hn.gamma.toFixed(2)} · {(hn.directCostAud / 1000).toFixed(1)}k / CVaR {(hn.cvarAud / 1000).toFixed(1)}k
                        </text>
                      </g>
                    );
                  })()}

                  {/* Framed White Legend Box (top-right whitespace) */}
                  <g transform={`translate(${W - pad.right - 178}, ${pad.top + 4})`}>
                    <rect
                      width={174}
                      height={54}
                      rx={3}
                      fill="#ffffff"
                      stroke={PUB_COLORS.alabasterBorder}
                      strokeWidth={0.9}
                    />
                    <g transform="translate(10, 15)">
                      <line x1={0} y1={0} x2={16} y2={0} stroke={PUB_COLORS.prussian} strokeWidth={2.1} />
                      <circle cx={8} cy={0} r={3} fill="#ffffff" stroke={PUB_COLORS.prussian} strokeWidth={1.6} />
                      <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px]">
                        Pareto Frontier
                      </text>
                    </g>
                    <g transform="translate(10, 30)">
                      <circle cx={8} cy={0} r={4} fill="#ffffff" stroke={PUB_COLORS.gold} strokeWidth={2} />
                      <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px]">
                        Pareto Knee (γ={kneeNode.gamma.toFixed(2)})
                      </text>
                    </g>
                    <g transform="translate(10, 44)">
                      <circle cx={8} cy={0} r={4} fill={PUB_COLORS.claret} stroke="#ffffff" strokeWidth={1.2} />
                      <text x={24} y={3.5} fill={PUB_COLORS.obsidian} className="text-[10px] font-medium">
                        Active Point (γ={params.riskAversionGamma.toFixed(2)})
                      </text>
                    </g>
                  </g>

                  <text
                    x={pad.left + plotW / 2}
                    y={H - 8}
                    textAnchor="middle"
                    fill={PUB_COLORS.subtitle}
                    className="text-[11px] font-medium"
                  >
                    Direct Haulage, Treatment &amp; Disposal Cost ({result.currency})
                  </text>
                  <text
                    x={18}
                    y={pad.top + plotH / 2}
                    textAnchor="middle"
                    transform={`rotate(-90 18 ${pad.top + plotH / 2})`}
                    fill={PUB_COLORS.subtitle}
                    className="text-[11px] font-medium"
                  >
                    {(params.alpha * 100).toFixed(0)}% Tail CVaR ({result.currency})
                  </text>
                </svg>
              </div>

              {/* Alabaster Crosshair Inspection Dock */}
              <div className="px-4 py-2.5 rounded border border-[#d6d3cb] bg-[#f9f8f4] flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-[#0f172a]">
                <div>
                  γ = <strong>{activeHoverNode.gamma.toFixed(2)}</strong>
                  {activeHoverNode.isKnee ? ' · Pareto Knee' : ''}
                  <span className="mx-2 text-[#cbd5e1]">|</span>
                  Direct Cost: <strong>{activeHoverNode.directCostAud.toFixed(0)} {result.currency}</strong>
                  <span className="mx-2 text-[#cbd5e1]">|</span>
                  CVaR: <strong>{activeHoverNode.cvarAud.toFixed(0)} {result.currency}</strong>
                  {pinnedBaseline && (
                    <>
                      <span className="mx-2 text-[#cbd5e1]">|</span>
                      <span style={{ color: PUB_COLORS.kickerGold }}>
                        vs Pin ({pinnedBaseline.label}): ΔCost{' '}
                        <strong>
                          {result.currentNode.directCostAud - pinnedBaseline.currentNode.directCostAud >= 0 ? '+' : ''}
                          {(result.currentNode.directCostAud - pinnedBaseline.currentNode.directCostAud).toFixed(0)}
                        </strong>{' '}
                        · ΔCVaR{' '}
                        <strong>
                          {result.currentNode.cvarAud - pinnedBaseline.currentNode.cvarAud >= 0 ? '+' : ''}
                          {(result.currentNode.cvarAud - pinnedBaseline.currentNode.cvarAud).toFixed(0)}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
                <div>
                  Marginal Hedge (−ΔCVaR/ΔCost):{' '}
                  <strong style={{ color: PUB_COLORS.prussian }}>
                    {activeHoverNode.hedgeRatio !== null
                      ? `${activeHoverNode.hedgeRatio.toFixed(2)}×`
                      : '—'}
                  </strong>
                </div>
              </div>

              {/* Panel B: Multi-Destination Volume Reallocation with Unified Top-Center Legend */}
              <div className="pt-4 border-t border-[#e2e8f0]">
                <h4 className="font-editorial font-bold text-[13px] text-[#0f172a]">
                  B. Stockpile Volume Reallocation Across Risk-Aversion Grid
                </h4>
                {/* Unified Horizontal Top-Center Legend */}
                <div className="flex flex-wrap items-center justify-center gap-5 my-3 py-1.5 px-3 bg-[#f9f8f4] border border-[#d6d3cb] rounded text-xs text-[#0f172a] w-fit mx-auto">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 inline-block rounded-xs" style={{ backgroundColor: PUB_COLORS.teal }} />
                    Beneficial Reuse
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 inline-block rounded-xs" style={{ backgroundColor: PUB_COLORS.gold }} />
                    Encapsulated Fill
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 inline-block rounded-xs" style={{ backgroundColor: PUB_COLORS.obsidian }} />
                    Landfill Disposal
                  </span>
                </div>

                  {/* Smoothly Animated Active Gamma Allocation Meter */}
                  <div className="mb-3 px-3 py-2 bg-[#f9f8f4] border border-[#d6d3cb] rounded space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#0f172a]">
                      <span>
                        Active Allocation (γ = <strong style={{ color: PUB_COLORS.claret }}>{animNode.gamma.toFixed(2)}</strong>)
                      </span>
                      <span>
                        Reuse <strong style={{ color: PUB_COLORS.teal }}>{animNode.volReuseM3.toFixed(0)} m³</strong>
                        {' · '}
                        Encap <strong style={{ color: PUB_COLORS.gold }}>{animNode.volEncapM3.toFixed(0)} m³</strong>
                        {' · '}
                        Landfill <strong>{animNode.volLandfillM3.toFixed(0)} m³</strong>
                      </span>
                    </div>
                    <div className="h-3 w-full rounded-xs overflow-hidden flex border border-[#d6d3cb] bg-white">
                      {(() => {
                        const tot = Math.max(
                          1,
                          animNode.volReuseM3 + animNode.volEncapM3 + animNode.volLandfillM3
                        );
                        return (
                          <>
                            <div
                              style={{
                                width: `${(animNode.volReuseM3 / tot) * 100}%`,
                                backgroundColor: PUB_COLORS.teal,
                              }}
                              className="h-full"
                            />
                            <div
                              style={{
                                width: `${(animNode.volEncapM3 / tot) * 100}%`,
                                backgroundColor: PUB_COLORS.gold,
                              }}
                              className="h-full"
                            />
                            <div
                              style={{
                                width: `${(animNode.volLandfillM3 / tot) * 100}%`,
                                backgroundColor: PUB_COLORS.obsidian,
                              }}
                              className="h-full"
                            />
                          </>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="grid grid-cols-5 sm:grid-cols-10 gap-2 items-end h-36 pt-1">
                    {result.frontier.map((n, idx) => {
                      const tot = Math.max(1, n.volReuseM3 + n.volEncapM3 + n.volLandfillM3);
                      const pReuse = (n.volReuseM3 / tot) * 100;
                      const pEncap = (n.volEncapM3 / tot) * 100;
                      const pLand = (n.volLandfillM3 / tot) * 100;
                      return (
                        <button
                          key={`${n.gamma}-${idx}`}
                          type="button"
                          onClick={() => {
                            setIsSweepingGamma(false);
                            setParams((p) => ({
                              ...p,
                              riskAversionGamma: Number(n.gamma.toFixed(2)),
                            }));
                          }}
                          className="flex flex-col items-center h-full justify-end group focus:outline-none"
                          title={`γ=${n.gamma.toFixed(2)}: Reuse ${n.volReuseM3.toFixed(0)}m³, Encap ${n.volEncapM3.toFixed(0)}m³, Landfill ${n.volLandfillM3.toFixed(0)}m³`}
                        >
                          <div
                            className={`w-full max-w-[38px] h-24 flex flex-col justify-end rounded-xs overflow-hidden border transition-all duration-200 ${
                              n.isCurrent
                                ? 'border-[#9f1d35] ring-2 ring-[#9f1d35]/25 -translate-y-0.5'
                                : n.isKnee
                                ? 'border-[#b07d2b] ring-1 ring-[#b07d2b]/40'
                                : 'border-[#d6d3cb] group-hover:border-[#0f172a]'
                            }`}
                          >
                            <div
                              style={{
                                height: `${pLand}%`,
                                backgroundColor: PUB_COLORS.obsidian,
                                transition: 'height 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                              }}
                              className="w-full"
                            />
                            <div
                              style={{
                                height: `${pEncap}%`,
                                backgroundColor: PUB_COLORS.gold,
                                transition: 'height 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                              }}
                              className="w-full"
                            />
                            <div
                              style={{
                                height: `${pReuse}%`,
                                backgroundColor: PUB_COLORS.teal,
                                transition: 'height 260ms cubic-bezier(0.16, 1, 0.3, 1)',
                              }}
                              className="w-full"
                            />
                          </div>
                          <span
                            className={`mt-1.5 font-mono tabular-nums text-[10px] leading-tight text-center transition-colors duration-200 ${
                              n.isCurrent
                                ? 'font-bold text-[#9f1d35]'
                                : n.isKnee
                                ? 'font-bold text-[#9a7332]'
                                : 'text-[#64748b]'
                            }`}
                          >
                            γ={n.gamma.toFixed(2)}
                            {n.isKnee ? '*' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
              </div>
            </div>
          )}

          {chartTab === 'censoring_panels' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {result.regimePanels.map((panel, pIdx) => {
                  const pw = 230;
                  const ph = 165;
                  const pp = { t: 18, r: 14, b: 28, l: 42 };
                  const cMin = Math.min(...panel.frontier.map((n) => n.directCostAud)) * 0.96;
                  const cMax = Math.max(...panel.frontier.map((n) => n.directCostAud), cMin + 500) * 1.04;
                  const vMax = Math.max(...panel.frontier.map((n) => n.cvarAud), 400) * 1.15;
                  const fx = (c: number) => pp.l + ((c - cMin) / Math.max(1, cMax - cMin)) * (pw - pp.l - pp.r);
                  const fy = (v: number) => pp.t + ((vMax - v) / Math.max(1, vMax)) * (ph - pp.t - pp.b);
                  const dStr = panel.frontier
                    .map((n, i) => `${i === 0 ? 'M' : 'L'} ${fx(n.directCostAud).toFixed(1)} ${fy(n.cvarAud).toFixed(1)}`)
                    .join(' ');
                  const isActiveRegime = Math.abs(panel.lorMultiplier - params.lorMultiplier) < 0.05;
                  const panelLetters = ['A.', 'B.', 'C.'];
                  const regimeTitles = ['Baseline LOR (1.0×)', 'Elevated LOR (1.5×)', 'Strict LOR (2.0×)'];

                  return (
                    <div
                      key={panel.regimeLabel}
                      className={`border rounded-md p-4 transition-colors ${
                        isActiveRegime
                          ? 'border-[#b08d57] bg-[#f9f8f4]'
                          : 'border-[#d6d3cb] bg-white'
                      }`}
                    >
                      <div className="flex items-baseline justify-between mb-2">
                        <span className="font-editorial text-xs font-bold text-[#0f172a]">
                          {panelLetters[pIdx]} {regimeTitles[pIdx]}
                        </span>
                        <span className="font-mono text-[10.5px] text-[#64748b]">
                          {(panel.censoringRate * 100).toFixed(0)}% &lt;LOR
                        </span>
                      </div>
                      <svg viewBox={`0 0 ${pw} ${ph}`} className="w-full h-auto">
                        <line x1={pp.l} y1={ph - pp.b} x2={pw - pp.r} y2={ph - pp.b} stroke={PUB_COLORS.spine} strokeWidth={0.85} />
                        <line x1={pp.l} y1={pp.t} x2={pp.l} y2={ph - pp.b} stroke={PUB_COLORS.spine} strokeWidth={0.85} />
                        <text x={pp.l - 6} y={pp.t + 6} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                          {(vMax / 1000).toFixed(1)}k
                        </text>
                        <text x={pp.l - 6} y={ph - pp.b} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                          0
                        </text>
                        <text x={pp.l} y={ph - 8} fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                          {(cMin / 1000).toFixed(0)}k
                        </text>
                        <text x={pw - pp.r} y={ph - 8} textAnchor="end" fill={PUB_COLORS.footer} className="font-mono text-[9px]">
                          {(cMax / 1000).toFixed(0)}k
                        </text>
                        <path d={dStr} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={1.9} />
                        {panel.frontier.map((n, idx) => (
                          <circle
                            key={idx}
                            cx={fx(n.directCostAud)}
                            cy={fy(n.cvarAud)}
                            r={n.isKnee ? 4.5 : 2.8}
                            fill="#ffffff"
                            stroke={n.isKnee ? PUB_COLORS.gold : PUB_COLORS.prussian}
                            strokeWidth={n.isKnee ? 2.1 : 1.5}
                          />
                        ))}
                      </svg>
                      <div className="mt-2 pt-2 border-t border-[#e2e8f0] flex items-center justify-between text-[11px] font-mono tabular-nums text-[#475569]">
                        <span>Knee γ={panel.kneeGamma.toFixed(2)}</span>
                        <span>CVaR {(panel.kneeCvarAud / 1000).toFixed(2)}k</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setParams((p) => ({ ...p, lorMultiplier: panel.lorMultiplier }))
                        }
                        className={`mt-2.5 w-full py-1.5 text-xs font-medium rounded border transition-colors ${
                          isActiveRegime
                            ? 'bg-[#0f172a] text-white border-[#0f172a]'
                            : 'bg-[#f9f8f4] text-[#0f172a] border-[#d6d3cb] hover:bg-[#efeae0]'
                        }`}
                      >
                        {isActiveRegime ? 'Active Regime' : `Select ${regimeTitles[pIdx]}`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {chartTab === 'latex' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[#475569]">
                  Journal-ready <code className="font-mono">booktabs</code> LaTeX table synchronized with active parameters and censoring regime.
                </p>
                <button
                  type="button"
                  onClick={handleCopyLatex}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0f172a] bg-[#f9f8f4] border border-[#d6d3cb] rounded hover:bg-[#efeae0] transition-colors"
                >
                  {copiedLatex ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedLatex ? 'Copied' : 'Copy LaTeX'}
                </button>
              </div>
              <pre className="p-4 bg-[#141414] text-[#f3f1ec] rounded text-xs font-mono overflow-x-auto leading-relaxed">
                {result.latexTable}
              </pre>
            </div>
          )}
        </EditorialFigure>

        {/* Optional Inline Sub-Lot Lab Data Editor */}
        {showLabEditor && (
          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#b91c1c]/40 dark:border-[#dc2626]/40 rounded-md p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cfc8bc] dark:border-[#2a2a2a] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  Inline Sub-Lot NATA Lab Editor (Live Tobit-Lognormal Re-Fit)
                </h3>
                <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                  Prefix left-censored non-detects with <code className="font-mono">&lt;</code> (e.g., <code className="font-mono">&lt;1.0, 2.4, &lt;2.0</code>). Edits trigger immediate MAP + Laplace posterior refitting and LP re-optimization.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLabEditor(false)}
                className="text-xs font-medium text-[#524d46] dark:text-[#a8a298] hover:text-[#18181b] dark:hover:text-white"
              >
                Done
              </button>
            </div>
            <div className="space-y-3">
              {result.activeLots.map((lot, idx) => {
                const formatted = lot.obs
                  .map((v, i) => (lot.detected[i] === 0 ? `<${lot.lor[i].toFixed(1)}` : v.toFixed(1)))
                  .join(', ');
                return (
                  <div
                    key={`${lot.id}-${idx}`}
                    className="grid grid-cols-1 md:grid-cols-[160px_110px_1fr] gap-3 items-center"
                  >
                    <div className="text-xs font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {lot.label}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={10}
                        step={10}
                        value={Math.round(lot.volumeM3)}
                        onChange={(e) => handleUpdateLotVolume(idx, parseFloat(e.target.value))}
                        className="w-20 px-2 py-1 text-xs font-mono bg-[#f8f5ef] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#333333] rounded text-[#18181b] dark:text-[#f3f1ec]"
                      />
                      <span className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">m³</span>
                    </div>
                    <input
                      type="text"
                      defaultValue={formatted}
                      onBlur={(e) => handleUpdateLotReadings(idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleUpdateLotReadings(idx, e.currentTarget.value);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#f8f5ef] dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#333333] rounded text-[#18181b] dark:text-[#f3f1ec]"
                      aria-label={`Readings for ${lot.id}`}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Sub-Lot Tobit-Lognormal Posteriors & Mass-Balance Allocation Table */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md overflow-hidden">
          <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Sub-Lot Tobit-Lognormal Posteriors &amp; Optimal Volume Routing (<MathEquation latex="x_{b,r}" />)
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Blended Reuse Mean: {result.blendedReuseMean !== null ? `${result.blendedReuseMean.toFixed(2)} ${result.unit}` : 'N/A'} · Blended Encap Mean: {result.blendedEncapMean !== null ? `${result.blendedEncapMean.toFixed(2)} ${result.unit}` : 'N/A'}
              </p>
            </div>
            <span className="text-xs font-mono text-[#716b63] dark:text-[#9c968d]">
              {params.customLots ? 'Custom NATA Input Active' : 'Zero ½-LOR substitution distortion'}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] border-b border-[#cfc8bc] dark:border-[#2a2a2a] text-xs text-[#524d46] dark:text-[#a8a298]">
                  <th className="py-2.5 px-6 font-medium">Sub-Lot</th>
                  <th className="py-2.5 px-3 font-medium text-right">Vol (m³)</th>
                  <th className="py-2.5 px-3 font-medium text-right">&lt;LOR</th>
                  <th className="py-2.5 px-3 font-medium text-right">Tobit Mean / p95</th>
                  <th className="py-2.5 px-3 font-medium text-right">Reuse (m³)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Encap. (m³)</th>
                  <th className="py-2.5 px-3 font-medium text-right">Landfill (m³)</th>
                  <th className="py-2.5 px-6 font-medium text-right">Direct Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#d8d2c7] dark:divide-[#262626] text-xs">
                {result.subLotAllocations.map((row, idx) => {
                  const post = result.subLotPosteriors[idx];
                  return (
                    <tr
                      key={row.lotId}
                      className="hover:bg-[#ece7de]/60 dark:hover:bg-[#1f1f1f] transition-colors"
                    >
                      <td className="py-3 px-6 font-medium text-[#18181b] dark:text-[#f3f1ec] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8]">
                        {row.volumeM3.toFixed(0)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#645f57] dark:text-[#9c968d]">
                        {post.nCensored}/{post.nObs}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right whitespace-nowrap">
                        <span className="text-[#18181b] dark:text-[#f3f1ec] font-medium">
                          {row.posteriorMean.toFixed(2)}
                        </span>{' '}
                        <span className="text-[#716b63] dark:text-[#8c867e]">
                          / {row.p95.toFixed(1)} {result.unit}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0f766e] dark:text-[#34d399] font-medium">
                        {row.xReuse.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#b07d2b] dark:text-[#fbbf24] font-medium">
                        {row.xEncap.toFixed(1)}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums text-right text-[#3f3f46] dark:text-[#d4d0c8] font-medium">
                        {row.xLandfill.toFixed(1)}
                      </td>
                      <td className="py-3 px-6 font-mono tabular-nums text-right text-[#18181b] dark:text-[#f3f1ec]">
                        {row.directCostAud.toLocaleString(undefined, { maximumFractionDigits: 0 })} {result.currency}
                      </td>
                    </tr>
                  );
                })}
                <tr className="bg-[#ece7de] dark:bg-[#1d1d1d] font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  <td className="py-3 px-6">Total Stockpile Mass Balance</td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right">
                    {result.totalVolumeM3.toFixed(0)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right">
                    {(result.censoringRate * 100).toFixed(0)}%
                  </td>
                  <td className="py-3 px-3 font-mono text-right text-[#645f57] dark:text-[#9c968d] font-normal">
                    Tobit Laplace
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#0f766e] dark:text-[#34d399]">
                    {result.currentNode.volReuseM3.toFixed(1)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right text-[#b07d2b] dark:text-[#fbbf24]">
                    {result.currentNode.volEncapM3.toFixed(1)}
                  </td>
                  <td className="py-3 px-3 font-mono tabular-nums text-right">
                    {result.currentNode.volLandfillM3.toFixed(1)}
                  </td>
                  <td className="py-3 px-6 font-mono tabular-nums text-right">
                    {result.currentNode.directCostAud.toLocaleString(undefined, {
                      maximumFractionDigits: 0,
                    })}{' '}
                    {result.currency}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Value of Information (EVSI) + Multi-Analyte PFAS Copula Mixture Cards */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Expected Value of Sample Information (EVSI / VoI) */}
          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-4">
            <div className="space-y-1.5 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                  Expected Value of Sample Information (EVSI / VoI)
                </div>
                <div className="flex items-baseline gap-2 font-mono shrink-0">
                  <span className="text-xs font-bold text-[#0f766e] dark:text-[#34d399]">
                    n* = +{evsiResult.optimalExtraSamples} samples
                  </span>
                  <span className="text-[10px] text-[#645f57] dark:text-[#9c968d]">
                    ROI {evsiResult.optimalRoiMultiple.toFixed(1)}×
                  </span>
                </div>
              </div>
              <h3 className="w-full text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Should We Collect Extra NATA Sub-Samples Before Routing?
              </h3>
            </div>

            <div>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-[#524d46] dark:text-[#a8a298]">
                  Marginal NATA Lab &amp; Sampling Cost
                </span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  {sampleUnitCost} {result.currency} / sample
                </span>
              </div>
              <input
                type="range"
                min={250}
                max={1200}
                step={25}
                value={sampleUnitCost}
                onChange={(e) => setSampleUnitCost(parseInt(e.target.value, 10))}
                className="sci-slider"
              />
            </div>

            <div className="bg-white rounded border border-[#d6d3cb] p-3">
              <svg viewBox="0 0 420 135" className="w-full h-auto select-none">
                {(() => {
                  const maxAbs = Math.max(
                    1000,
                    ...evsiResult.points.map((p) => Math.abs(p.netEvsiAud))
                  );
                  const zeroY = 82;
                  const barW = 32;
                  return (
                    <>
                      <line x1={30} y1={zeroY} x2={404} y2={zeroY} stroke="#94a3b8" strokeWidth={0.9} />
                      {evsiResult.points.map((pt, i) => {
                        const x = 40 + i * 45;
                        const h = (Math.abs(pt.netEvsiAud) / maxAbs) * 58;
                        const y = pt.netEvsiAud >= 0 ? zeroY - h : zeroY;
                        const isBest = pt.extraSamples === evsiResult.optimalExtraSamples && pt.netEvsiAud > 0;
                        return (
                          <g key={pt.extraSamples}>
                            <rect
                              x={x}
                              y={y}
                              width={barW}
                              height={Math.max(2, h)}
                              rx={2}
                              fill={
                                isBest
                                  ? PUB_COLORS.teal
                                  : pt.netEvsiAud >= 0
                                  ? PUB_COLORS.prussian
                                  : PUB_COLORS.claret
                              }
                              opacity={isBest ? 1 : 0.72}
                            />
                            <text
                              x={x + barW / 2}
                              y={pt.netEvsiAud >= 0 ? y - 4 : y + h + 10}
                              textAnchor="middle"
                              fill="#0f172a"
                              className="font-mono text-[8.5px]"
                            >
                              {pt.netEvsiAud >= 0 ? '+' : ''}
                              {(pt.netEvsiAud / 1000).toFixed(1)}k
                            </text>
                            <text
                              x={x + barW / 2}
                              y={126}
                              textAnchor="middle"
                              fill="#64748b"
                              className="font-mono text-[9px]"
                            >
                              +{pt.extraSamples}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>

            <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed">
              {evsiResult.recommendation}
            </p>
          </section>

          {/* Multi-Analyte PFAS Gaussian-Copula Mixture Exceedance */}
          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-4">
            <div className="space-y-1.5 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#9a7332] flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  Multi-Analyte Gaussian-Copula Mixture Exceedance
                </div>
                <span className="font-mono text-xs font-bold text-[#b91c1c] dark:text-[#f87171] shrink-0">
                  +{Math.max(0, copulaResult.underestimationGapPts).toFixed(1)} pts gap
                </span>
              </div>
              <h3 className="w-full text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Correlated PFOS + PFOA + PFHxS Joint Tail Risk
              </h3>
            </div>

            <div>
              <div className="flex items-baseline justify-between text-xs mb-1">
                <span className="text-[#524d46] dark:text-[#a8a298]">
                  Inter-Analyte Copula Correlation (<MathEquation latex="\rho_{\text{PFAS}}" />)
                </span>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                  {copulaRho.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.9}
                step={0.05}
                value={copulaRho}
                onChange={(e) => setCopulaRho(parseFloat(e.target.value))}
                className="sci-slider"
              />
            </div>

            <div className="space-y-2.5 text-xs">
              {(
                [
                  ['Single-Analyte PFOS Only', copulaResult.pfosExceedProb, '#1d4e89'],
                  ['Correlated Copula Union (Any PFAS > Cap)', copulaResult.copulaJointExceedProb, '#b07d2b'],
                  ['Sum-of-PFAS Mixture (PFOS+PFOA+PFHxS)', copulaResult.sumOfPfasExceedProb, '#9f1d35'],
                  ['Independent Marginals Upper Bound', copulaResult.independentUnionProb, '#64748b'],
                ] as [string, number, string][]
              ).map(([lbl, prob, color]) => (
                <div key={lbl} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-[#3f3f46] dark:text-[#d4d0c8]">{lbl}</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {(prob * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded bg-[#e2dcd2] dark:bg-[#242424] overflow-hidden">
                    <div
                      className="h-full rounded transition-all duration-200"
                      style={{
                        width: `${Math.min(100, Math.max(2, prob * 100))}%`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="text-[11px] text-[#645f57] dark:text-[#9c968d] leading-relaxed">
              Evaluating PFOS alone understates aggregate Sum-of-PFAS regulatory breach risk by{' '}
              <strong className="font-mono text-[#18181b] dark:text-[#f3f1ec]">
                {copulaResult.underestimationGapPts >= 0 ? '+' : ''}
                {copulaResult.underestimationGapPts.toFixed(1)} percentage points
              </strong>{' '}
              under NEMP/EU-DWD mixture rules at <MathEquation latex="\rho" /> = {copulaRho.toFixed(2)}.
            </p>
          </section>
        </div>

        {/* 30-Year Remediation Financial NPV & Scope 1-3 Carbon Lifecycle Ledger */}
        <LifecycleCarbonLedgerCard
          site={site}
          jurisdiction={jurisdiction}
          receipt={receipt ?? 'sha256:live'}
          cvar={result}
          onOpenFieldRisk={onOpenFieldRisk}
          onOpenRemediationDesign={onOpenRemediationDesign}
          onOpenPractitionerStudio={onOpenPractitionerStudio}
        />
      </div>
    </div>
  );
});

const LifecycleCarbonLedgerCard: React.FC<{
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  cvar: ReturnType<typeof solveCvarReuse>;
  onOpenFieldRisk?: (tab: 'mna' | 'redox' | 'era' | 'gantt') => void;
  onOpenRemediationDesign?: (tab?: 'pt' | 'napl' | 'pfas' | 'sve') => void;
  onOpenPractitionerStudio?: (tab?: 'edd' | 'lithology' | 'screening' | 'boq') => void;
}> = ({
  site,
  jurisdiction,
  receipt,
  cvar,
  onOpenFieldRisk,
  onOpenRemediationDesign,
  onOpenPractitionerStudio,
}) => {
  const [discountRate, setDiscountRate] = useState(0.05);
  const [haulKm, setHaulKm] = useState(85);
  const [carbonPrice, setCarbonPrice] = useState(95);

  const ledger = useMemo(
    () =>
      computeLifecycleCarbonLedger(cvar, {
        discountRate,
        landfillHaulKm: haulKm,
        carbonPricePerTonne: carbonPrice,
        annualOmCost: 14500,
        horizonYears: 30,
      }),
    [cvar, discountRate, haulKm, carbonPrice]
  );

  const cur = jurisdiction.currency;

  return (
    <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#645f57] dark:text-[#9c968d]">
            <Leaf className="w-3.5 h-3.5 text-[#0f766e] dark:text-[#34d399]" />
            <span>30-Year Remediation Financial NPV · Scope 1–3 Carbon Accounting · Excel Deliverable</span>
          </div>
          <h3 className="text-base font-semibold text-[#18181b] dark:text-[#f3f1ec]">
            Lifecycle CapEx/O&amp;M NPV &amp; Carbon Emissions Ledger
          </h3>
        </div>
        <button
          type="button"
          onClick={() => {
            const branding = loadFirmBranding(site.code);
            downloadConsultingExcelWorkbook({
              site,
              jurisdiction,
              receipt,
              cvar,
              ledger,
              firmName: branding.firmName,
              projectRef: branding.projectRef,
            });
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#0f766e] hover:bg-[#115e59] text-white whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          Download Multi-Sheet Excel (.xls)
        </button>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-[#524d46] dark:text-[#a8a298]">Real Discount Rate (r)</span>
            <span className="font-mono font-semibold tabular-nums">{(discountRate * 100).toFixed(1)}%</span>
          </div>
          <input
            type="range"
            min={0.02}
            max={0.12}
            step={0.005}
            value={discountRate}
            onChange={(e) => setDiscountRate(Number(e.target.value))}
            className="sci-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-[#524d46] dark:text-[#a8a298]">Hazardous Landfill Haulage</span>
            <span className="font-mono font-semibold tabular-nums">{haulKm} km</span>
          </div>
          <input
            type="range"
            min={15}
            max={300}
            step={5}
            value={haulKm}
            onChange={(e) => setHaulKm(Number(e.target.value))}
            className="sci-slider"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-[#524d46] dark:text-[#a8a298]">Shadow Carbon Price</span>
            <span className="font-mono font-semibold tabular-nums">
              {cur} {carbonPrice}/t CO₂e
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={250}
            step={5}
            value={carbonPrice}
            onChange={(e) => setCarbonPrice(Number(e.target.value))}
            className="sci-slider"
          />
        </div>
      </div>

      {/* 4-Column Financial & Carbon KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
          <div className="text-[#645f57] dark:text-[#9c968d]">30-Yr Remediation NPV</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#18181b] dark:text-[#f3f1ec]">
            {cur} {Math.round(ledger.npvTotal).toLocaleString()}
          </div>
          <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
            CapEx {Math.round(ledger.npvCapex / 1000)}k · O&amp;M PV {Math.round(ledger.npvOm / 1000)}k
          </div>
        </div>
        <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
          <div className="text-[#645f57] dark:text-[#9c968d]">Net Lifecycle NPV Savings</div>
          <div
            className={`mt-1 font-mono text-lg font-bold tabular-nums ${
              ledger.netNpvSavings >= 0
                ? 'text-[#0f766e] dark:text-[#34d399]'
                : 'text-[#9f1d35] dark:text-[#f87171]'
            }`}
          >
            {ledger.netNpvSavings >= 0 ? '+' : ''}
            {cur} {Math.round(ledger.netNpvSavings).toLocaleString()}
          </div>
          <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
            vs dig-and-dump ({Math.round(ledger.landfillOnlyNpv / 1000)}k)
          </div>
        </div>
        <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
          <div className="text-[#645f57] dark:text-[#9c968d]">Lifecycle Scope 1–3 CO₂e</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#1d4e89] dark:text-[#93c5fd]">
            {ledger.totalCo2eTonnes.toFixed(1)} t
          </div>
          <div className="text-[11px] font-mono text-[#645f57] dark:text-[#9c968d]">
            Shadow cost {cur} {Math.round(ledger.carbonShadowCostTotal).toLocaleString()}
          </div>
        </div>
        <div className="p-3 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a]">
          <div className="text-[#645f57] dark:text-[#9c968d]">CO₂e Abated vs Landfill</div>
          <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#0f766e] dark:text-[#34d399]">
            −{ledger.co2eAbatedTonnes.toFixed(1)} t
          </div>
          <div className="text-[11px] font-mono text-[#0f766e] dark:text-[#34d399]">
            −{ledger.co2eAbatementPct.toFixed(1)}% embodied &amp; haulage cut
          </div>
        </div>
      </div>

      {/* Pathway Breakdown Table */}
      <div className="overflow-x-auto border border-[#cfc8bc] dark:border-[#2a2a2a] rounded bg-white dark:bg-[#1a1a1a]">
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-[#d6d0c4] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-[11px] text-[#524d46] dark:text-[#a8a298]">
              <th className="py-2 px-3 font-semibold">Disposition Pathway</th>
              <th className="py-2 px-3 font-semibold text-right">Volume (m³)</th>
              <th className="py-2 px-3 font-semibold text-right">Direct CapEx ({cur})</th>
              <th className="py-2 px-3 font-semibold text-right">Scope 1–3 CO₂e (t)</th>
              <th className="py-2 px-3 font-semibold text-right">Carbon Shadow ({cur})</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e8e3dc] dark:divide-[#262626] font-mono tabular-nums">
            {ledger.breakdowns.map((b) => (
              <tr key={b.pathway}>
                <td className="py-2 px-3 font-sans font-medium text-[#18181b] dark:text-[#f3f1ec]">
                  {b.pathway}
                </td>
                <td className="py-2 px-3 text-right">{b.volumeM3.toFixed(1)}</td>
                <td className="py-2 px-3 text-right">{Math.round(b.capex).toLocaleString()}</td>
                <td className="py-2 px-3 text-right">{b.co2eTonnes.toFixed(2)}</td>
                <td className="py-2 px-3 text-right">{Math.round(b.carbonShadowCost).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Embedded 5-Phase Remediation Gantt Cash-Flow Snapshot */}
      {(() => {
        const ganttSnap = computeRemediationGantt(
          site,
          jurisdiction,
          Math.max(95000, cvar.currentNode.directCostAud),
          {
            discountRatePct: 5,
            contingencyPct: 15,
            ltmYears: 5,
            remedyIntensity: 'balanced',
          }
        );
        return (
          <div className="p-3.5 rounded border border-[#cfc8bc] dark:border-[#2a2a2a] bg-white dark:bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#1d4e89] dark:text-[#93c5fd] font-semibold">
                COUPLED 5-PHASE REMEDIATION SCHEDULE SNAPSHOT
              </div>
              <div className="text-xs text-[#3f3a34] dark:text-[#d6d2c9] mt-0.5 font-mono tabular-nums">
                Closure Horizon: <strong>{(ganttSnap.totalQuarters / 4).toFixed(1)} yr</strong> · Discounted NPV:{' '}
                <strong>
                  {cur} {ganttSnap.totalNpv.toLocaleString()}
                </strong>{' '}
                (incl. 15% contingency)
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenRemediationDesign && (
                <button
                  type="button"
                  onClick={() => onOpenRemediationDesign('pfas')}
                  className="px-3 py-1.5 rounded text-xs font-semibold border border-[#0f766e] text-[#0f766e] dark:text-[#2dd4bf] hover:bg-[#0f766e]/10 transition-colors whitespace-nowrap"
                >
                  PFAS Train Sizer
                </button>
              )}
              {onOpenPractitionerStudio && (
                <button
                  type="button"
                  onClick={() => onOpenPractitionerStudio('boq')}
                  className="px-3 py-1.5 rounded text-xs font-semibold border border-[#9f1d35] text-[#9f1d35] dark:text-[#fb7185] hover:bg-[#9f1d35]/10 transition-colors whitespace-nowrap"
                >
                  BoQ Cost Estimator
                </button>
              )}
              {onOpenFieldRisk && (
                <button
                  type="button"
                  onClick={() => onOpenFieldRisk('gantt')}
                  className="px-3 py-1.5 rounded text-xs font-semibold bg-[#1d4e89] hover:bg-[#163d6b] text-white transition-colors whitespace-nowrap"
                >
                  Open Full Gantt Planner →
                </button>
              )}
            </div>
          </div>
        );
      })()}
    </section>
  );
};
