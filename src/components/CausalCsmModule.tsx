import React, { useEffect, useMemo, useState } from 'react';
import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import { CsmEventState, CsmNode, runCausalCsm } from '../models/causalCsm';
import { MathEquation } from './MathEquation';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';

interface CausalCsmModuleProps {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  presetOverrides?: {
    perchedWaterRise?: boolean;
    capIntegrityDecay?: boolean;
  };
  presetRevision?: number;
  receipt?: string;
  personaMode?: 'research' | 'executive';
  cascadeLinks?: string[];
}

const DEFAULT_EVENTS: CsmEventState = {
  samplingRound: 6,
  perchedWaterRise: true,
  utilityTrenchExcavation: false,
  capIntegrityDecay: false,
  extractionPermitGranted: false,
};

export const CausalCsmModule: React.FC<CausalCsmModuleProps> = React.memo(({
  site,
  jurisdiction,
  presetOverrides,
  presetRevision = 0,
  receipt,
  personaMode = 'research',
  cascadeLinks = [],
}) => {
  const [events, setEvents] = useState<CsmEventState>(DEFAULT_EVENTS);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('P2');
  const [customDagNodes, setCustomDagNodes] = useState<
    { id: string; label: string; kind: 'source' | 'pathway' | 'control'; prob: number; active: boolean }[]
  >([
    {
      id: 'C1',
      label: 'Legacy Stormwater Culvert Preferential Flow',
      kind: 'pathway',
      prob: 0.45,
      active: false,
    },
    {
      id: 'C2',
      label: 'Sub-Slab Vapor Mitigation Membrane (SSDS)',
      kind: 'control',
      prob: 0.85,
      active: false,
    },
  ]);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeKind, setNewNodeKind] = useState<'source' | 'pathway' | 'control'>('pathway');
  const [newNodeProb, setNewNodeProb] = useState(0.55);

  useEffect(() => {
    if (presetRevision > 0 && presetOverrides) {
      setEvents((prev) => ({
        ...prev,
        perchedWaterRise: presetOverrides.perchedWaterRise ?? prev.perchedWaterRise,
        capIntegrityDecay: presetOverrides.capIntegrityDecay ?? prev.capIntegrityDecay,
      }));
    }
  }, [presetRevision, presetOverrides]);

  const result = useMemo(
    () => runCausalCsm(site, jurisdiction, events),
    [site, jurisdiction, events]
  );

  const customDagImpact = useMemo(() => {
    let deltaPts = 0;
    for (const node of customDagNodes) {
      if (!node.active) continue;
      if (node.kind === 'source') deltaPts += node.prob * 14;
      else if (node.kind === 'pathway') deltaPts += node.prob * 11;
      else deltaPts -= node.prob * 16; // institutional/engineering control mitigates receptor risk
    }
    const baseRiskPct = result.compositeReceptorRisk * 100;
    const adjustedRiskPct = Math.max(1, Math.min(99, baseRiskPct + deltaPts));
    return { baseRiskPct, adjustedRiskPct, deltaPts };
  }, [customDagNodes, result.compositeReceptorRisk]);

  const W = 780;
  const H = 370;
  const colX = [85, 290, 495, 695];
  const rowY = (r: number) => 68 + r * 86;

  const nodePos = new Map<string, { x: number; y: number }>();
  for (const n of result.nodes) {
    nodePos.set(n.id, { x: colX[n.col], y: rowY(n.row) });
  }

  const selectedNode: CsmNode =
    result.nodes.find((n) => n.id === selectedNodeId) ?? result.nodes[0];

  const colHeaders = ['Sources (S)', 'Pathways (P)', 'Institutional Controls (I)', 'Receptors (R)'];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
      {/* Left Field Event & Belief Propagation Controls */}
      <aside className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-5 space-y-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div>
            <h2 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Site Event Injection
            </h2>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
              Bayesian VI belief updates · Round R{String(events.samplingRound).padStart(2, '0')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEvents(DEFAULT_EVENTS)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#524d46] dark:text-[#c7c2b8] hover:text-[#18181b] dark:hover:text-white border border-[#cfc8bc] dark:border-[#333333] rounded hover:bg-[#e8e3dc] dark:hover:bg-[#222222] transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>

        <div>
          <div className="flex items-baseline justify-between mb-1.5">
            <label htmlFor="csm-round" className="text-xs font-medium text-[#27272a] dark:text-[#e5e2dc]">
              Evidence Accumulation Round
            </label>
            <span className="font-mono tabular-nums text-xs font-semibold text-[#b91c1c] dark:text-[#f87171]">
              R{String(events.samplingRound).padStart(2, '0')} / 10
            </span>
          </div>
          <input
            id="csm-round"
            type="range"
            min={1}
            max={10}
            step={1}
            value={events.samplingRound}
            onChange={(e) =>
              setEvents((ev) => ({ ...ev, samplingRound: parseInt(e.target.value, 10) }))
            }
            className="sci-slider"
          />
        </div>

        <div className="space-y-3 pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a]">
          <div className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
            Structural Triggers
          </div>

          <label className="flex items-start justify-between gap-3 cursor-pointer py-1">
            <div>
              <div className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
                Perched water table rise (+1.4 m)
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Activates dormant fractured rock flow (P2)
              </div>
            </div>
            <input
              type="checkbox"
              checked={events.perchedWaterRise}
              onChange={(e) =>
                setEvents((ev) => ({ ...ev, perchedWaterRise: e.target.checked }))
              }
              className="accent-[#b91c1c] h-4 w-4 mt-0.5 shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer py-1">
            <div>
              <div className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
                New utility trench excavation
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Opens unlined preferential conduit (P4)
              </div>
            </div>
            <input
              type="checkbox"
              checked={events.utilityTrenchExcavation}
              onChange={(e) =>
                setEvents((ev) => ({ ...ev, utilityTrenchExcavation: e.target.checked }))
              }
              className="accent-[#b91c1c] h-4 w-4 mt-0.5 shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer py-1">
            <div>
              <div className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
                Clay cap desiccation cracking
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Degrades institutional barrier I-1
              </div>
            </div>
            <input
              type="checkbox"
              checked={events.capIntegrityDecay}
              onChange={(e) =>
                setEvents((ev) => ({ ...ev, capIntegrityDecay: e.target.checked }))
              }
              className="accent-[#b91c1c] h-4 w-4 mt-0.5 shrink-0"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer py-1">
            <div>
              <div className="text-xs font-medium text-[#18181b] dark:text-[#f3f1ec]">
                Down-gradient extraction permit
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Weakens extraction ban zone (I-2)
              </div>
            </div>
            <input
              type="checkbox"
              checked={events.extractionPermitGranted}
              onChange={(e) =>
                setEvents((ev) => ({ ...ev, extractionPermitGranted: e.target.checked }))
              }
              className="accent-[#b91c1c] h-4 w-4 mt-0.5 shrink-0"
            />
          </label>
        </div>

        {/* Selected Node Inspector */}
        <div className="pt-4 border-t border-[#cfc8bc] dark:border-[#2a2a2a] space-y-2">
          <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
            Inspected DAG Node · {selectedNode.id}
          </div>
          <div className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
            {selectedNode.label}
          </div>
          <div className="flex items-center justify-between text-xs font-mono pt-1">
            <span className="text-[#524d46] dark:text-[#a8a298]">Posterior Risk</span>
            <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec] tabular-nums">
              {(selectedNode.posteriorRisk * 100).toFixed(1)}%
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#524d46] dark:text-[#a8a298]">State</span>
            <span
              className={`font-medium ${
                selectedNode.status === 'Breached'
                  ? 'text-[#9f1d35] dark:text-[#f87171]'
                  : selectedNode.status === 'Active'
                  ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                  : selectedNode.status === 'Dormant'
                  ? 'text-[#716b63] dark:text-[#8c867e]'
                  : 'text-[#0f766e] dark:text-[#34d399]'
              }`}
            >
              {selectedNode.status === 'Breached'
                ? '✖ Breached'
                : selectedNode.status === 'Active'
                ? '▲ Active'
                : selectedNode.status === 'Dormant'
                ? '○ Dormant'
                : '● Mitigated'}
            </span>
          </div>
          <p className="text-xs text-[#524d46] dark:text-[#a8a298] leading-relaxed pt-1">
            {selectedNode.evidenceNote}
          </p>
        </div>
      </aside>

      {/* Right Main Causal DAG & Shapley Attribution Stage */}
      <div className="space-y-6 min-w-0">
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-5">
          <div className="pb-4 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div className="text-xs text-[#645f57] dark:text-[#9c968d]">
              Model D · Python NumPyro / Graph-VI · Exact Shapley-SPR · csm_posteriors.parquet
            </div>
            <h1 className="text-xl font-bold text-[#18181b] dark:text-[#f3f1ec] mt-1">
              Dynamic Graph-Causal Conceptual Site Model (SCM-CSM)
            </h1>
            {cascadeLinks.length > 0 && (
              <div className="mt-2.5 text-[11px] font-mono text-[#0f766e] dark:text-[#34d399] bg-[#eef5f3] dark:bg-[#11221e] border border-[#b7dad2] dark:border-[#1e3d36] rounded px-3 py-1.5">
                Upstream Cascade Linked: {cascadeLinks.join(' · ')}
              </div>
            )}
          </div>

          {personaMode === 'executive' ? (
            <div className="p-4 rounded border border-[#cfc8bc] dark:border-[#2c2c2c] bg-[#f8f5ef] dark:bg-[#141414] text-xs text-[#3f3f46] dark:text-[#d4d0c8] leading-relaxed">
              <strong className="text-[#18181b] dark:text-white">Executive Exposure Pathway Summary:</strong>{' '}
              Composite receptor risk stands at{' '}
              <strong className="font-mono text-[#b91c1c] dark:text-[#f87171]">
                {(result.compositeReceptorRisk * 100).toFixed(1)}%
              </strong>{' '}
              with{' '}
              <strong>{result.shapleyAttributions[0]?.pathwayLabel ?? 'primary pathway'}</strong>{' '}
              accounting for{' '}
              <strong className="font-mono">
                {(result.shapleyAttributions[0]?.shapleySharePct ?? 0).toFixed(1)}%
              </strong>{' '}
              of total attributable exposure risk across all institutional controls.
            </div>
          ) : (
            <MathEquation
              displayMode
              equationNumber="(5)"
              label="Exact Shapley-SPR Pathway Risk Attribution over Causal DAG G = (S ∪ P ∪ I ∪ R, E)"
              latex="\phi_p = \sum_{\mathcal{C} \subseteq \mathcal{P} \setminus \{p\}} \frac{|\mathcal{C}|!\,(|\mathcal{P}| - |\mathcal{C}| - 1)!}{|\mathcal{P}|!}\,\Big[v_{\mathrm{SPR}}(\mathcal{C} \cup \{p\}) - v_{\mathrm{SPR}}(\mathcal{C})\Big]"
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <FormulaInspectorCard
              label="Composite Receptor Risk"
              value={`${(result.compositeReceptorRisk * 100).toFixed(1)}%`}
              sublabel="Weighted across R1–R3 receptors"
              valueClassName={
                result.compositeReceptorRisk > 0.5
                  ? 'text-[#9f1d35] dark:text-[#f87171]'
                  : result.compositeReceptorRisk > 0.3
                  ? 'text-[#b07d2b] dark:text-[#fbbf24]'
                  : 'text-[#0f766e] dark:text-[#34d399]'
              }
              formulaExpr="R_{\mathrm{comp}} = \sum_{r \in \{R_1, R_2, R_3\}} w_r \, \mathbb{P}\!\left(\mathrm{Expose}_r \mid \mathrm{do}(\mathcal{I})\right)"
              equationNumber="(D.1)"
              inputs={[
                { symbol: 't_R', label: 'Sampling Round', value: `R${String(events.samplingRound).padStart(2, '0')}` },
                { symbol: 'I_{\\mathrm{GW}}', label: 'Water Rise', value: events.perchedWaterRise ? 'Active' : 'Off' },
              ]}
              sensitivityDriver="Active preferential pathway linkages"
              sourceModel="Model D · Causal CSM"
            />
            <FormulaInspectorCard
              label="Top Shapley-SPR Driver"
              value={`${result.shapleyAttributions[0].shapleySharePct.toFixed(1)}%`}
              sublabel={result.shapleyAttributions[0].pathwayLabel}
              valueClassName="text-[#b91c1c] dark:text-[#f87171]"
              formulaExpr="\phi_p = \sum_{C \subseteq \mathcal{P} \setminus \{p\}} \frac{|C|!(|\mathcal{P}|-|C|-1)!}{|\mathcal{P}|!}\left[v(C \cup \{p\}) - v(C)\right]"
              equationNumber="(D.2)"
              inputs={[
                { symbol: 'p^*', label: 'Leading Path', value: result.shapleyAttributions[0].pathwayLabel.slice(0, 18) },
                { symbol: '\\sum \\phi_p', label: 'Efficiency Sum', value: '100.0%' },
              ]}
              sensitivityDriver="Exact 2⁴ cooperative game marginal risk"
              sourceModel="Shapley-SPR"
            />
            <FormulaInspectorCard
              label="Dormancy Alerts"
              value={`${result.dormancyAlerts.length} triggered`}
              sublabel={result.dormancyAlerts.length > 0 ? '✖ Linkage state shift' : '● No newly active paths'}
              valueClassName={
                result.dormancyAlerts.length > 0
                  ? 'text-[#9f1d35] dark:text-[#f87171]'
                  : 'text-[#0f766e] dark:text-[#34d399]'
              }
              formulaExpr="\mathrm{Alert}_j \iff \Delta \mathbb{P}(\mathrm{Path}_j \mid \mathrm{do}(\mathcal{I})) > 0.15"
              equationNumber="(D.3)"
              inputs={[
                { symbol: 'I_{\\mathrm{cap}}', label: 'Integrity Decay', value: events.capIntegrityDecay ? 'Degraded' : 'Intact' },
                { symbol: 'I_{\\mathrm{cut}}', label: 'Utility Cut', value: events.utilityTrenchExcavation ? 'Open' : 'Closed' },
              ]}
              sensitivityDriver="Subsurface disturbance & cap breaches"
              sourceModel="Dormancy Monitor"
            />
            <FormulaInspectorCard
              label="Active / Complete Edges"
              value={`${result.activeCompleteLinkages} / ${result.edges.length}`}
              sublabel={`Updated at R${String(events.samplingRound).padStart(2, '0')}`}
              formulaExpr="|E_{\mathrm{active}}| = \sum_{e \in E} \mathbf{1}\!\left[\mathbb{P}(e) \ge \tau_{\mathrm{complete}}\right]"
              equationNumber="(D.4)"
              inputs={[
                { symbol: '|E|', label: 'Total DAG Edges', value: `${result.edges.length}` },
                { symbol: '|E_{\\mathrm{act}}|', label: 'Complete Paths', value: `${result.activeCompleteLinkages}` },
              ]}
              sensitivityDriver="Source-Pathway-Receptor connectivity"
              sourceModel="Causal DAG G"
            />
          </div>
        </section>

        {/* Publication DAG Plate */}
        <EditorialFigure
          kicker={`TELLURIS CLM · STRUCTURAL CAUSAL CSM · ROUND R${String(events.samplingRound).padStart(2, '0')}`}
          title="Posterior Source–Pathway–Control–Receptor Causal Architecture"
          subtitle="Edge stroke weight encodes Bayesian posterior activation probability; dashed Imperial Claret links flag newly activated dormancy breaches. Click any node to inspect evidence."
          sourceNote={`Source: Telluris CLM Graph-VI Engine (${site.code} · ${jurisdiction.shortName})`}
          methodNote="Amortized variational belief propagation · Exact 2⁴ Shapley-SPR attribution"
          exportFilename={`fig_causal_csm_${site.code.toLowerCase()}_r${events.samplingRound}`}
          receipt={receipt}
        >
          {/* Unified Top-Center Legend */}
          <div className="flex flex-wrap items-center justify-center gap-5 mb-3 py-1.5 px-3 bg-[#f9f8f4] border border-[#d6d3cb] rounded text-xs text-[#0f172a] w-fit mx-auto">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 inline-block" style={{ backgroundColor: PUB_COLORS.prussian }} />
              Complete Linkage
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-4 h-0.5 border-t-2 border-dashed inline-block"
                style={{ borderColor: PUB_COLORS.claret }}
              />
              Dormancy Breach
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-[#cbd5e1] inline-block" />
              Incomplete / Dormant
            </span>
          </div>

          <div className="w-full overflow-x-auto border border-[#d6d3cb] rounded bg-white">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[640px] select-none">
              <defs>
                <marker id="arrow-prussian" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={PUB_COLORS.prussian} />
                </marker>
                <marker id="arrow-claret" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={PUB_COLORS.claret} />
                </marker>
                <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94a3b8" />
                </marker>
              </defs>

              {colHeaders.map((title, i) => (
                <text
                  key={title}
                  x={colX[i]}
                  y={26}
                  textAnchor="middle"
                  fill={PUB_COLORS.kickerGold}
                  className="text-[10.5px] font-bold uppercase tracking-wider"
                >
                  {title}
                </text>
              ))}

              {result.edges.map((edge) => {
                const p1 = nodePos.get(edge.from);
                const p2 = nodePos.get(edge.to);
                if (!p1 || !p2) return null;

                const x1 = p1.x + 68;
                const y1 = p1.y;
                const x2 = p2.x - 72;
                const y2 = p2.y;
                const mx = (x1 + x2) / 2;

                const isBreach = edge.status === 'Newly Activated';
                const isIncomplete = edge.status === 'Incomplete';
                const stroke = isBreach
                  ? PUB_COLORS.claret
                  : isIncomplete
                  ? '#cbd5e1'
                  : PUB_COLORS.prussian;
                const strokeW = isIncomplete ? 1.1 : 1.4 + edge.posteriorWeight * 2.8;
                const marker = isBreach
                  ? 'url(#arrow-claret)'
                  : isIncomplete
                  ? 'url(#arrow-muted)'
                  : 'url(#arrow-prussian)';

                return (
                  <g key={edge.id}>
                    <path
                      d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={strokeW}
                      strokeDasharray={isBreach ? '5 3' : undefined}
                      opacity={isIncomplete ? 0.65 : 0.88}
                      markerEnd={marker}
                    />
                    {!isIncomplete && (
                      <g>
                        <rect
                          x={mx - 14}
                          y={(y1 + y2) / 2 - 12}
                          width={28}
                          height={13}
                          rx={2}
                          fill="#ffffff"
                          opacity={0.92}
                        />
                        <text
                          x={mx}
                          y={(y1 + y2) / 2 - 2.5}
                          textAnchor="middle"
                          fill={isBreach ? PUB_COLORS.claret : PUB_COLORS.obsidian}
                          className="font-mono text-[9px] font-semibold"
                        >
                          {edge.posteriorWeight.toFixed(2)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {result.nodes.map((node) => {
                const pos = nodePos.get(node.id)!;
                const isSelected = selectedNode.id === node.id;
                const borderColor =
                  node.status === 'Breached'
                    ? PUB_COLORS.claret
                    : isSelected
                    ? PUB_COLORS.hairlineGold
                    : node.status === 'Dormant'
                    ? '#cbd5e1'
                    : PUB_COLORS.alabasterBorder;

                return (
                  <g
                    key={node.id}
                    transform={`translate(${pos.x - 68}, ${pos.y - 24})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                  >
                    <rect
                      width={136}
                      height={48}
                      rx={3}
                      fill={isSelected ? PUB_COLORS.alabaster : '#ffffff'}
                      stroke={borderColor}
                      strokeWidth={isSelected || node.status === 'Breached' ? 1.8 : 1}
                    />
                    <text x={8} y={17} fill={PUB_COLORS.footer} className="font-mono text-[10px]">
                      {node.id} · {(node.posteriorRisk * 100).toFixed(0)}%
                    </text>
                    <text x={8} y={35} fill={PUB_COLORS.obsidian} className="text-[11px] font-semibold">
                      {node.shortLabel.length > 19
                        ? `${node.shortLabel.slice(0, 18)}…`
                        : node.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </EditorialFigure>

        {/* Bottom 2-Column Split: Shapley-SPR Attributions + Dormancy Alert Log */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6">
            <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Exact Shapley-SPR Pathway Attribution
            </h3>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5 mb-4">
              Marginal share of composite receptor risk across all <MathEquation latex="2^4" /> pathway coalitions
            </p>
            <div className="space-y-4">
              {result.shapleyAttributions.map((item) => (
                <div key={item.pathwayId}>
                  <div className="flex items-baseline justify-between text-xs mb-1">
                    <span className="font-medium text-[#18181b] dark:text-[#f3f1ec]">
                      <span className="font-mono text-[#716b63] dark:text-[#8c867e] mr-1.5">
                        {item.pathwayId}
                      </span>
                      {item.pathwayLabel}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                      {item.shapleySharePct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-[#dfd9ce] dark:bg-[#262626] rounded-xs overflow-hidden">
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${Math.max(2, item.shapleySharePct)}%`,
                        backgroundColor:
                          item.status === 'Newly Activated'
                            ? PUB_COLORS.claret
                            : item.status === 'Complete'
                            ? PUB_COLORS.prussian
                            : '#94a3b8',
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-[#645f57] dark:text-[#9c968d] mt-1">
                    <span>
                      {item.status === 'Newly Activated'
                        ? '✖ Newly activated'
                        : item.status === 'Complete'
                        ? '● Complete linkage'
                        : '○ Incomplete'}
                    </span>
                    <span className="font-mono tabular-nums">
                      ΔRisk: +{(item.marginalRiskDelta * 100).toFixed(1)} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6">
            <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
              Dormancy Breach Monitor
            </h3>
            <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5 mb-4">
              Detects incomplete SPR linkages shifting into active transport states
            </p>
            {result.dormancyAlerts.length === 0 ? (
              <div className="py-8 text-center border border-[#cfc8bc] dark:border-[#2a2a2a] rounded bg-[#ece7de]/50 dark:bg-[#141414]">
                <div className="text-xs font-medium text-[#0f766e] dark:text-[#34d399]">
                  ● No Dormancy Breaches Detected
                </div>
                <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-1 max-w-xs mx-auto">
                  All dormant fracture and utility trench pathways remain below activation threshold.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#d8d2c7] dark:divide-[#262626] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded">
                {result.dormancyAlerts.map((alert) => (
                  <div key={alert.id} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                        {alert.linkageLabel}
                      </span>
                      <span
                        className={`font-mono font-medium shrink-0 ${
                          alert.severity === 'Critical'
                            ? 'text-[#9f1d35] dark:text-[#f87171]'
                            : 'text-[#b07d2b] dark:text-[#fbbf24]'
                        }`}
                      >
                        {alert.severity === 'Critical' ? '✖ Critical' : '▲ Elevated'}
                      </span>
                    </div>
                    <p className="text-[#524d46] dark:text-[#a8a298]">{alert.trigger}</p>
                    <div className="font-mono tabular-nums text-[11px] text-[#645f57] dark:text-[#9c968d]">
                      Edge {alert.edgeId}: {(alert.prevProb * 100).toFixed(0)}% →{' '}
                      <strong className="text-[#9f1d35] dark:text-[#f87171]">
                        {(alert.currProb * 100).toFixed(0)}%
                      </strong>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Interactive Custom Causal DAG Node & Control Editor */}
        <section className="bg-[#f4f1ea] dark:bg-[#171717] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#cfc8bc] dark:border-[#2a2a2a]">
            <div>
              <h3 className="text-sm font-semibold text-[#18181b] dark:text-[#f3f1ec]">
                Interactive Custom Site Causal DAG Editor
              </h3>
              <p className="text-xs text-[#645f57] dark:text-[#9c968d] mt-0.5">
                Inject custom site-specific Sources, Preferential Pathways, or Engineering Controls to test live marginal shifts on Composite Receptor Risk
              </p>
            </div>
            <div className="text-right font-mono text-xs tabular-nums">
              <div className="text-[#645f57] dark:text-[#9c968d]">
                Adjusted Receptor Risk:{' '}
                <strong
                  className={
                    customDagImpact.deltaPts > 0.5
                      ? 'text-[#9f1d35] dark:text-[#f87171]'
                      : customDagImpact.deltaPts < -0.5
                      ? 'text-[#0f766e] dark:text-[#34d399]'
                      : 'text-[#18181b] dark:text-[#f3f1ec]'
                  }
                >
                  {customDagImpact.adjustedRiskPct.toFixed(1)}%
                </strong>
              </div>
              <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                Baseline {customDagImpact.baseRiskPct.toFixed(1)}% (Δ{' '}
                {customDagImpact.deltaPts >= 0 ? '+' : ''}
                {customDagImpact.deltaPts.toFixed(1)} pts)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center text-xs">
            <input
              type="text"
              value={newNodeLabel}
              onChange={(e) => setNewNodeLabel(e.target.value)}
              placeholder="Add site node (e.g., Fractured Basalt Seam or PRB Trench)"
              className="md:col-span-5 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec]"
            />
            <select
              value={newNodeKind}
              onChange={(e) => setNewNodeKind(e.target.value as 'source' | 'pathway' | 'control')}
              aria-label="Custom DAG node type"
              className="md:col-span-3 px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#141414] text-[#18181b] dark:text-[#f3f1ec]"
            >
              <option value="source">Source Node (+Risk)</option>
              <option value="pathway">Pathway Node (+Risk)</option>
              <option value="control">Engineering Control (−Risk)</option>
            </select>
            <div className="md:col-span-2 flex items-center gap-1.5">
              <input
                type="range"
                min={0.1}
                max={0.95}
                step={0.05}
                value={newNodeProb}
                onChange={(e) => setNewNodeProb(parseFloat(e.target.value))}
                className="sci-slider"
              />
              <span className="font-mono text-[11px] tabular-nums shrink-0">
                {Math.round(newNodeProb * 100)}%
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!newNodeLabel.trim()) return;
                setCustomDagNodes((prev) => [
                  ...prev,
                  {
                    id: `C${prev.length + 1}`,
                    label: newNodeLabel.trim(),
                    kind: newNodeKind,
                    prob: newNodeProb,
                    active: true,
                  },
                ]);
                setNewNodeLabel('');
              }}
              className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 font-semibold rounded bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#111] hover:opacity-90"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Node
            </button>
          </div>

          <div className="divide-y divide-[#e2dcd2] dark:divide-[#262626] border border-[#d6d0c4] dark:border-[#2a2a2a] rounded bg-white dark:bg-[#18181b]">
            {customDagNodes.map((node) => (
              <div
                key={node.id}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={node.active}
                    onChange={(e) =>
                      setCustomDagNodes((prev) =>
                        prev.map((n) => (n.id === node.id ? { ...n, active: e.target.checked } : n))
                      )
                    }
                    className="accent-[#9f1d35] h-4 w-4 shrink-0"
                  />
                  <span className="font-mono text-[11px] text-[#645f57] dark:text-[#9c968d] shrink-0">
                    [{node.kind.toUpperCase()}]
                  </span>
                  <span className="font-medium text-[#18181b] dark:text-[#f3f1ec] truncate">
                    {node.label}
                  </span>
                </label>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#645f57] dark:text-[#9c968d]">P/Eff</span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.95}
                      step={0.05}
                      value={node.prob}
                      onChange={(e) => {
                        const v = parseFloat(e.target.value);
                        setCustomDagNodes((prev) =>
                          prev.map((n) => (n.id === node.id ? { ...n, prob: v } : n))
                        );
                      }}
                      className="w-20 sci-slider"
                    />
                    <span className="font-mono text-[11px] tabular-nums w-8 text-right">
                      {Math.round(node.prob * 100)}%
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomDagNodes((prev) => prev.filter((n) => n.id !== node.id))
                    }
                    className="p-1 text-[#716b63] hover:text-[#b91c1c]"
                    aria-label={`Remove ${node.label}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
});
