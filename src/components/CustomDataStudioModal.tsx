import React, { useState } from 'react';
import type {
  BenchmarkSite,
  BenchmarkSiteId,
  ContinentName,
  JurisdictionId,
  MonitoringWellDef,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import type { GroundwaterTimeSeriesOverride } from '../models/cascadeEngine';
import { Check, Database, Globe2, Plus, Scale, Upload, X } from 'lucide-react';

interface CustomDataStudioModalProps {
  open: boolean;
  onClose: () => void;
  existingCustomSites: BenchmarkSite[];
  existingCustomJurisdictions: RegulatoryRuleGraph[];
  gwOverride: GroundwaterTimeSeriesOverride | null;
  onSaveCustomSite: (site: BenchmarkSite) => void;
  onSaveCustomJurisdiction: (jur: RegulatoryRuleGraph) => void;
  onApplyGwTimeSeries: (override: GroundwaterTimeSeriesOverride | null) => void;
}

type CustomTab = 'site_wizard' | 'gw_csv' | 'rule_graph';

const SAMPLE_BORES_CSV = `well_id,label,x_m,y_m,aquifer,depth_m,is_receptor
MW-01,Source Core,72,112,Alluvial Sand,6.8,0
MW-02,North Flank,128,74,Alluvial Sand,8.2,0
MW-03,Plume Axis,168,122,Alluvial Sand,9.0,0
MW-04,South Perimeter,194,176,Silty Clay,7.4,0
MW-05,Compliance Gate,272,138,Alluvial Sand,9.5,0
MW-06,Down-Gradient Receptor,326,148,Estuarine Sand,5.4,1`;

const SAMPLE_GW_TIMESERIES_CSV = `well_id,round_t,conc,lor,detected
MW-01,1,4.82,0.01,1
MW-01,2,4.15,0.01,1
MW-01,3,3.21,0.01,1
MW-02,1,0.01,0.01,0
MW-02,2,0.01,0.01,0
MW-02,3,0.04,0.01,1
MW-03,1,1.65,0.01,1
MW-03,2,1.28,0.01,1
MW-03,3,0.92,0.01,1
MW-04,1,0.01,0.01,0
MW-04,2,0.01,0.01,0
MW-04,3,0.01,0.01,0`;

function parseBoresCsv(raw: string): MonitoringWellDef[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('well_id'));
  const wells: MonitoringWellDef[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim());
    if (parts.length < 4) continue;
    const x = Math.max(10, Math.min(350, parseFloat(parts[2]) || 80 + i * 35));
    const y = Math.max(10, Math.min(230, parseFloat(parts[3]) || 120));
    const depthM = parseFloat(parts[5]) || 8.0;
    const isReceptor = parts[6] === '1' || parts[6]?.toLowerCase() === 'true';
    wells.push({
      id: parts[0] || `MW-${String(i + 1).padStart(2, '0')}`,
      label: parts[1] || `Bore ${i + 1}`,
      x,
      y,
      aquiferUnit: parts[4] || 'Surficial Aquifer',
      depthM,
      isReceptor,
    });
  }
  return wells;
}

export const CustomDataStudioModal: React.FC<CustomDataStudioModalProps> = ({
  open,
  onClose,
  existingCustomSites,
  existingCustomJurisdictions,
  gwOverride,
  onSaveCustomSite,
  onSaveCustomJurisdiction,
  onApplyGwTimeSeries,
}) => {
  const [tab, setTab] = useState<CustomTab>('site_wizard');

  // Tab 1: Custom Site Creator state
  const [siteName, setSiteName] = useState('Port Kembla Industrial Basin');
  const [country, setCountry] = useState('Australia');
  const [continent, setContinent] = useState<ContinentName>('Oceania');
  const [lon, setLon] = useState('150.90');
  const [lat, setLat] = useState('-34.48');
  const [analyte, setAnalyte] = useState('PFOS + PFOA');
  const [gwCriterion, setGwCriterion] = useState('0.07');
  const [soilCriterion, setSoilCriterion] = useState('0.01');
  const [lor, setLor] = useState('0.01');
  const [stockpileM3, setStockpileM3] = useState('450');
  const [velocityMYr, setVelocityMYr] = useState('21.0');
  const [boresCsv, setBoresCsv] = useState(SAMPLE_BORES_CSV);
  const [siteSavedMsg, setSiteSavedMsg] = useState<string | null>(null);

  // Tab 2: GW Time-Series CSV state
  const [gwCsvText, setGwCsvText] = useState(SAMPLE_GW_TIMESERIES_CSV);
  const [gwStatus, setGwStatus] = useState<string | null>(null);

  // Tab 3: Custom Rule Graph state
  const [ruleName, setRuleName] = useState('Canada CCME / Federal PFAS Guideline');
  const [ruleShort, setRuleShort] = useState('Canada (CCME)');
  const [ruleRegion, setRuleRegion] = useState('Canada');
  const [ruleCurrency, setRuleCurrency] = useState('CAD');
  const [ruleGwMult, setRuleGwMult] = useState('0.80');
  const [ruleSoilMult, setRuleSoilMult] = useState('0.90');
  const [ruleBlending, setRuleBlending] = useState(false);
  const [rulePenaltyK, setRulePenaltyK] = useState('410');
  const [ruleReviewYr, setRuleReviewYr] = useState('5');
  const [ruleSavedMsg, setRuleSavedMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleCreateSite = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedWells = parseBoresCsv(boresCsv);
    if (parsedWells.length < 3) {
      setSiteSavedMsg('Provide at least 3 monitoring bores in the CSV block.');
      return;
    }
    const idx = existingCustomSites.length + 1;
    const id = `custom_site_${Date.now()}` as BenchmarkSiteId;
    const gwCritNum = Math.max(0.001, parseFloat(gwCriterion) || 0.07);
    const soilCritNum = Math.max(0.001, parseFloat(soilCriterion) || 0.01);
    const lorNum = Math.max(0.0005, parseFloat(lor) || 0.01);
    const volNum = Math.max(50, parseFloat(stockpileM3) || 450);
    const velNum = Math.max(4, Math.min(45, parseFloat(velocityMYr) || 21));

    const newSite: BenchmarkSite = {
      id,
      code: `CS-${String(idx).padStart(2, '0')}`,
      name: siteName.trim() || `Custom Site ${idx}`,
      country: country.trim() || 'Custom Region',
      continent,
      lon: Math.max(-180, Math.min(180, parseFloat(lon) || 0)),
      lat: Math.max(-60, Math.min(78, parseFloat(lat) || 0)),
      defaultJurisdiction: 'tasmania',
      analyte: analyte.trim() || 'PFOS + PFHxS',
      analyteFormula: 'Custom Analyte',
      gwUnit: 'μg/L',
      soilUnit: 'mg/kg',
      cvarScaleFactor: Math.max(0.2, Math.min(35, soilCritNum / 0.01)),
      cvarUnit: soilCritNum >= 1 ? 'mg/kg' : 'μg/kg',
      sourceLabels: ['Primary Source Core', 'Secondary Process Basin', 'Excavated Stockpile'],
      receptorLabels: ['Down-Gradient Receptor', 'Compliance Boundary Bore', 'Site Maintenance Crew'],
      baseGwCriterion: gwCritNum,
      baseSoilCriterion: soilCritNum,
      baseLor: lorNum,
      groundTruth: {
        truePostSmnAtt: -0.48,
        seepageVelocityMYr: velNum,
        hydraulicBearingDeg: 10,
        longitudinalDispersivityM: 17.5,
        transverseDispersivityM: 4.5,
        decayRateYr: 0.025,
        sourceX: parsedWells[0]?.x ?? 72,
        sourceY: parsedWells[0]?.y ?? 112,
        sourceStrength: gwCritNum * 65,
        stockpileVolumeM3: volNum,
        stockpileMeanConc: soilCritNum * 1.4,
        stockpileCv: 0.58,
        medianArrivalYrBaseline: Number((340 / Math.max(5, velNum)).toFixed(1)),
      },
      wells: parsedWells,
      description: `User-created custom site in ${country} (${parsedWells.length} imported monitoring bores, ${volNum} m³ stockpile).`,
    };

    onSaveCustomSite(newSite);
    setSiteSavedMsg(`Created & activated ${newSite.code}: ${newSite.name} (${parsedWells.length} bores).`);
  };

  const handleImportGwCsv = () => {
    const lines = gwCsvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.toLowerCase().startsWith('well_id'));
    const wells = new Set<string>();
    const rounds = new Set<number>();
    let censored = 0;
    let total = 0;
    let sumDet = 0;
    let nDet = 0;
    let maxDet = 0;

    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length < 5) continue;
      wells.add(parts[0]);
      const rd = parseInt(parts[1], 10);
      if (Number.isFinite(rd)) rounds.add(rd);
      const conc = parseFloat(parts[2]);
      const det = parts[4] === '1' || parts[4].toLowerCase() === 'true';
      total++;
      if (!det) {
        censored++;
      } else if (Number.isFinite(conc)) {
        sumDet += conc;
        nDet++;
        if (conc > maxDet) maxDet = conc;
      }
    }

    if (total === 0) {
      setGwStatus('No valid rows parsed. Expecting: well_id,round_t,conc,lor,detected');
      return;
    }

    const override: GroundwaterTimeSeriesOverride = {
      filename: 'uploaded_gw_panel.csv',
      totalRows: total,
      uniqueWells: wells.size,
      roundsDetected: Math.max(1, rounds.size),
      empiricalCensoringRate: censored / total,
      meanDetectedConc: nDet > 0 ? sumDet / nDet : 0,
      maxDetectedConc: maxDet,
    };
    onApplyGwTimeSeries(override);
    setGwStatus(
      `Calibrated Models A & B: ${total} readings across ${wells.size} bores (${(
        override.empiricalCensoringRate * 100
      ).toFixed(0)}% <LOR).`
    );
  };

  const handleCreateRuleGraph = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `custom_jur_${Date.now()}` as JurisdictionId;
    const newJur: RegulatoryRuleGraph = {
      id,
      name: ruleName.trim() || 'Custom Regulatory Framework',
      shortName: ruleShort.trim() || 'Custom Rule',
      frameworkCode: `Custom · ${ruleRegion.trim() || 'Regional'}`,
      region: ruleRegion.trim() || 'Custom Jurisdiction',
      currency: (ruleCurrency.trim() || 'USD').toUpperCase().slice(0, 4),
      gwThresholdMultiplier: Math.max(0.25, Math.min(3.0, parseFloat(ruleGwMult) || 1.0)),
      soilReuseMultiplier: Math.max(0.25, Math.min(3.0, parseFloat(ruleSoilMult) || 1.0)),
      blendingPermitted: ruleBlending,
      blendingLegalNote: ruleBlending
        ? 'Controlled geotechnical homogenization permitted subject to statistical 95% UCL compliance.'
        : 'Dilution/blending strictly prohibited prior to beneficial reuse classification.',
      reviewHorizonYears: Math.max(1, Math.min(15, parseInt(ruleReviewYr, 10) || 5)),
      statutoryPenaltyK: Math.max(50, Math.min(2500, parseFloat(rulePenaltyK) || 350)),
      noticeInstrument: 'Statutory Remediation Order',
      policyBasis: `Custom user-defined statutory parameters (${ruleName.trim()}).`,
    };
    onSaveCustomJurisdiction(newJur);
    setRuleSavedMsg(`Created & activated ${newJur.name}.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Bring Your Own Data: Custom Site, Groundwater CSV & Rule Graph Studio"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#f4f1ea] dark:bg-[#141414] border border-[#cfc8bc] dark:border-[#2a2a2a] rounded-md shadow-xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#cfc8bc] dark:border-[#262626] flex items-center justify-between gap-4 bg-[#efebe3] dark:bg-[#121212]">
          <div>
            <div className="text-xs font-mono text-[#9a7332] dark:text-[#d4a853]">
              Bring-Your-Own-Data Ingestion &amp; Custom Statutory Editor
            </div>
            <h2 className="text-lg font-serif font-bold text-[#18181b] dark:text-[#f3f1ec]">
              Custom Site Wizard, Groundwater Panel CSV &amp; Rule Graphs
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#524d46] dark:text-[#a8a29e] hover:text-[#18181b] dark:hover:text-white rounded"
            aria-label="Close Custom Data Studio"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-[#cfc8bc] dark:border-[#262626] flex flex-wrap gap-2">
          {(
            [
              ['site_wizard', 'Custom Site Creator', Globe2],
              ['gw_csv', 'GW Time-Series CSV (Models A/B)', Database],
              ['rule_graph', 'Custom Rule Graph Editor', Scale],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                tab === id
                  ? 'bg-[#18181b] dark:bg-[#f3f1ec] text-white dark:text-[#0f0f0f] border-[#18181b] dark:border-[#f3f1ec]'
                  : 'bg-[#f8f5ef] dark:bg-[#1b1b1b] text-[#524d46] dark:text-[#a8a29e] border-[#cfc8bc] dark:border-[#2e2e2e] hover:border-[#b91c1c]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {tab === 'site_wizard' && (
            <form onSubmit={handleCreateSite} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Site Name</label>
                  <input
                    type="text"
                    value={siteName}
                    onChange={(e) => setSiteName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Country / Region</label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Continent</label>
                  <select
                    value={continent}
                    onChange={(e) => setContinent(e.target.value as ContinentName)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  >
                    {(['Oceania', 'North America', 'Europe', 'Asia', 'Africa', 'South America'] as ContinentName[]).map(
                      (c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Longitude (°E)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={lon}
                    onChange={(e) => setLon(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Latitude (°N)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Analyte</label>
                  <input
                    type="text"
                    value={analyte}
                    onChange={(e) => setAnalyte(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">GW Crit (μg/L)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={gwCriterion}
                    onChange={(e) => setGwCriterion(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Lab LOR</label>
                  <input
                    type="number"
                    step="0.001"
                    value={lor}
                    onChange={(e) => setLor(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Stockpile (m³)</label>
                  <input
                    type="number"
                    step="10"
                    value={stockpileM3}
                    onChange={(e) => setStockpileM3(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Soil Criterion (mg/kg)</label>
                  <input
                    type="number"
                    step="0.005"
                    value={soilCriterion}
                    onChange={(e) => setSoilCriterion(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Seepage Velocity (m/yr)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={velocityMYr}
                    onChange={(e) => setVelocityMYr(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-medium">
                    Monitoring Borehole Network CSV (well_id,label,x_m,y_m,aquifer,depth_m,is_receptor)
                  </label>
                  <button
                    type="button"
                    onClick={() => setBoresCsv(SAMPLE_BORES_CSV)}
                    className="text-[11px] text-[#b91c1c] dark:text-[#f87171] hover:underline"
                  >
                    Restore Sample Bores
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={boresCsv}
                  onChange={(e) => setBoresCsv(e.target.value)}
                  className="w-full p-2.5 font-mono text-[11px] rounded bg-white dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#333333]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create &amp; Activate Custom Site
                </button>
                {siteSavedMsg && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0f766e] dark:text-[#34d399]">
                    <Check className="w-3.5 h-3.5" />
                    {siteSavedMsg}
                  </span>
                )}
              </div>

              {existingCustomSites.length > 0 && (
                <div className="pt-3 border-t border-[#cfc8bc] dark:border-[#262626] text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  Custom sites saved in workspace ({existingCustomSites.length}):{' '}
                  {existingCustomSites.map((s) => `${s.code} ${s.name}`).join(' · ')}
                </div>
              )}
            </form>
          )}

          {tab === 'gw_csv' && (
            <div className="space-y-4">
              <p className="text-[#524d46] dark:text-[#a8a29e]">
                Paste or upload a multi-round groundwater monitoring panel CSV (
                <span className="font-mono">well_id,round_t,conc,lor,detected</span>). Telluris CLM
                automatically extracts your empirical left-censoring share (&lt;LOR) and well count to
                calibrate Model A (Tobit-CF DiD) and Model B (AP-SPDE Hurdle).
              </p>

              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium">Groundwater Monitoring Panel CSV</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#1d4e89] dark:text-[#60a5fa] cursor-pointer hover:underline">
                    <Upload className="w-3 h-3" />
                    Load .csv File
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') setGwCsvText(reader.result);
                        };
                        reader.readAsText(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setGwCsvText(SAMPLE_GW_TIMESERIES_CSV)}
                    className="text-[11px] text-[#b91c1c] dark:text-[#f87171] hover:underline"
                  >
                    Load Sample Panel
                  </button>
                </div>
              </div>

              <textarea
                rows={9}
                value={gwCsvText}
                onChange={(e) => setGwCsvText(e.target.value)}
                className="w-full p-2.5 font-mono text-[11px] rounded bg-white dark:bg-[#111111] border border-[#cfc8bc] dark:border-[#333333]"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleImportGwCsv}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#18181b] dark:bg-[#f3f1ec] dark:text-[#0f0f0f] rounded hover:opacity-90"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Calibrate Models A &amp; B from CSV
                  </button>
                  {gwOverride && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyGwTimeSeries(null);
                        setGwStatus('Cleared imported groundwater panel override.');
                      }}
                      className="px-3 py-2 text-xs font-medium border border-[#cfc8bc] dark:border-[#333333] rounded hover:border-[#b91c1c]"
                    >
                      Clear Override
                    </button>
                  )}
                </div>
                {gwStatus && (
                  <span className="font-mono text-[11px] text-[#0f766e] dark:text-[#34d399]">
                    {gwStatus}
                  </span>
                )}
              </div>
            </div>
          )}

          {tab === 'rule_graph' && (
            <form onSubmit={handleCreateRuleGraph} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Statutory Framework Name</label>
                  <input
                    type="text"
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Short Label</label>
                  <input
                    type="text"
                    value={ruleShort}
                    onChange={(e) => setRuleShort(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Country / State</label>
                  <input
                    type="text"
                    value={ruleRegion}
                    onChange={(e) => setRuleRegion(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-medium mb-1">Currency</label>
                  <input
                    type="text"
                    value={ruleCurrency}
                    onChange={(e) => setRuleCurrency(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">GW Mult (×)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={ruleGwMult}
                    onChange={(e) => setRuleGwMult(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Soil Reuse Mult (×)</label>
                  <input
                    type="number"
                    step="0.05"
                    value={ruleSoilMult}
                    onChange={(e) => setRuleSoilMult(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Penalty Φ ($k)</label>
                  <input
                    type="number"
                    step="10"
                    value={rulePenaltyK}
                    onChange={(e) => setRulePenaltyK(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1">Review Cycle (yr)</label>
                  <input
                    type="number"
                    value={ruleReviewYr}
                    onChange={(e) => setRuleReviewYr(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded bg-white dark:bg-[#1a1a1a] border border-[#cfc8bc] dark:border-[#333333]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleBlending}
                  onChange={(e) => setRuleBlending(e.target.checked)}
                  className="accent-[#b91c1c] h-4 w-4"
                />
                <span>Permit controlled mass-balance soil blending (disable for strict anti-dilution)</span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b] rounded"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create &amp; Activate Rule Graph
                </button>
                {ruleSavedMsg && (
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0f766e] dark:text-[#34d399]">
                    <Check className="w-3.5 h-3.5" />
                    {ruleSavedMsg}
                  </span>
                )}
              </div>

              {existingCustomJurisdictions.length > 0 && (
                <div className="pt-3 border-t border-[#cfc8bc] dark:border-[#262626] text-[11px] text-[#645f57] dark:text-[#9c968d]">
                  Custom rule graphs in workspace ({existingCustomJurisdictions.length}):{' '}
                  {existingCustomJurisdictions.map((j) => j.shortName).join(' · ')}
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
