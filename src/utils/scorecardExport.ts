import type { BenchmarkSite, BenchmarkSiteId, JurisdictionId, RegulatoryRuleGraph } from '../data/benchmarks';
import type { CrossModelCascadeState } from '../models/cascadeEngine';
import type { ActiveModuleId, NarrativePresetId } from './reproducibility';
import { computeRunReceipt } from './reproducibility';

export interface BiasScorecardPayload {
  nObs: number;
  nCensored: number;
  censoringRate: number;
  tobitMean: number;
  naiveHalfLorMean: number;
  p95: number;
  biasPct: number;
  reuseCap: number;
  volumeM3: number;
  potentialSavings: number;
  currency: string;
  reuseEligible: boolean;
  receipt: string;
}

/**
 * Renders a crisp 2x publication/viral scorecard PNG on an offscreen canvas
 * suitable for LinkedIn, X, client memoranda, or regulatory pre-briefings.
 */
export function downloadBiasScorecardPng(data: BiasScorecardPayload): void {
  const W = 1200;
  const H = 630;
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // Editorial warm ivory background
  ctx.fillStyle = '#f8f5ef';
  ctx.fillRect(0, 0, W, H);

  // Crisp outer frame
  ctx.strokeStyle = '#cfc8bc';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, W - 40, H - 40);

  // Top crimson precision accent rule (thin 4px horizontal bar)
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(20, 20, W - 40, 6);

  // Kicker
  ctx.fillStyle = '#9a7332';
  ctx.font = '600 14px "IBM Plex Mono", monospace';
  ctx.fillText('TELLURIS CLM · ½-LOR CENSORING BIAS & STOCKPILE ARBITRAGE AUDIT', 56, 72);

  // Headline
  ctx.fillStyle = '#18181b';
  ctx.font = '700 34px "Source Serif 4", Georgia, serif';
  const sign = data.biasPct >= 0 ? '+' : '';
  ctx.fillText(
    `Naive ½-LOR distorts mean concentration by ${sign}${data.biasPct.toFixed(1)}%`,
    56,
    120
  );

  // Subtitle
  ctx.fillStyle = '#524d46';
  ctx.font = '400 17px "IBM Plex Sans", sans-serif';
  ctx.fillText(
    `n = ${data.nObs} lab samples (${data.nCensored} left-censored, ${(data.censoringRate * 100).toFixed(
      0
    )}% <LOR) · Stockpile ${data.volumeM3.toLocaleString()} m³ · Reuse cap ${data.reuseCap} µg/kg`,
    56,
    154
  );

  // Horizontal divider
  ctx.strokeStyle = '#dcd5c9';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 178);
  ctx.lineTo(W - 56, 178);
  ctx.stroke();

  // 4 KPI Cards
  const cards = [
    {
      label: 'TOBIT-LOGNORMAL MAP MEAN',
      value: `${data.tobitMean.toFixed(2)} µg/kg`,
      sub: `Upper p95: ${data.p95.toFixed(1)} µg/kg`,
      color: '#1d4e89',
    },
    {
      label: 'NAIVE ½-LOR MEAN',
      value: `${data.naiveHalfLorMean.toFixed(2)} µg/kg`,
      sub: `${(data.censoringRate * 100).toFixed(0)}% non-detects imputed`,
      color: '#18181b',
    },
    {
      label: '½-LOR BIAS DISTORTION',
      value: `${sign}${data.biasPct.toFixed(1)}%`,
      sub: 'Relative to exact Tobit MAP',
      color: '#b91c1c',
    },
    {
      label: 'EST. REUSE ARBITRAGE',
      value: `${Math.round(data.potentialSavings).toLocaleString()} ${data.currency}`,
      sub: data.reuseEligible ? 'Clears direct reuse cap' : 'Requires CVaR segregation',
      color: '#0f766e',
    },
  ];

  const cardW = (W - 112 - 54) / 4;
  cards.forEach((c, idx) => {
    const x = 56 + idx * (cardW + 18);
    const y = 204;
    const h = 156;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, cardW, h);
    ctx.strokeStyle = '#d6d0c4';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, cardW, h);

    ctx.fillStyle = '#645f57';
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillText(c.label, x + 18, y + 32);

    ctx.fillStyle = c.color;
    ctx.font = '700 28px "IBM Plex Mono", monospace';
    ctx.fillText(c.value, x + 18, y + 84);

    ctx.fillStyle = '#716b63';
    ctx.font = '400 13px "IBM Plex Sans", sans-serif';
    ctx.fillText(c.sub, x + 18, y + 126);
  });

  // Visual Comparison Bar
  const barY = 396;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(56, barY, W - 112, 130);
  ctx.strokeStyle = '#d6d0c4';
  ctx.strokeRect(56, barY, W - 112, 130);

  const maxVal = Math.max(data.tobitMean, data.naiveHalfLorMean, data.reuseCap, 1) * 1.25;
  const trackX = 280;
  const trackW = W - 56 - trackX - 100;

  ctx.fillStyle = '#18181b';
  ctx.font = '600 13px "IBM Plex Sans", sans-serif';
  ctx.fillText('Tobit-Lognormal MAP', 76, barY + 46);
  ctx.fillText('Naive ½-LOR Substitution', 76, barY + 94);

  // Bars
  ctx.fillStyle = '#1d4e89';
  ctx.fillRect(trackX, barY + 28, Math.max(6, (data.tobitMean / maxVal) * trackW), 24);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(trackX, barY + 76, Math.max(6, (data.naiveHalfLorMean / maxVal) * trackW), 24);

  // Reuse cap dashed line
  const capX = trackX + (data.reuseCap / maxVal) * trackW;
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(capX, barY + 14);
  ctx.lineTo(capX, barY + 114);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#0f766e';
  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.fillText(`CAP ${data.reuseCap}`, Math.min(W - 140, capX + 6), barY + 24);

  // Bar numeric labels
  ctx.fillStyle = '#18181b';
  ctx.font = '600 13px "IBM Plex Mono", monospace';
  ctx.fillText(`${data.tobitMean.toFixed(2)}`, trackX + (data.tobitMean / maxVal) * trackW + 10, barY + 45);
  ctx.fillText(
    `${data.naiveHalfLorMean.toFixed(2)}`,
    trackX + (data.naiveHalfLorMean / maxVal) * trackW + 10,
    barY + 93
  );

  // Footer with deterministic receipt
  ctx.fillStyle = '#645f57';
  ctx.font = '500 12px "IBM Plex Mono", monospace';
  ctx.fillText(
    `Deterministic Receipt: ${data.receipt}  ·  Telluris CLM (Causal-Stochastic Contaminated Land Decision Science)`,
    56,
    574
  );

  const link = document.createElement('a');
  link.download = `telluris_bias_audit_scorecard_${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export interface PortableRunBundle {
  schema: 'telluris-run-bundle/v1';
  exportedAtIso: string;
  receipt: string;
  state: {
    module: ActiveModuleId;
    siteId: BenchmarkSiteId;
    jurisdictionId: JurisdictionId;
    presetId: NarrativePresetId;
    cascadeState: CrossModelCascadeState;
    customSites: BenchmarkSite[];
    customJurisdictions: RegulatoryRuleGraph[];
  };
}

export function buildPortableRunBundle(
  state: PortableRunBundle['state']
): PortableRunBundle {
  const receipt = computeRunReceipt({
    schema: 'telluris-run-bundle/v1',
    module: state.module,
    siteId: state.siteId,
    jurisdictionId: state.jurisdictionId,
    presetId: state.presetId,
    coupled: state.cascadeState.coupled,
    censoringOverride: state.cascadeState.gwSeriesOverride?.empiricalCensoringRate ?? null,
  });

  return {
    schema: 'telluris-run-bundle/v1',
    exportedAtIso: new Date().toISOString(),
    receipt,
    state,
  };
}

export function downloadPortableRunBundle(bundle: PortableRunBundle): void {
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `telluris_run_${bundle.state.siteId}_${bundle.state.jurisdictionId}.telluris.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parsePortableRunBundle(rawJson: string): PortableRunBundle | null {
  try {
    const parsed = JSON.parse(rawJson) as Partial<PortableRunBundle>;
    if (parsed.schema !== 'telluris-run-bundle/v1' || !parsed.state) {
      return null;
    }
    if (!parsed.state.module || !parsed.state.siteId || !parsed.state.jurisdictionId) {
      return null;
    }
    return parsed as PortableRunBundle;
  } catch {
    return null;
  }
}
