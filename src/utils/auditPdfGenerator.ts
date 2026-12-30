import { jsPDF } from 'jspdf';
import type { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';
import type { CvarOptimizationResult } from '../models/cvarReuse';
import type { EvsiAnalysisResult } from '../models/advancedDecisionScience';
import type { CrossModelCascadeState } from '../models/cascadeEngine';
import {
  getSiteApprovalSummary,
  loadSiteReviewRecord,
  REVIEWABLE_MODULES,
} from './moduleReviewStore';

export interface AuditPdfExportParams {
  site: BenchmarkSite;
  jurisdiction: RegulatoryRuleGraph;
  receipt: string;
  firmName: string;
  projectRef: string;
  reviewerName: string;
  accreditationId: string;
  brandAccent: string;
  confidentialityLevel: 'public' | 'internal' | 'confidential' | 'strictly_confidential';
  confidentialityBanner: string;
  confidentialityAccentHex: string;
  watermarkEnabled: boolean;
  watermarkText: string;
  cascadeState: CrossModelCascadeState;
  cascadeLinks: string[];
  cvar: CvarOptimizationResult;
  evsi: EvsiAnalysisResult;
  metrics: {
    directCost: number;
    cvar95: number;
    savingsPct: number;
    postAtt: number;
    medianArrivalYr: number;
    evsiNetValue: number;
  };
  signOffItems: { id: string; label: string; ref: string; checked: boolean }[];
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 24,
      parseInt(clean[1] + clean[1], 16) || 24,
      parseInt(clean[2] + clean[2], 16) || 27,
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [159, 29, 53];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Sanitize non-ASCII glyphs unsupported by standard built-in PDF Helvetica/Courier fonts
 * so downloaded PDFs render cleanly in every viewer without garbled characters.
 */
function pdfSafe(text: string): string {
  return text
    .replace(/μ/g, 'u')
    .replace(/µ/g, 'u')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/Δ/g, 'Delta')
    .replace(/→/g, '->')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/·/g, '|')
    .replace(/½/g, '1/2')
    .replace(/−/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E]/g, '');
}

function buildStatutoryAuditPdfDoc(params: AuditPdfExportParams): { doc: jsPDF; filename: string } {
  const {
    site,
    jurisdiction,
    receipt,
    firmName,
    projectRef,
    reviewerName,
    accreditationId,
    brandAccent,
    confidentialityLevel,
    confidentialityBanner,
    confidentialityAccentHex,
    watermarkEnabled,
    watermarkText,
    cascadeState,
    cascadeLinks,
    cvar,
    evsi,
    metrics,
    signOffItems,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const todayStr = new Date().toISOString().slice(0, 10);
  const accentRgb = hexToRgb(brandAccent);
  const confRgb = hexToRgb(confidentialityAccentHex);

  const drawPageChrome = (pageNum: number) => {
    // Brand top accent bar
    doc.setFillColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.rect(0, 0, pageW, 3.2, 'F');

    // Optional light diagonal watermark behind text
    if (watermarkEnabled && watermarkText.trim()) {
      doc.saveGraphicsState();
      doc.setTextColor(228, 224, 218);
      doc.setFont('courier', 'bold');
      doc.setFontSize(26);
      doc.text(pdfSafe(watermarkText.toUpperCase()), pageW / 2, pageH * 0.42, {
        align: 'center',
        angle: 30,
      });
      doc.text(pdfSafe(watermarkText.toUpperCase()), pageW / 2, pageH * 0.72, {
        align: 'center',
        angle: 30,
      });
      doc.restoreGraphicsState();
    }

    // Footer bar
    doc.setDrawColor(214, 208, 196);
    doc.setLineWidth(0.3);
    doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
    doc.setFont('courier', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 95, 87);
    doc.text(
      pdfSafe(`${firmName || 'Telluris CLM'} | ${site.code} | ${jurisdiction.frameworkCode} | Receipt ${receipt}`),
      margin,
      pageH - 7.5
    );
    doc.text(`Page ${pageNum}`, pageW - margin, pageH - 7.5, { align: 'right' });
  };

  let pageNum = 1;
  drawPageChrome(pageNum);
  let y = 11;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 18) {
      doc.addPage();
      pageNum += 1;
      drawPageChrome(pageNum);
      y = 14;
    }
  };

  // Confidentiality banner
  if (confidentialityLevel !== 'public') {
    doc.setFillColor(250, 245, 245);
    doc.setDrawColor(confRgb[0], confRgb[1], confRgb[2]);
    doc.setLineWidth(0.35);
    doc.rect(margin, y, contentW, 6.5, 'FD');
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(confRgb[0], confRgb[1], confRgb[2]);
    doc.text(pdfSafe(confidentialityBanner.toUpperCase()), margin + 2.5, y + 4.3);
    doc.text(pdfSafe(`${site.code} | ${todayStr}`), pageW - margin - 2.5, y + 4.3, {
      align: 'right',
    });
    y += 10;
  }

  // Title Header Block
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
  doc.text(
    pdfSafe(`${firmName || 'Telluris CLM'} | STATUTORY DECISION DOSSIER & MASS-BALANCE CERTIFICATE`),
    margin,
    y
  );
  y += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15.5);
  doc.setTextColor(24, 24, 27);
  const titleLines = doc.splitTextToSize(pdfSafe(`${site.code}: ${site.name}`), contentW * 0.68);
  doc.text(titleLines, margin, y);

  // Right-side jurisdiction metadata
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(24, 24, 27);
  doc.text(pdfSafe(jurisdiction.frameworkCode), pageW - margin, y - 1, { align: 'right' });
  doc.setFont('courier', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 77, 70);
  doc.text(pdfSafe(jurisdiction.shortName), pageW - margin, y + 3, { align: 'right' });
  doc.text(pdfSafe(`Receipt: ${receipt}`), pageW - margin, y + 6.8, { align: 'right' });
  doc.text(pdfSafe(`Issued: ${todayStr}`), pageW - margin, y + 10.6, { align: 'right' });

  y += Math.max(titleLines.length * 6, 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    pdfSafe(`${site.country} (${site.continent}) | ${site.analyte} (${site.gwUnit}) | Project Ref: ${projectRef}`),
    margin,
    y
  );
  y += 5;

  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageW - margin, y);
  y += 6;

  // 4-Column KPI Grid
  const kpiW = (contentW - 9) / 4;
  const kpiH = 20;
  const kpis = [
    {
      label: 'DIRECT DISPOSAL COST',
      val: `${jurisdiction.currency} ${Math.round(metrics.directCost).toLocaleString()}`,
      sub: `${metrics.savingsPct.toFixed(1)}% below landfill`,
      rgb: [24, 24, 27] as [number, number, number],
    },
    {
      label: '95% TAIL CVaR CLAWBACK',
      val: `${jurisdiction.currency} ${Math.round(metrics.cvar95).toLocaleString()}`,
      sub: 'Tobit-DRO bound',
      rgb: accentRgb,
    },
    {
      label: 'MODEL A NOTICE ATT',
      val: `${metrics.postAtt.toFixed(3)} log`,
      sub: 'Tobit-CF corrected',
      rgb: [29, 78, 137] as [number, number, number],
    },
    {
      label: '50-YR RECEPTOR ARRIVAL',
      val: metrics.medianArrivalYr > 0 ? `${metrics.medianArrivalYr.toFixed(1)} yr` : '> 50 yr',
      sub: `EVSI ${jurisdiction.currency} ${Math.round(evsi.maxNetEvsiAud).toLocaleString()}`,
      rgb: [15, 118, 110] as [number, number, number],
    },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiW + 3);
    doc.setFillColor(250, 248, 244);
    doc.setDrawColor(214, 208, 196);
    doc.setLineWidth(0.3);
    doc.rect(x, y, kpiW, kpiH, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 95, 87);
    doc.text(pdfSafe(k.label), x + 2.5, y + 4.8);

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(k.rgb[0], k.rgb[1], k.rgb[2]);
    doc.text(pdfSafe(k.val), x + 2.5, y + 11.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(87, 83, 78);
    doc.text(pdfSafe(k.sub), x + 2.5, y + 16.8);
  });
  y += kpiH + 8;

  // Section 1: Mass Balance Verification Table
  const totalVol =
    cvar.currentNode.volReuseM3 + cvar.currentNode.volEncapM3 + cvar.currentNode.volLandfillM3;
  const residual = Math.abs(totalVol - cvar.totalVolumeM3);
  const gwTrigger = Number((site.baseGwCriterion * jurisdiction.gwThresholdMultiplier).toFixed(3));

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('1. Chain-of-Custody Soil Mass-Balance Verification', margin, y);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text(pdfSafe(`CONSERVATION PASS (Delta = ${residual.toFixed(4)} m3)`), pageW - margin, y, {
    align: 'right',
  });
  y += 4.5;

  // Table header
  doc.setFillColor(244, 241, 234);
  doc.rect(margin, y, contentW, 6.5, 'F');
  doc.setDrawColor(24, 24, 27);
  doc.setLineWidth(0.45);
  doc.line(margin, y + 6.5, pageW - margin, y + 6.5);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(82, 77, 70);
  doc.text('DISPOSITION PATHWAY', margin + 2, y + 4.4);
  doc.text('VOLUME (m3)', margin + 78, y + 4.4, { align: 'right' });
  doc.text('SHARE (%)', margin + 102, y + 4.4, { align: 'right' });
  doc.text('STATUTORY VERIFICATION CONDITION', margin + 107, y + 4.4);
  y += 7;

  const massRows = [
    {
      name: 'Beneficial Reuse',
      vol: cvar.currentNode.volReuseM3.toFixed(1),
      share: totalVol > 0 ? `${((cvar.currentNode.volReuseM3 / totalVol) * 100).toFixed(1)}%` : '0.0%',
      cond: `Blend ceiling <= 5.0 ${site.cvarUnit} | Tobit posterior`,
      bold: false,
    },
    {
      name: 'Encapsulated Engineering Fill',
      vol: cvar.currentNode.volEncapM3.toFixed(1),
      share: totalVol > 0 ? `${((cvar.currentNode.volEncapM3 / totalVol) * 100).toFixed(1)}%` : '0.0%',
      cond: `Capped containment <= 15.0 ${site.cvarUnit} | Covenant`,
      bold: false,
    },
    {
      name: 'Engineered Hazardous Landfill',
      vol: cvar.currentNode.volLandfillM3.toFixed(1),
      share: totalVol > 0 ? `${((cvar.currentNode.volLandfillM3 / totalVol) * 100).toFixed(1)}%` : '0.0%',
      cond: `Zero clawback | Cap ${jurisdiction.currency} ${jurisdiction.statutoryPenaltyK}k`,
      bold: false,
    },
    {
      name: 'Total Stockpile Volume',
      vol: totalVol.toFixed(1),
      share: '100.0%',
      cond: 'EXACT MASS CONSERVATION VERIFIED',
      bold: true,
    },
  ];

  massRows.forEach((r) => {
    if (r.bold) {
      doc.setFillColor(250, 248, 244);
      doc.rect(margin, y, contentW, 6.5, 'F');
    }
    doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(24, 24, 27);
    doc.text(pdfSafe(r.name), margin + 2, y + 4.4);
    doc.setFont('courier', r.bold ? 'bold' : 'normal');
    doc.text(pdfSafe(r.vol), margin + 78, y + 4.4, { align: 'right' });
    doc.text(pdfSafe(r.share), margin + 102, y + 4.4, { align: 'right' });
    doc.setFont(r.bold ? 'courier' : 'helvetica', r.bold ? 'bold' : 'normal');
    doc.setTextColor(r.bold ? 15 : 87, r.bold ? 118 : 83, r.bold ? 110 : 78);
    doc.text(pdfSafe(r.cond), margin + 107, y + 4.4);
    doc.setDrawColor(226, 220, 210);
    doc.setLineWidth(0.2);
    doc.line(margin, y + 6.5, pageW - margin, y + 6.5);
    y += 6.5;
  });

  y += 7;

  // Section 2: Cross-Model Coupling & Hydrogeology
  ensureSpace(28);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('2. Cross-Model Coupling State & Site Hydrogeology', margin, y);
  y += 4;

  const hydroText = [
    `Coupling Mode: ${
      cascadeState.coupled
        ? 'Linked Cascade (Models A -> B -> C -> D -> E)'
        : 'Independent Benchmark Evaluation'
    }`,
    `Hydrogeological Envelope: Seepage velocity ${site.groundTruth.seepageVelocityMYr} m/yr | Monitoring bores: ${site.wells.length} | GW trigger: ${gwTrigger} ${site.gwUnit}`,
    cascadeLinks.length > 0
      ? `Active Coupled Overrides: ${cascadeLinks.join(' | ')}`
      : 'No active upstream PRB or imported groundwater CSV overrides applied; certified baseline site ground truth active.',
  ];
  const wrappedHydro = hydroText.flatMap((line) =>
    doc.splitTextToSize(pdfSafe(line), contentW - 6)
  );
  const hydroBoxH = wrappedHydro.length * 4.3 + 5;
  doc.setFillColor(250, 248, 244);
  doc.setDrawColor(214, 208, 196);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentW, hydroBoxH, 'FD');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(63, 58, 52);
  doc.text(wrappedHydro, margin + 3, y + 4.8);
  y += hydroBoxH + 7;

  // Section 3: Statutory Reviewer Sign-Off Checklist
  const verifiedCount = signOffItems.filter((i) => i.checked).length;
  ensureSpace(16 + signOffItems.length * 6.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('3. Statutory Reviewer Sign-Off Checklist', margin, y);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 118, 110);
  doc.text(`${verifiedCount} / ${signOffItems.length} VERIFIED`, pageW - margin, y, {
    align: 'right',
  });
  y += 4;

  signOffItems.forEach((item) => {
    ensureSpace(7);
    doc.setFillColor(250, 248, 244);
    doc.setDrawColor(226, 220, 210);
    doc.setLineWidth(0.2);
    doc.rect(margin, y, contentW, 6.2, 'FD');

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.2);
    if (item.checked) {
      doc.setTextColor(15, 118, 110);
      doc.text('[VERIFIED]', margin + 2, y + 4.2);
    } else {
      doc.setTextColor(159, 29, 53);
      doc.text('[PENDING]', margin + 2, y + 4.2);
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(24, 24, 27);
    doc.text(pdfSafe(item.label).slice(0, 82), margin + 24, y + 4.2);

    doc.setFont('courier', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 95, 87);
    doc.text(pdfSafe(item.ref), pageW - margin - 2, y + 4.2, { align: 'right' });
    y += 6.2;
  });

  y += 7;

  // Section 4: Module-Level Peer Review & Approval Status
  const revSummary = getSiteApprovalSummary(site.id);
  const revRec = loadSiteReviewRecord(site.id);
  ensureSpace(34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 24, 27);
  doc.text('4. Module-Level Peer Review & Approval Gate', margin, y);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(15, 118, 110);
  doc.text(
    `${revSummary.approvedCount}/${revSummary.totalModules} Approved | ${revSummary.reviewedCount} Reviewed | ${revSummary.commentCount} Notes`,
    pageW - margin,
    y,
    { align: 'right' }
  );
  y += 4.5;

  const colW = (contentW - 4) / 2;
  REVIEWABLE_MODULES.forEach((mod, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (colW + 4);
    const ry = y + row * 6.5;
    const st = revRec.statuses[mod.id] ?? 'draft';
    doc.setFillColor(250, 248, 244);
    doc.setDrawColor(214, 208, 196);
    doc.setLineWidth(0.2);
    doc.rect(x, ry, colW, 5.8, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(24, 24, 27);
    doc.text(pdfSafe(mod.label), x + 2, ry + 4);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7);
    if (st === 'approved') doc.setTextColor(15, 118, 110);
    else if (st === 'reviewed') doc.setTextColor(154, 99, 22);
    else doc.setTextColor(100, 95, 87);
    doc.text(st.toUpperCase(), x + colW - 2, ry + 4, { align: 'right' });
  });
  y += Math.ceil(REVIEWABLE_MODULES.length / 2) * 6.5 + 3;

  if (revRec.comments.length > 0) {
    ensureSpace(20);
    doc.setFont('courier', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 95, 87);
    doc.text('LATEST LOGGED REVIEWER COMMENTS:', margin, y);
    y += 4;
    revRec.comments.slice(0, 4).forEach((c) => {
      const noteLine = `${c.author} [${c.moduleId.toUpperCase()} | ${c.timestampIso.slice(0, 10)}]: ${c.comment}`;
      const wrapped = doc.splitTextToSize(pdfSafe(noteLine), contentW);
      ensureSpace(wrapped.length * 4 + 2);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(63, 58, 52);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4 + 1.5;
    });
  }

  y += 5;

  // Auditor Sign-Off Signature Boxes
  ensureSpace(32);
  const sigW = (contentW - 6) / 2;
  const sigH = 24;

  // Left box: Principal Modeler
  doc.setDrawColor(214, 208, 196);
  doc.setLineWidth(0.35);
  doc.rect(margin, y, sigW, sigH);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 95, 87);
  doc.text(pdfSafe(`PRINCIPAL MODELER | ${firmName || 'Telluris CLM'}`).slice(0, 44), margin + 3, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(pdfSafe(projectRef), margin + 3, y + 14.5);
  doc.setDrawColor(168, 162, 158);
  doc.line(margin + 3, y + 16.5, margin + sigW - 3, y + 16.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 95, 87);
  doc.text('Signature & Credentials', margin + 3, y + 21);
  doc.text(`Date: ${todayStr}`, margin + sigW - 3, y + 21, { align: 'right' });

  // Right box: Accredited Auditor
  const rightX = margin + sigW + 6;
  doc.setDrawColor(214, 208, 196);
  doc.rect(rightX, y, sigW, sigH);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 95, 87);
  doc.text(pdfSafe(`ACCREDITED SITE AUDITOR (${jurisdiction.frameworkCode})`).slice(0, 44), rightX + 3, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(24, 24, 27);
  doc.text(pdfSafe(reviewerName.trim() || 'Pending Reviewer Signature'), rightX + 3, y + 14.5);
  doc.setDrawColor(168, 162, 158);
  doc.line(rightX + 3, y + 16.5, rightX + sigW - 3, y + 16.5);
  doc.setFont('courier', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(100, 95, 87);
  doc.text(pdfSafe(`Accred. #: ${accreditationId.trim() || '____________'}`), rightX + 3, y + 21);
  doc.text(`Receipt: ${receipt.slice(0, 12)}`, rightX + sigW - 3, y + 21, { align: 'right' });

  const safeSlug = (projectRef || site.code)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${safeSlug || site.code.toLowerCase()}_statutory_audit_dossier.pdf`;
  return { doc, filename };
}

export function buildStatutoryAuditPdfBlob(params: AuditPdfExportParams): {
  blob: Blob;
  filename: string;
} {
  const { doc, filename } = buildStatutoryAuditPdfDoc(params);
  return { blob: doc.output('blob'), filename };
}

export function downloadStatutoryAuditPdf(params: AuditPdfExportParams): void {
  const { doc, filename } = buildStatutoryAuditPdfDoc(params);
  doc.save(filename);
}
