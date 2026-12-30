import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  FlaskConical,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  Wind,
} from 'lucide-react';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import {
  AMENDMENT_SPECS,
  computeAquiferTest,
  computeCapAndPrbDesign,
  computeIscoDosing,
  computeVaporIntrusion,
  getDefaultAquiferTestParams,
  getDefaultCapPrbParams,
  getDefaultIscoParams,
  getDefaultVaporParams,
  VAPOR_CHEMICALS,
  type AmendmentId,
  type AquiferTestMode,
  type AquiferTestParams,
  type CapAndPrbParams,
  type IscoDosingParams,
  type VaporChemicalId,
  type VaporIntrusionParams,
} from '../models/subsurfaceGeochemEngineering';
import { EditorialFigure, PUB_COLORS } from './EditorialFigure';
import { FormulaInspectorCard } from './FormulaInspectorCard';
import { MathEquation } from './MathEquation';

export interface BoqPushPayload {
  description: string;
  category: 'Mobilization' | 'Drilling & Wells' | 'Remediation CapEx' | 'Laboratory & Sampling' | 'Reporting & Audit';
  unit: string;
  quantity: number;
  unitRate: number;
}

interface SubsurfaceGeochemTabsProps {
  activeTab: 'vi' | 'isco' | 'aquifer' | 'cap_prb';
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  focusedMode?: boolean;
  onPushAquiferKT?: (kMDay: number, tM2Day: number, sourceLabel: string) => void;
  onPushBoqItem?: (item: BoqPushPayload) => void;
  onOpenChemDesk?: () => void;
}

export const SubsurfaceGeochemTabs: React.FC<SubsurfaceGeochemTabsProps> = ({
  activeTab,
  site,
  jurisdiction,
  receipt,
  focusedMode = false,
  onPushAquiferKT,
  onPushBoqItem,
  onOpenChemDesk,
}) => {
  const cur = jurisdiction.currency;

  const [viParams, setViParams] = useState<VaporIntrusionParams>(() => getDefaultVaporParams(site));
  const [iscoParams, setIscoParams] = useState<IscoDosingParams>(() => getDefaultIscoParams(site));
  const [aqParams, setAqParams] = useState<AquiferTestParams>(() => getDefaultAquiferTestParams(site, 'pumping_cj'));
  const [capParams, setCapParams] = useState<CapAndPrbParams>(() => getDefaultCapPrbParams(site));

  const [hoverViIdx, setHoverViIdx] = useState<number | null>(null);
  const [hoverIscoIdx, setHoverIscoIdx] = useState<number | null>(null);
  const [hoverAqIdx, setHoverAqIdx] = useState<number | null>(null);
  const [hoverPrbIdx, setHoverPrbIdx] = useState<number | null>(null);
  const [pushedBanner, setPushedBanner] = useState<string | null>(null);

  useEffect(() => {
    setViParams(getDefaultVaporParams(site));
    setIscoParams(getDefaultIscoParams(site));
    setAqParams(getDefaultAquiferTestParams(site, 'pumping_cj'));
    setCapParams(getDefaultCapPrbParams(site));
  }, [site]);

  const viRes = useMemo(() => computeVaporIntrusion(viParams, jurisdiction), [viParams, jurisdiction]);
  const iscoRes = useMemo(() => computeIscoDosing(iscoParams, jurisdiction), [iscoParams, jurisdiction]);
  const aqRes = useMemo(() => computeAquiferTest(aqParams), [aqParams]);
  const capRes = useMemo(() => computeCapAndPrbDesign(capParams, jurisdiction), [capParams, jurisdiction]);

  const flashPush = (msg: string) => {
    setPushedBanner(msg);
    window.setTimeout(() => setPushedBanner((c) => (c === msg ? null : c)), 3200);
  };

  /* ==========================================================================
   * TAB 5: VAPOR INTRUSION (JOHNSON–ETTINGER 1991 + SSD MITIGATION)
   * ======================================================================== */
  if (activeTab === 'vi') {
    const W = 720;
    const H = 290;
    const padL = 70;
    const padR = 28;
    const padT = 22;
    const padB = 42;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const maxConc = Math.max(1, viRes.sourceVaporUgM3);
    const maxDepth = Math.max(1, viParams.depthToGwM);
    const toX = (c: number) => {
      const logC = Math.log10(Math.max(1e-3, c));
      const logMax = Math.log10(Math.max(1, maxConc * 1.3));
      const logMin = Math.log10(Math.max(1e-3, Math.min(viRes.mitigatedIndoorAirUgM3, viRes.vislIndoorLimitUgM3) * 0.3));
      const frac = (logC - logMin) / Math.max(0.5, logMax - logMin);
      return padL + Math.max(0, Math.min(1, frac)) * pw;
    };
    const toY = (d: number) => padT + (d / maxDepth) * ph;

    const polyPath = viRes.depthProfile
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.soilGasUgM3).toFixed(1)} ${toY(pt.depthM).toFixed(1)}`)
      .join(' ');
    const hov = hoverViIdx !== null ? viRes.depthProfile[hoverViIdx] : null;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-3 bg-[#f7f4ee] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-[#9f1d35]" />
              Johnson–Ettinger VI Inputs
            </h3>
            {onOpenChemDesk && (
              <button
                type="button"
                onClick={onOpenChemDesk}
                className="text-[11px] font-semibold text-[#1d4e89] dark:text-[#93c5fd] hover:underline"
              >
                Chem Desk →
              </button>
            )}
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-medium mb-1">Volatile Chemical (Henry&apos;s Law)</label>
              <select
                value={viParams.chemicalId}
                onChange={(e) => setViParams((p) => ({ ...p, chemicalId: e.target.value as VaporChemicalId }))}
                className="w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] text-xs"
              >
                {Object.values(VAPOR_CHEMICALS).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (H&apos; = {c.henryDimless})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setViParams((p) => ({ ...p, receptorScenario: 'residential' }))}
                className={`px-2 py-1.5 rounded border text-[11px] font-semibold ${
                  viParams.receptorScenario === 'residential'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b]'
                    : 'bg-white dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#333]'
                }`}
              >
                Residential VISL
              </button>
              <button
                type="button"
                onClick={() => setViParams((p) => ({ ...p, receptorScenario: 'commercial' }))}
                className={`px-2 py-1.5 rounded border text-[11px] font-semibold ${
                  viParams.receptorScenario === 'commercial'
                    ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b]'
                    : 'bg-white dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#333]'
                }`}
              >
                Commercial VISL
              </button>
            </div>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Groundwater Conc (C_gw)</span>
                <strong>{viParams.gwConcUgL} µg/L</strong>
              </div>
              <input
                type="range"
                min={1}
                max={2500}
                step={5}
                value={viParams.gwConcUgL}
                onChange={(e) => setViParams((p) => ({ ...p, gwConcUgL: Number(e.target.value) }))}
                className="w-full accent-[#9f1d35]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Depth to Water Table (L_T)</span>
                <strong>{viParams.depthToGwM.toFixed(1)} m</strong>
              </div>
              <input
                type="range"
                min={1.2}
                max={15}
                step={0.3}
                value={viParams.depthToGwM}
                onChange={(e) => setViParams((p) => ({ ...p, depthToGwM: Number(e.target.value) }))}
                className="w-full accent-[#1d4e89]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Building Footprint (A_B)</span>
                <strong>{viParams.buildingAreaM2} m²</strong>
              </div>
              <input
                type="range"
                min={60}
                max={1200}
                step={20}
                value={viParams.buildingAreaM2}
                onChange={(e) => setViParams((p) => ({ ...p, buildingAreaM2: Number(e.target.value) }))}
                className="w-full accent-[#1d4e89]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Indoor Depressurization (ΔP)</span>
                <strong>{viParams.deltaPPa.toFixed(1)} Pa</strong>
              </div>
              <input
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={viParams.deltaPPa}
                onChange={(e) => setViParams((p) => ({ ...p, deltaPPa: Number(e.target.value) }))}
                className="w-full accent-[#0f766e]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Vadose Air-Filled Moisture (θ_w)</span>
                <strong>{viParams.waterFilledPorosity.toFixed(2)}</strong>
              </div>
              <input
                type="range"
                min={0.04}
                max={0.32}
                step={0.02}
                value={viParams.waterFilledPorosity}
                onChange={(e) => setViParams((p) => ({ ...p, waterFilledPorosity: Number(e.target.value) }))}
                className="w-full accent-[#0f766e]"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] cursor-pointer">
              <div>
                <div className="font-semibold text-xs">Active SSD Mitigation System</div>
                <div className="text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  {viRes.ssdSuctionPoints} suction pit(s) · {viRes.ssdBlowerFlowCfm} cfm · {viRes.ssdBlowerPowerKw} kW
                </div>
              </div>
              <input
                type="checkbox"
                checked={viParams.ssdActive}
                onChange={(e) => setViParams((p) => ({ ...p, ssdActive: e.target.checked }))}
                className="w-4 h-4 accent-[#0f766e]"
              />
            </label>

            {onPushBoqItem && (
              <button
                type="button"
                onClick={() => {
                  onPushBoqItem({
                    description: `Sub-Slab Depressurization (SSD) Mitigation (${viRes.ssdSuctionPoints} pits, ${viRes.ssdBlowerFlowCfm} cfm)`,
                    category: 'Remediation CapEx',
                    unit: 'system',
                    quantity: 1,
                    unitRate: viRes.ssdCapexEst,
                  });
                  flashPush(`Pushed SSD Mitigation (${cur} ${viRes.ssdCapexEst.toLocaleString()}) to BoQ Estimator.`);
                }}
                className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push SSD System ({cur} {viRes.ssdCapexEst.toLocaleString()}) to BoQ
              </button>
            )}
            {pushedBanner && (
              <div className="p-2 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] text-[11px] font-medium">
                {pushedBanner}
              </div>
            )}
          </div>
        </aside>

        <div className="lg:col-span-8 space-y-4">
          {!focusedMode && (
            <MathEquation
              displayMode
              equationNumber="(Eq. R.5)"
              latex="\alpha_{\mathrm{GW}} = \frac{\left(\frac{D_T^{\mathrm{eff}} A_B}{Q_B L_T}\right) \exp\!\left(\mathrm{Pe}_{\mathrm{crack}}\right)}{\exp\!\left(\mathrm{Pe}_{\mathrm{crack}}\right) + \left(\frac{D_T^{\mathrm{eff}} A_B}{Q_B L_T}\right) + \left(\frac{D_T^{\mathrm{eff}} A_B}{Q_{\mathrm{soil}} L_T}\right)\!\left(\exp(\mathrm{Pe}_{\mathrm{crack}})-1\right)}, \quad C_{\mathrm{in}} = C_{\mathrm{gw}} H' \alpha_{\mathrm{GW}}"
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Indoor Air Conc"
              value={`${viRes.mitigatedIndoorAirUgM3.toFixed(3)} µg/m³`}
              sublabel={`VISL Limit: ${viRes.vislIndoorLimitUgM3} µg/m³`}
              valueClassName={viRes.exceedsVisl ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
              formulaExpr="C_{\mathrm{in}} = C_{\mathrm{gw}} \cdot 10^3 H' \cdot \alpha_{\mathrm{GW}} \cdot (1 - \eta_{\mathrm{SSD}})"
              equationNumber="(R.5a)"
              inputs={[
                { symbol: "H'", label: "Henry's Const", value: String(viRes.chemical.henryDimless) },
                { symbol: '\\alpha_{\\mathrm{GW}}', label: 'GW Attenuation', value: viRes.alphaGw.toExponential(2) },
              ]}
              sensitivityDriver="Vadose moisture & slab crack Peclet number"
              sourceModel="Johnson–Ettinger (1991)"
            />
            <FormulaInspectorCard
              label="Cancer Risk (ILCR)"
              value={viRes.cancerRisk.toExponential(1)}
              sublabel={viRes.cancerRisk > 1e-5 ? 'Exceeds 10⁻⁵ target' : 'Within 10⁻⁵ target'}
              valueClassName={viRes.cancerRisk > 1e-5 ? 'text-[#9f1d35] dark:text-[#f87171]' : 'text-[#0f766e] dark:text-[#34d399]'}
              formulaExpr="\mathrm{ILCR} = C_{\mathrm{in}} \cdot \mathrm{EF}_{\mathrm{adj}} \cdot \mathrm{IUR}"
              equationNumber="(R.5b)"
              inputs={[
                { symbol: '\\mathrm{IUR}', label: 'Unit Risk', value: viRes.chemical.iurPerUgM3.toExponential(1) },
                { symbol: '\\mathrm{HQ}', label: 'Non-Cancer HQ', value: viRes.nonCancerHq.toFixed(2) },
              ]}
              sensitivityDriver="Indoor air concentration & receptor exposure duration"
              sourceModel="US EPA VISL"
            />
            <FormulaInspectorCard
              label="Soil Gas Entry Q_soil"
              value={`${viRes.qSoilLMin.toFixed(2)} L/min`}
              sublabel={`Crack Pe = ${viRes.pecletCrack.toFixed(2)}`}
              formulaExpr="Q_{\mathrm{soil}} = \frac{2\pi \,\Delta P\, k_v X_{\mathrm{crack}}}{\mu_{\mathrm{air}} \ln(2 Z_{\mathrm{crack}} / r_{\mathrm{crack}})}"
              equationNumber="(R.5c)"
              inputs={[
                { symbol: 'D_T^{\\mathrm{eff}}', label: 'Eff Diffusivity', value: `${viRes.dEffCm2S.toExponential(2)} cm²/s` },
                { symbol: 'Q_B', label: 'Building Vent', value: `${viRes.qBuildingM3Hr} m³/hr` },
              ]}
              sensitivityDriver="Sub-slab depressurization ΔP & soil vapor permeability"
              sourceModel="Nazaroff Advection"
            />
            <FormulaInspectorCard
              label="SSD System CapEx"
              value={`${cur} ${(viRes.ssdCapexEst / 1000).toFixed(1)}k`}
              sublabel={`${viRes.ssdSuctionPoints} pit(s) · ${viRes.ssdBlowerFlowCfm} cfm`}
              formulaExpr="\mathrm{CapEx}_{\mathrm{SSD}} = C_{\mathrm{base}} + N_{\mathrm{pits}}\, c_{\mathrm{pit}}"
              equationNumber="(R.5d)"
              inputs={[
                { symbol: 'N_{\\mathrm{pits}}', label: 'Suction Points', value: String(viRes.ssdSuctionPoints) },
                { symbol: 'P_{\\mathrm{fan}}', label: 'Blower Load', value: `${viRes.ssdBlowerPowerKw} kW` },
              ]}
              sensitivityDriver="Slab footprint area & sub-slab aggregate radius"
              sourceModel="SSD Mitigation"
            />
          </div>

          <EditorialFigure
            kicker={`VAPOR INTRUSION PROFILE · ${viRes.chemical.name.toUpperCase()} · ${site.code}`}
            title="Vadose-Zone Soil-Gas Attenuation Profile (Water Table to Indoor Air)"
            subtitle={`Log-scale soil-gas gradient from groundwater source (${viRes.sourceVaporUgM3.toLocaleString()} µg/m³) across ${viParams.depthToGwM.toFixed(1)} m vadose zone to indoor breathing zone (${viRes.mitigatedIndoorAirUgM3.toFixed(3)} µg/m³).`}
            sourceNote={`Telluris CLM Johnson–Ettinger Engine · ${receipt}`}
            methodNote="Millington–Quirk Effective Diffusivity & Nazaroff Crack Advection"
            exportFilename={`fig_vapor_intrusion_${site.code.toLowerCase()}`}
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
              <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
              {/* VISL indoor threshold vertical line */}
              <line
                x1={toX(viRes.vislIndoorLimitUgM3)}
                y1={padT}
                x2={toX(viRes.vislIndoorLimitUgM3)}
                y2={padT + ph}
                stroke={PUB_COLORS.claret}
                strokeDasharray="5 4"
                strokeWidth={1.6}
              />
              <text
                x={toX(viRes.vislIndoorLimitUgM3) + 5}
                y={padT + 14}
                fontSize={10}
                fill={PUB_COLORS.claret}
                fontWeight={700}
              >
                VISL Limit ({viRes.vislIndoorLimitUgM3} µg/m³)
              </text>

              {/* Profile path */}
              <path d={polyPath} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.6} />

              {viRes.depthProfile.map((pt, idx) => (
                <circle
                  key={pt.depthM}
                  cx={toX(pt.soilGasUgM3)}
                  cy={toY(pt.depthM)}
                  r={hoverViIdx === idx ? 5.5 : 3.5}
                  fill={idx === 0 ? (viRes.exceedsVisl ? PUB_COLORS.claret : PUB_COLORS.teal) : PUB_COLORS.prussian}
                  stroke="#fff"
                  strokeWidth={1.2}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverViIdx(idx)}
                  onMouseLeave={() => setHoverViIdx(null)}
                />
              ))}

              {/* Depth ticks */}
              {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                const d = f * maxDepth;
                const y = toY(d);
                return (
                  <g key={f}>
                    <line x1={padL - 5} y1={y} x2={padL} y2={y} stroke="#645f57" />
                    <text x={padL - 9} y={y + 3} textAnchor="end" fontSize={10} fill="#524d46">
                      {d.toFixed(1)} m
                    </text>
                  </g>
                );
              })}

              <text x={padL + pw / 2} y={H - 10} textAnchor="middle" fontSize={10.5} fill="#524d46" fontWeight={600}>
                Vapor Concentration (µg/m³, log₁₀ scale) — Left: Indoor Air | Right: Groundwater Source
              </text>
              <text
                x={16}
                y={padT + ph / 2}
                textAnchor="middle"
                fontSize={10.5}
                fill="#524d46"
                fontWeight={600}
                transform={`rotate(-90 16 ${padT + ph / 2})`}
              >
                Depth Below Slab (m)
              </text>

              {hov && (
                <g>
                  <line x1={padL} y1={toY(hov.depthM)} x2={padL + pw} y2={toY(hov.depthM)} stroke="#8c867e" strokeDasharray="3 3" />
                  <rect x={padL + 10} y={padT + ph - 46} width={235} height={36} rx={4} fill="#18181b" fillOpacity={0.92} />
                  <text x={padL + 18} y={padT + ph - 30} fontSize={10} fill="#f3f1ec" fontWeight={700}>
                    Depth: {hov.depthM.toFixed(2)} m bgl
                  </text>
                  <text x={padL + 18} y={padT + ph - 16} fontSize={10} fill="#93c5fd">
                    Conc: {hov.soilGasUgM3.toLocaleString()} µg/m³ · α = {hov.attenuationFactor.toExponential(2)}
                  </text>
                </g>
              )}
            </svg>
          </EditorialFigure>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * TAB 6: ISCO / ISCR CHEMICAL AMENDMENT & STOICHIOMETRIC DOSING
   * ======================================================================== */
  if (activeTab === 'isco') {
    const W = 720;
    const H = 285;
    const padL = 74;
    const padR = 24;
    const padT = 24;
    const padB = 48;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const maxCost = Math.max(10000, ...iscoRes.comparison.map((r) => r.totalCost));
    const barW = pw / iscoRes.comparison.length - 18;
    const hov = hoverIscoIdx !== null ? iscoRes.comparison[hoverIscoIdx] : null;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-3 bg-[#f7f4ee] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-[#0f766e]" />
              ISCO / ISCR Dosing Controls
            </h3>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <label className="block font-medium mb-1">Chemical Amendment</label>
              <select
                value={iscoParams.amendmentId}
                onChange={(e) => setIscoParams((p) => ({ ...p, amendmentId: e.target.value as AmendmentId }))}
                className="w-full px-2.5 py-1.5 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] text-xs"
              >
                {Object.values(AMENDMENT_SPECS).map((a) => (
                  <option key={a.id} value={a.id}>
                    [{a.mechanism}] {a.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Treatment Footprint Area</span>
                <strong>{iscoParams.targetAreaM2} m²</strong>
              </div>
              <input
                type="range"
                min={200}
                max={6000}
                step={100}
                value={iscoParams.targetAreaM2}
                onChange={(e) => setIscoParams((p) => ({ ...p, targetAreaM2: Number(e.target.value) }))}
                className="w-full accent-[#0f766e]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Vertical Treatment Zone</span>
                <strong>{iscoParams.treatmentThicknessM.toFixed(1)} m</strong>
              </div>
              <input
                type="range"
                min={1.5}
                max={12}
                step={0.5}
                value={iscoParams.treatmentThicknessM}
                onChange={(e) => setIscoParams((p) => ({ ...p, treatmentThicknessM: Number(e.target.value) }))}
                className="w-full accent-[#1d4e89]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Mean Contaminant Conc</span>
                <strong>{iscoParams.meanContaminantMgKg} mg/kg</strong>
              </div>
              <input
                type="range"
                min={1}
                max={150}
                step={1}
                value={iscoParams.meanContaminantMgKg}
                onChange={(e) => setIscoParams((p) => ({ ...p, meanContaminantMgKg: Number(e.target.value) }))}
                className="w-full accent-[#9f1d35]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Natural Oxidant Demand (NOD)</span>
                <strong>{iscoParams.soilNodGKg.toFixed(1)} g/kg</strong>
              </div>
              <input
                type="range"
                min={0.5}
                max={18}
                step={0.5}
                value={iscoParams.soilNodGKg}
                onChange={(e) => setIscoParams((p) => ({ ...p, soilNodGKg: Number(e.target.value) }))}
                className="w-full accent-[#9f1d35]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Injection ROI (Radius of Influence)</span>
                <strong>{iscoParams.injectionRoiM.toFixed(1)} m</strong>
              </div>
              <input
                type="range"
                min={2.0}
                max={8.0}
                step={0.2}
                value={iscoParams.injectionRoiM}
                onChange={(e) => setIscoParams((p) => ({ ...p, injectionRoiM: Number(e.target.value) }))}
                className="w-full accent-[#1d4e89]"
              />
            </label>

            <label className="block">
              <div className="flex justify-between font-mono text-[11px]">
                <span>Stoichiometric Safety Factor</span>
                <strong>{iscoParams.safetyFactor.toFixed(1)}×</strong>
              </div>
              <input
                type="range"
                min={1.0}
                max={3.5}
                step={0.1}
                value={iscoParams.safetyFactor}
                onChange={(e) => setIscoParams((p) => ({ ...p, safetyFactor: Number(e.target.value) }))}
                className="w-full accent-[#0f766e]"
              />
            </label>

            {onPushBoqItem && (
              <button
                type="button"
                onClick={() => {
                  onPushBoqItem({
                    description: `${iscoRes.spec.name} Injection (${iscoRes.totalReagentTonnes} t across ${iscoRes.injectionPoints} DPT points)`,
                    category: 'Remediation CapEx',
                    unit: 'program',
                    quantity: 1,
                    unitRate: iscoRes.totalProgramCost,
                  });
                  flashPush(`Pushed ${iscoRes.spec.name} (${cur} ${iscoRes.totalProgramCost.toLocaleString()}) to BoQ Estimator.`);
                }}
                className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push Amendment Program to BoQ
              </button>
            )}
            {pushedBanner && (
              <div className="p-2 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] text-[11px] font-medium">
                {pushedBanner}
              </div>
            )}
          </div>
        </aside>

        <div className="lg:col-span-8 space-y-4">
          {!focusedMode && (
            <MathEquation
              displayMode
              equationNumber="(Eq. R.6)"
              latex={`M_{\\mathrm{reag}} = \\mathrm{SF} \\cdot \\left( M_{\\mathrm{COC}} \\, \\nu_{\\mathrm{stoich}} + M_{\\mathrm{soil}} \\, \\mathrm{NOD} \\, \\phi_{\\mathrm{ox}} \\right), \\qquad ${iscoRes.spec.formulaLatex}`}
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Total Reagent Mass"
              value={`${iscoRes.totalReagentTonnes.toFixed(1)} t`}
              sublabel={`NOD share: ${iscoRes.nodSharePct}% of total demand`}
              formulaExpr="M_{\mathrm{reag}} = \mathrm{SF}\,(M_{\mathrm{COD}} + M_{\mathrm{NOD}})"
              equationNumber="(R.6a)"
              inputs={[
                { symbol: 'M_{\\mathrm{COC}}', label: 'Target Mass', value: `${iscoRes.contaminantMassKg} kg` },
                { symbol: 'M_{\\mathrm{NOD}}', label: 'Soil NOD Demand', value: `${(iscoRes.nodReagentKg / 1000).toFixed(1)} t` },
              ]}
              sensitivityDriver="Natural Oxidant Demand (NOD) & safety factor SF"
              sourceModel={iscoRes.spec.mechanism}
            />
            <FormulaInspectorCard
              label="Injection Grid Points"
              value={`${iscoRes.injectionPoints} pts`}
              sublabel={`Spacing: ${iscoRes.wellSpacingM} m hexagonal`}
              formulaExpr="N_{\mathrm{inj}} = \left\lceil \frac{A_{\mathrm{target}}}{1.85\,\mathrm{ROI}^2} \right\rceil"
              equationNumber="(R.6b)"
              inputs={[
                { symbol: 'V_{\\mathrm{pore}}', label: 'Pore Volume', value: `${iscoRes.poreVolumeM3} m³` },
                { symbol: 'V_{\\mathrm{sol}}', label: 'Injectate Vol', value: `${iscoRes.solutionVolumeM3} m³` },
              ]}
              sensitivityDriver="Design injection ROI & target plume footprint"
              sourceModel="DPT Grid Design"
            />
            <FormulaInspectorCard
              label="Total Program Cost"
              value={`${cur} ${(iscoRes.totalProgramCost / 1000).toFixed(0)}k`}
              sublabel={`Reagent: ${(iscoRes.reagentCost / 1000).toFixed(0)}k · Inj: ${(iscoRes.drillingAndInjectionCost / 1000).toFixed(0)}k`}
              valueClassName="text-[#1d4e89] dark:text-[#93c5fd]"
              formulaExpr="C_{\mathrm{tot}} = M_{\mathrm{reag}} c_r + N_{\mathrm{inj}} c_{\mathrm{DPT}} + C_{\mathrm{mob}}"
              equationNumber="(R.6c)"
              inputs={[
                { symbol: 'C_{\\mathrm{reag}}', label: 'Chemical Cost', value: `${cur} ${(iscoRes.reagentCost / 1000).toFixed(0)}k` },
                { symbol: 'C_{\\mathrm{inj}}', label: 'Drilling/Mob', value: `${cur} ${(iscoRes.drillingAndInjectionCost / 1000).toFixed(0)}k` },
              ]}
              sensitivityDriver="Bulk chemical unit price & injection point count"
              sourceModel="Stoichiometric Costing"
            />
            <FormulaInspectorCard
              label="Subsurface Persistence"
              value={`${iscoRes.spec.persistenceMonths} mo`}
              sublabel={iscoRes.spec.mechanism === 'ISCR' ? 'Long-term anaerobic longevity' : 'Active oxidant contact window'}
              formulaExpr="t_{\mathrm{active}} = f(\mathrm{Amendment},\, \mathrm{NOD},\, v_{\mathrm{gw}})"
              equationNumber="(R.6d)"
              inputs={[
                { symbol: 'V_{\\mathrm{zone}}', label: 'Soil Volume', value: `${iscoRes.treatmentVolumeM3} m³` },
                { symbol: 'M_{\\mathrm{soil}}', label: 'Dry Soil Mass', value: `${iscoRes.soilMassTonnes} t` },
              ]}
              sensitivityDriver="Amendment chemistry & groundwater seepage flush rate"
              sourceModel="ITRC ISCO/ISCR"
            />
          </div>

          <EditorialFigure
            kicker={`ISCO / ISCR AMENDMENT BENCHMARK · ${site.code}`}
            title="Five-Amendment Total Program Cost & Soil NOD Dominance Comparison"
            subtitle={`Deterministic reagent + DPT delivery cost across ${iscoRes.treatmentVolumeM3.toLocaleString()} m³ target volume (NOD = ${iscoParams.soilNodGKg} g/kg, SF = ${iscoParams.safetyFactor}×).`}
            sourceNote={`Telluris CLM Stoichiometric Dosing Engine · ${receipt}`}
            methodNote="ITRC ISCO/ISCR Stoichiometric Mass Balance & Hexagonal DPT Spacing"
            exportFilename={`fig_isco_iscr_${site.code.toLowerCase()}`}
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
              <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
              {iscoRes.comparison.map((row, idx) => {
                const x = padL + 12 + idx * (barW + 18);
                const hTotal = (row.totalCost / maxCost) * (ph - 16);
                const y = padT + ph - hTotal;
                const active = row.id === iscoParams.amendmentId;
                return (
                  <g
                    key={row.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIscoIdx(idx)}
                    onMouseLeave={() => setHoverIscoIdx(null)}
                    onClick={() => setIscoParams((p) => ({ ...p, amendmentId: row.id }))}
                  >
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={hTotal}
                      rx={3}
                      fill={active ? PUB_COLORS.claret : row.mechanism === 'ISCR' ? PUB_COLORS.teal : PUB_COLORS.prussian}
                      fillOpacity={hoverIscoIdx === idx ? 1 : 0.85}
                    />
                    <text x={x + barW / 2} y={y - 6} textAnchor="middle" fontSize={10} fontWeight={700} fill="#18181b">
                      {cur} {(row.totalCost / 1000).toFixed(0)}k
                    </text>
                    <text x={x + barW / 2} y={padT + ph + 16} textAnchor="middle" fontSize={10} fontWeight={active ? 700 : 500} fill="#3f3a34">
                      {row.id.toUpperCase()}
                    </text>
                    <text x={x + barW / 2} y={padT + ph + 29} textAnchor="middle" fontSize={9} fill="#645f57">
                      {row.totalReagentTonnes} t · {row.mechanism}
                    </text>
                  </g>
                );
              })}

              {hov && (
                <g>
                  <rect x={padL + pw - 235} y={padT + 8} width={225} height={46} rx={4} fill="#18181b" fillOpacity={0.92} />
                  <text x={padL + pw - 226} y={padT + 24} fontSize={10} fill="#f3f1ec" fontWeight={700}>
                    {hov.name}
                  </text>
                  <text x={padL + pw - 226} y={padT + 38} fontSize={9.5} fill="#93c5fd">
                    {hov.totalReagentTonnes} t · {hov.injectionPoints} pts · NOD {hov.nodSharePct}%
                  </text>
                  <text x={padL + pw - 226} y={padT + 50} fontSize={9.5} fill="#34d399">
                    Persistence: {hov.persistenceMonths} mo · Click bar to select
                  </text>
                </g>
              )}
            </svg>
          </EditorialFigure>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * TAB 7: AQUIFER SLUG (BOUWER–RICE) & PUMPING TEST (COOPER–JACOB) ANALYZER
   * ======================================================================== */
  if (activeTab === 'aquifer') {
    const W = 720;
    const H = 290;
    const padL = 68;
    const padR = 24;
    const padT = 22;
    const padB = 44;
    const pw = W - padL - padR;
    const ph = H - padT - padB;
    const curve = aqRes.fittedCurve;
    const xs = curve.map((c) => c.xPlot);
    const minX = xs.length ? Math.min(...xs) : 0;
    const maxX = xs.length ? Math.max(...xs) : 1;
    const yVals = curve.flatMap((c) => [c.observed, c.fitted]);
    const minY = aqParams.mode === 'pumping_cj' ? 0 : 0.01;
    const maxY = aqParams.mode === 'pumping_cj' ? Math.max(0.5, ...yVals) * 1.15 : 1.05;

    const toX = (x: number) => padL + ((x - minX) / Math.max(0.01, maxX - minX)) * pw;
    const toY = (v: number) => {
      if (aqParams.mode === 'pumping_cj') {
        return padT + ph - ((v - minY) / Math.max(0.01, maxY - minY)) * ph;
      }
      const lv = Math.log10(Math.max(0.01, v));
      const frac = (lv - Math.log10(0.01)) / (Math.log10(1.05) - Math.log10(0.01));
      return padT + ph - Math.max(0, Math.min(1, frac)) * ph;
    };

    const fitPath = curve
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.xPlot).toFixed(1)} ${toY(pt.fitted).toFixed(1)}`)
      .join(' ');
    const hov = hoverAqIdx !== null ? curve[hoverAqIdx] : null;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="lg:col-span-4 space-y-3 bg-[#f7f4ee] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4">
          <div className="flex items-center justify-between border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#1d4e89]" />
              Field Hydraulic Test Data
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(['pumping_cj', 'slug_br'] as AquiferTestMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setAqParams(getDefaultAquiferTestParams(site, m))}
                className={`px-2 py-1.5 rounded border text-[11px] font-semibold ${
                  aqParams.mode === m
                    ? 'bg-[#1d4e89] text-white border-[#1d4e89]'
                    : 'bg-white dark:bg-[#1a1a1a] border-[#cfc8bc] dark:border-[#333]'
                }`}
              >
                {m === 'pumping_cj' ? 'Cooper–Jacob Pump' : 'Bouwer–Rice Slug'}
              </button>
            ))}
          </div>

          <div className="space-y-2 text-xs">
            {aqParams.mode === 'pumping_cj' ? (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="text-[10px] font-mono text-[#645f57]">Q (m³/d)</span>
                    <input
                      type="number"
                      value={aqParams.pumpingRateM3Day}
                      onChange={(e) => setAqParams((p) => ({ ...p, pumpingRateM3Day: Number(e.target.value) || 10 }))}
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-mono text-[#645f57]">Obs r (m)</span>
                    <input
                      type="number"
                      value={aqParams.obsDistanceM}
                      onChange={(e) => setAqParams((p) => ({ ...p, obsDistanceM: Number(e.target.value) || 5 }))}
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-mono text-[#645f57]">Thick b (m)</span>
                    <input
                      type="number"
                      value={aqParams.aquiferThicknessM}
                      onChange={(e) => setAqParams((p) => ({ ...p, aquiferThicknessM: Number(e.target.value) || 5 }))}
                      className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                    />
                  </label>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="text-[10px] font-mono text-[#645f57]">r_c (m)</span>
                  <input
                    type="number"
                    step={0.005}
                    value={aqParams.casingRadiusM}
                    onChange={(e) => setAqParams((p) => ({ ...p, casingRadiusM: Number(e.target.value) || 0.025 }))}
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-mono text-[#645f57]">Screen L_e (m)</span>
                  <input
                    type="number"
                    step={0.5}
                    value={aqParams.screenLengthM}
                    onChange={(e) => setAqParams((p) => ({ ...p, screenLengthM: Number(e.target.value) || 3 }))}
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] font-mono text-[#645f57]">ln(Re/rw)</span>
                  <input
                    type="number"
                    step={0.2}
                    value={aqParams.effectiveRadiusRatioLnReRw}
                    onChange={(e) => setAqParams((p) => ({ ...p, effectiveRadiusRatioLnReRw: Number(e.target.value) || 2.8 }))}
                    className="w-full px-2 py-1 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] font-mono text-xs"
                  />
                </label>
              </div>
            )}

            <div className="border border-[#d6d0c4] dark:border-[#2c2c2c] rounded bg-white dark:bg-[#18181b] overflow-hidden">
              <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#f4f1ea] dark:bg-[#202020] text-[10px] font-mono font-bold uppercase">
                <span>Time (min)</span>
                <span>{aqParams.mode === 'pumping_cj' ? 'Drawdown s (m)' : 'Head Ratio H_t/H_0'}</span>
                <button
                  type="button"
                  onClick={() =>
                    setAqParams((p) => ({
                      ...p,
                      dataPoints: [
                        ...p.dataPoints,
                        {
                          timeMin: (p.dataPoints[p.dataPoints.length - 1]?.timeMin ?? 10) * 1.5,
                          value: p.mode === 'pumping_cj' ? 1.5 : 0.12,
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-0.5 text-[#0f766e] hover:underline"
                >
                  <Plus className="w-3 h-3" /> Row
                </button>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-[#ece7de] dark:divide-[#262626]">
                {aqParams.dataPoints.map((pt, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1 px-2 py-1 items-center">
                    <input
                      type="number"
                      step="any"
                      value={pt.timeMin}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAqParams((p) => ({
                          ...p,
                          dataPoints: p.dataPoints.map((d, i) => (i === idx ? { ...d, timeMin: val } : d)),
                        }));
                      }}
                      className="col-span-5 px-1.5 py-0.5 rounded border border-[#ddd6ca] dark:border-[#303030] bg-transparent font-mono text-[11px]"
                    />
                    <input
                      type="number"
                      step="any"
                      value={pt.value}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setAqParams((p) => ({
                          ...p,
                          dataPoints: p.dataPoints.map((d, i) => (i === idx ? { ...d, value: val } : d)),
                        }));
                      }}
                      className="col-span-5 px-1.5 py-0.5 rounded border border-[#ddd6ca] dark:border-[#303030] bg-transparent font-mono text-[11px]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAqParams((p) => ({
                          ...p,
                          dataPoints: p.dataPoints.filter((_, i) => i !== idx),
                        }))
                      }
                      className="col-span-2 flex justify-center text-[#8c867e] hover:text-[#9f1d35]"
                      aria-label="Remove row"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {onPushAquiferKT && aqRes.hydraulicConductivityMDay > 0 && (
              <button
                type="button"
                onClick={() => {
                  onPushAquiferKT(
                    aqRes.hydraulicConductivityMDay,
                    aqRes.transmissivityM2Day,
                    aqParams.mode === 'pumping_cj' ? 'Cooper–Jacob Pump Test' : 'Bouwer–Rice Slug Test'
                  );
                  flashPush(
                    `Coupled K = ${aqRes.hydraulicConductivityMDay} m/d & T = ${aqRes.transmissivityM2Day} m²/d live into P&T Capture Designer.`
                  );
                }}
                className="w-full py-2 px-3 rounded text-xs font-semibold bg-[#1d4e89] hover:bg-[#163d6b] text-white inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push Solved K &amp; T Live to P&amp;T Studio
              </button>
            )}
            {pushedBanner && (
              <div className="p-2 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] text-[11px] font-medium">
                {pushedBanner}
              </div>
            )}
          </div>
        </aside>

        <div className="lg:col-span-8 space-y-4">
          {!focusedMode && (
            <MathEquation
              displayMode
              equationNumber="(Eq. R.7)"
              latex={
                aqParams.mode === 'pumping_cj'
                  ? 'T = \\frac{2.303\\,Q}{4\\pi\\,\\Delta s}, \\qquad K = \\frac{T}{b}, \\qquad S = \\frac{2.25\\,T\\,t_0}{r^2}'
                  : 'K = \\frac{r_c^2 \\ln(R_e / r_w)}{2 L_e} \\cdot \\frac{1}{t} \\ln\\!\\left(\\frac{H_0}{H_t}\\right), \\qquad T = K\\,b'
              }
            />
          )}

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <FormulaInspectorCard
              label="Hydraulic Conductivity K"
              value={`${aqRes.hydraulicConductivityMDay} m/d`}
              sublabel={`${aqRes.hydraulicConductivityCmS.toExponential(2)} cm/s`}
              valueClassName="text-[#0f766e] dark:text-[#34d399]"
              formulaExpr={aqParams.mode === 'pumping_cj' ? 'K = \\frac{T}{b}' : 'K = \\frac{r_c^2 \\ln(R_e/r_w)\\,\\lambda}{2 L_e}'}
              equationNumber="(R.7a)"
              inputs={[
                { symbol: 'T', label: 'Transmissivity', value: `${aqRes.transmissivityM2Day} m²/d` },
                { symbol: 'R^2', label: 'Straight-Line Fit', value: aqRes.rSquared.toFixed(4) },
              ]}
              sensitivityDriver="Semi-log drawdown slope Δs & saturated thickness b"
              sourceModel={aqRes.aquiferClass}
            />
            <FormulaInspectorCard
              label="Transmissivity T"
              value={`${aqRes.transmissivityM2Day} m²/d`}
              sublabel={`Aquifer b = ${aqParams.aquiferThicknessM} m`}
              formulaExpr="T = \frac{2.303\,Q}{4\pi\,\Delta s}"
              equationNumber="(R.7b)"
              inputs={[
                { symbol: '\\Delta s', label: 'Log-Cycle Slope', value: `${aqRes.slope} m` },
                { symbol: 'Q', label: 'Test Rate', value: `${aqParams.pumpingRateM3Day} m³/d` },
              ]}
              sensitivityDriver="Constant discharge rate Q & late-time drawdown slope"
              sourceModel="Semi-Log Fit"
            />
            <FormulaInspectorCard
              label="Storativity S"
              value={aqRes.storativity.toExponential(2)}
              sublabel={aqParams.mode === 'pumping_cj' ? `t₀ = ${aqRes.t0Min} min` : `T₃₇ = ${aqRes.t0Min} min`}
              formulaExpr="S = \frac{2.25\,T\,t_0}{r^2}"
              equationNumber="(R.7c)"
              inputs={[
                { symbol: 't_0', label: aqParams.mode === 'pumping_cj' ? 'Zero Intercept' : 'Lag Time T37', value: `${aqRes.t0Min} min` },
                { symbol: 'r', label: 'Obs Radius', value: `${aqParams.obsDistanceM} m` },
              ]}
              sensitivityDriver="Zero-drawdown time intercept t₀ & observation radius r"
              sourceModel="Storage Coefficient"
            />
            <FormulaInspectorCard
              label="Regression Fit R²"
              value={aqRes.rSquared.toFixed(4)}
              sublabel={aqRes.aquiferClass}
              valueClassName={aqRes.rSquared >= 0.94 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#b07d2b]'}
              formulaExpr="R^2 = 1 - \frac{\sum_i (y_i - \hat{y}_i)^2}{\sum_i (y_i - \bar{y})^2}"
              equationNumber="(R.7d)"
              inputs={[
                { symbol: 'N', label: 'Field Readings', value: String(aqParams.dataPoints.length) },
              ]}
              sensitivityDriver="Early-time wellbore storage & boundary linearity"
              sourceModel="OLS Diagnostics"
            />
          </div>

          <EditorialFigure
            kicker={`AQUIFER HYDRAULIC TEST · ${aqParams.mode === 'pumping_cj' ? 'COOPER–JACOB' : 'BOUWER–RICE'} · ${site.code}`}
            title={
              aqParams.mode === 'pumping_cj'
                ? 'Cooper–Jacob Semi-Log Time-Drawdown Type-Curve Fit'
                : 'Bouwer–Rice Normalized Slug Recovery Straight-Line Fit'
            }
            subtitle={`OLS straight-line solution yields K = ${aqRes.hydraulicConductivityMDay} m/d (${aqRes.hydraulicConductivityCmS.toExponential(2)} cm/s), T = ${aqRes.transmissivityM2Day} m²/d, R² = ${aqRes.rSquared.toFixed(4)}.`}
            sourceNote={`Telluris CLM Hydraulic Test Solver · ${receipt}`}
            methodNote="Cooper–Jacob Semi-Log & Bouwer–Rice Analytical OLS Regression"
            exportFilename={`fig_aquifer_test_${site.code.toLowerCase()}`}
          >
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
              <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
              <path d={fitPath} fill="none" stroke={PUB_COLORS.claret} strokeWidth={2.2} strokeDasharray="6 3" />
              {curve.map((pt, idx) => (
                <circle
                  key={idx}
                  cx={toX(pt.xPlot)}
                  cy={toY(pt.observed)}
                  r={hoverAqIdx === idx ? 6 : 4.2}
                  fill={PUB_COLORS.prussian}
                  stroke="#fff"
                  strokeWidth={1.3}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverAqIdx(idx)}
                  onMouseLeave={() => setHoverAqIdx(null)}
                />
              ))}
              <text x={padL + pw / 2} y={H - 10} textAnchor="middle" fontSize={10.5} fill="#524d46" fontWeight={600}>
                {aqParams.mode === 'pumping_cj' ? 'log₁₀ Time (min)' : 'Elapsed Time t (min)'}
              </text>
              <text
                x={18}
                y={padT + ph / 2}
                textAnchor="middle"
                fontSize={10.5}
                fill="#524d46"
                fontWeight={600}
                transform={`rotate(-90 18 ${padT + ph / 2})`}
              >
                {aqParams.mode === 'pumping_cj' ? 'Drawdown s (m)' : 'Head Ratio H_t / H_0 (log)'}
              </text>

              {hov && (
                <g>
                  <line x1={toX(hov.xPlot)} y1={padT} x2={toX(hov.xPlot)} y2={padT + ph} stroke="#8c867e" strokeDasharray="3 3" />
                  <rect x={padL + 12} y={padT + 10} width={220} height={38} rx={4} fill="#18181b" fillOpacity={0.92} />
                  <text x={padL + 20} y={padT + 25} fontSize={10} fill="#f3f1ec" fontWeight={700}>
                    t = {hov.timeMin} min
                  </text>
                  <text x={padL + 20} y={padT + 39} fontSize={9.5} fill="#93c5fd">
                    Obs: {hov.observed} · Fit: {hov.fitted}
                  </text>
                </g>
              )}
            </svg>
          </EditorialFigure>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * TAB 8: MULTI-LAYER CAP PERCOLATION & ZVI PRB PASSIVATION LONGEVITY
   * ======================================================================== */
  const W = 720;
  const H = 285;
  const padL = 62;
  const padR = 30;
  const padT = 22;
  const padB = 42;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const toX = (yr: number) => padL + (yr / 30) * pw;
  const toY = (pct: number) => padT + ph - (Math.max(0, Math.min(100, pct)) / 100) * ph;

  const kPath = capRes.longevityCurve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.year).toFixed(1)} ${toY(pt.kRatioPct).toFixed(1)}`)
    .join(' ');
  const remPath = capRes.longevityCurve
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(pt.year).toFixed(1)} ${toY(pt.removalEffPct).toFixed(1)}`)
    .join(' ');
  const hovPrb = hoverPrbIdx !== null ? capRes.longevityCurve[hoverPrbIdx] : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <aside className="lg:col-span-4 space-y-3 bg-[#f7f4ee] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md p-4">
        <div className="flex items-center justify-between border-b border-[#d6d0c4] dark:border-[#2a2a2a] pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#18181b] dark:text-[#f3f1ec] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#8a5a00]" />
            Cap Barrier &amp; ZVI PRB Controls
          </h3>
        </div>

        <div className="space-y-2.5 text-xs">
          <label className="block">
            <div className="flex justify-between font-mono text-[11px]">
              <span>Landfill Cap Area</span>
              <strong>{capParams.capAreaHa.toFixed(1)} ha</strong>
            </div>
            <input
              type="range"
              min={0.3}
              max={10}
              step={0.1}
              value={capParams.capAreaHa}
              onChange={(e) => setCapParams((p) => ({ ...p, capAreaHa: Number(e.target.value) }))}
              className="w-full accent-[#8a5a00]"
            />
          </label>

          <label className="block">
            <div className="flex justify-between font-mono text-[11px]">
              <span>Clay Liner Thickness (d_c)</span>
              <strong>{capParams.clayThicknessM.toFixed(2)} m</strong>
            </div>
            <input
              type="range"
              min={0.3}
              max={1.5}
              step={0.05}
              value={capParams.clayThicknessM}
              onChange={(e) => setCapParams((p) => ({ ...p, clayThicknessM: Number(e.target.value) }))}
              className="w-full accent-[#1d4e89]"
            />
          </label>

          <label className="flex items-center justify-between p-2 rounded border border-[#cfc8bc] dark:border-[#333] bg-white dark:bg-[#1a1a1a] cursor-pointer">
            <span className="font-semibold text-xs">HDPE Geomembrane (Composite)</span>
            <input
              type="checkbox"
              checked={capParams.geomembraneActive}
              onChange={(e) => setCapParams((p) => ({ ...p, geomembraneActive: e.target.checked }))}
              className="w-4 h-4 accent-[#0f766e]"
            />
          </label>

          <label className="block">
            <div className="flex justify-between font-mono text-[11px]">
              <span>PRB Wall Thickness</span>
              <strong>{capParams.prbThicknessM.toFixed(2)} m</strong>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.5}
              step={0.1}
              value={capParams.prbThicknessM}
              onChange={(e) => setCapParams((p) => ({ ...p, prbThicknessM: Number(e.target.value) }))}
              className="w-full accent-[#0f766e]"
            />
          </label>

          <label className="block">
            <div className="flex justify-between font-mono text-[11px]">
              <span>Groundwater TDS (Passivation Driver)</span>
              <strong>{capParams.tdsMgL} mg/L</strong>
            </div>
            <input
              type="range"
              min={150}
              max={2500}
              step={50}
              value={capParams.tdsMgL}
              onChange={(e) => setCapParams((p) => ({ ...p, tdsMgL: Number(e.target.value) }))}
              className="w-full accent-[#9f1d35]"
            />
          </label>

          {onPushBoqItem && (
            <div className="grid grid-cols-1 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onPushBoqItem({
                    description: `${capParams.geomembraneActive ? 'Composite HDPE + Clay' : 'Compacted Clay'} Cap (${capParams.capAreaHa.toFixed(1)} ha)`,
                    category: 'Remediation CapEx',
                    unit: 'ha',
                    quantity: Number(capParams.capAreaHa.toFixed(2)),
                    unitRate: Math.round(capRes.capCapexEst / Math.max(0.1, capParams.capAreaHa)),
                  });
                  flashPush(`Pushed Cap Barrier (${cur} ${capRes.capCapexEst.toLocaleString()}) to BoQ Estimator.`);
                }}
                className="w-full py-1.5 px-3 rounded text-xs font-semibold bg-[#8a5a00] hover:bg-[#704900] text-white inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push Cap ({cur} {(capRes.capCapexEst / 1000).toFixed(0)}k) to BoQ
              </button>
              <button
                type="button"
                onClick={() => {
                  onPushBoqItem({
                    description: `ZVI Permeable Reactive Barrier (${capParams.prbLengthM}m × ${capParams.prbDepthM}m × ${capParams.prbThicknessM}m, ${capRes.prbZviTonnes}t Fe⁰)`,
                    category: 'Remediation CapEx',
                    unit: 'barrier',
                    quantity: 1,
                    unitRate: capRes.prbCapexEst,
                  });
                  flashPush(`Pushed ZVI PRB (${cur} ${capRes.prbCapexEst.toLocaleString()}) to BoQ Estimator.`);
                }}
                className="w-full py-1.5 px-3 rounded text-xs font-semibold bg-[#0f766e] hover:bg-[#115e59] text-white inline-flex items-center justify-center gap-1.5"
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Push ZVI PRB ({cur} {(capRes.prbCapexEst / 1000).toFixed(0)}k) to BoQ
              </button>
            </div>
          )}
          {pushedBanner && (
            <div className="p-2 rounded bg-[#eef5f3] dark:bg-[#11221e] text-[#0f766e] dark:text-[#34d399] text-[11px] font-medium">
              {pushedBanner}
            </div>
          )}
        </div>
      </aside>

      <div className="lg:col-span-8 space-y-4">
        {!focusedMode && (
          <MathEquation
            displayMode
            equationNumber="(Eq. R.8)"
            latex="Q_{\mathrm{defect}} = 0.21\,a^{0.1}\,h_w^{0.9}\,K_c^{0.74}, \qquad \frac{K_{\mathrm{PRB}}(t)}{K_0} = \left(\frac{n(t)}{n_0}\right)^3 \left(\frac{1-n_0}{1-n(t)}\right)^2"
          />
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <FormulaInspectorCard
            label="Cap Percolation"
            value={`${capRes.compositeCapPercolationMmYr} mm/yr`}
            sublabel={capRes.rcraCompliant ? 'RCRA / NEPM Compliant' : 'Exceeds 30 mm/yr target'}
            valueClassName={capRes.rcraCompliant ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#9f1d35]'}
            formulaExpr="q_{\mathrm{clay}} = K_c\,\frac{h_w + d_c}{d_c}"
            equationNumber="(R.8a)"
            inputs={[
              { symbol: 'Q_{\\mathrm{leach}}', label: 'Annual Leachate', value: `${capRes.annualLeachateM3Yr} m³/yr` },
              { symbol: 'q_{\\mathrm{clay}}', label: 'Clay-Only Flux', value: `${capRes.darcyClayPercolationMmYr} mm/yr` },
            ]}
            sensitivityDriver="Clay liner K_c & HDPE geomembrane defect frequency"
            sourceModel="Giroud–Bonaparte"
          />
          <FormulaInspectorCard
            label="PRB ZVI Mass"
            value={`${capRes.prbZviTonnes} t Fe⁰`}
            sublabel={`Volume: ${capRes.prbVolumeM3} m³`}
            formulaExpr="M_{\mathrm{Fe}^0} = L_{\mathrm{PRB}} D_{\mathrm{PRB}} b_{\mathrm{PRB}} f_{\mathrm{Fe}} \rho_{\mathrm{Fe}}"
            equationNumber="(R.8b)"
            inputs={[
              { symbol: '\\tau_0', label: 'Init Residence', value: `${capRes.initialResidenceHr} hr` },
              { symbol: 'C_{\\mathrm{PRB}}', label: 'PRB CapEx', value: `${cur} ${(capRes.prbCapexEst / 1000).toFixed(0)}k` },
            ]}
            sensitivityDriver="Wall thickness, trench depth & ZVI volume fraction"
            sourceModel="ZVI PRB Sizing"
          />
          <FormulaInspectorCard
            label="Yr-30 Permeability"
            value={`${capRes.yr30KRatioPct}% K₀`}
            sublabel={`Effective lifespan: ${capRes.effectiveLifespanYr} yr`}
            valueClassName={capRes.yr30KRatioPct >= 30 ? 'text-[#0f766e] dark:text-[#34d399]' : 'text-[#9f1d35]'}
            formulaExpr="\frac{K(t)}{K_0} = \left(\frac{n_t}{n_0}\right)^3\left(\frac{1-n_0}{1-n_t}\right)^2"
            equationNumber="(R.8c)"
            inputs={[
              { symbol: '\\mathrm{TDS}', label: 'Mineral Driver', value: `${capParams.tdsMgL} mg/L` },
            ]}
            sensitivityDriver="Groundwater TDS carbonate precipitation & initial porosity"
            sourceModel="Kozeny–Carman"
          />
          <FormulaInspectorCard
            label="Cap + PRB Total"
            value={`${cur} ${((capRes.capCapexEst + capRes.prbCapexEst) / 1000).toFixed(0)}k`}
            sublabel={`Cap: ${(capRes.capCapexEst / 1000).toFixed(0)}k · PRB: ${(capRes.prbCapexEst / 1000).toFixed(0)}k`}
            formulaExpr="\mathrm{CapEx}_{\mathrm{bar}} = A_{\mathrm{cap}} c_{\mathrm{cap}} + C_{\mathrm{PRB}}"
            equationNumber="(R.8d)"
            inputs={[
              { symbol: 'A_{\\mathrm{cap}}', label: 'Cap Footprint', value: `${capParams.capAreaHa} ha` },
            ]}
            sensitivityDriver="Capped footprint area & iron trench excavation depth"
            sourceModel="Geotechnical CapEx"
          />
        </div>

        <EditorialFigure
          kicker={`ZVI PRB PASSIVATION & LONGEVITY · ${site.code}`}
          title="30-Year Zero-Valent Iron Permeability Retention & Contaminant Removal Kinetics"
          subtitle={`Kozeny–Carman mineral fouling trajectory (TDS = ${capParams.tdsMgL} mg/L) vs. pseudo-first-order dechlorination efficiency across ${capParams.prbThicknessM} m iron wall.`}
          sourceNote={`Telluris CLM Cap & PRB Barrier Engine · ${receipt}`}
          methodNote="Giroud–Bonaparte Leakage & Kozeny–Carman Mineral Passivation"
          exportFilename={`fig_cap_prb_longevity_${site.code.toLowerCase()}`}
        >
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
            <rect x={padL} y={padT} width={pw} height={ph} fill="#faf8f4" stroke="#cfc8bc" />
            <line x1={padL} y1={toY(25)} x2={padL + pw} y2={toY(25)} stroke={PUB_COLORS.claret} strokeDasharray="4 4" strokeWidth={1.3} />
            <text x={padL + 6} y={toY(25) - 4} fontSize={9.5} fill={PUB_COLORS.claret} fontWeight={600}>
              25% K₀ Bypass Risk Threshold
            </text>
            <path d={kPath} fill="none" stroke={PUB_COLORS.prussian} strokeWidth={2.5} />
            <path d={remPath} fill="none" stroke={PUB_COLORS.teal} strokeWidth={2.5} strokeDasharray="6 3" />

            {capRes.longevityCurve.map((pt, idx) => (
              <g
                key={pt.year}
                className="cursor-pointer"
                onMouseEnter={() => setHoverPrbIdx(idx)}
                onMouseLeave={() => setHoverPrbIdx(null)}
              >
                <circle cx={toX(pt.year)} cy={toY(pt.kRatioPct)} r={hoverPrbIdx === idx ? 5 : 3} fill={PUB_COLORS.prussian} />
                <circle cx={toX(pt.year)} cy={toY(pt.removalEffPct)} r={hoverPrbIdx === idx ? 5 : 3} fill={PUB_COLORS.teal} />
              </g>
            ))}

            {[0, 10, 20, 30].map((yr) => (
              <text key={yr} x={toX(yr)} y={padT + ph + 16} textAnchor="middle" fontSize={10} fill="#524d46">
                Yr {yr}
              </text>
            ))}
            {[0, 25, 50, 75, 100].map((v) => (
              <text key={v} x={padL - 8} y={toY(v) + 3} textAnchor="end" fontSize={10} fill="#524d46">
                {v}%
              </text>
            ))}

            <text x={padL + pw - 10} y={padT + 14} textAnchor="end" fontSize={10} fill={PUB_COLORS.prussian} fontWeight={700}>
              — Permeability K(t)/K₀ (%)
            </text>
            <text x={padL + pw - 10} y={padT + 27} textAnchor="end" fontSize={10} fill={PUB_COLORS.teal} fontWeight={700}>
              -- Removal Efficiency (%)
            </text>

            {hovPrb && (
              <g>
                <line x1={toX(hovPrb.year)} y1={padT} x2={toX(hovPrb.year)} y2={padT + ph} stroke="#8c867e" strokeDasharray="3 3" />
                <rect x={padL + 14} y={padT + 10} width={230} height={38} rx={4} fill="#18181b" fillOpacity={0.92} />
                <text x={padL + 22} y={padT + 25} fontSize={10} fill="#f3f1ec" fontWeight={700}>
                  Year {hovPrb.year} · Porosity n = {hovPrb.porosityRemaining}
                </text>
                <text x={padL + 22} y={padT + 39} fontSize={9.5} fill="#34d399">
                  K/K₀: {hovPrb.kRatioPct}% · Removal: {hovPrb.removalEffPct}% ({hovPrb.residenceTimeHr} hr)
                </text>
              </g>
            )}
          </svg>
        </EditorialFigure>
      </div>
    </div>
  );
};
