import { BenchmarkSite, RegulatoryRuleGraph } from '../data/benchmarks';

export type CsmNodeType = 'source' | 'pathway' | 'control' | 'receptor';

export interface CsmEventState {
  samplingRound: number; // 1 .. 10
  perchedWaterRise: boolean; // Activates dormant preferential fracture linkage
  utilityTrenchExcavation: boolean; // Creates unlined bypass conduit
  capIntegrityDecay: boolean; // Degrades institutional control I-1
  extractionPermitGranted: boolean; // Weakens groundwater extraction ban I-2
}

export interface CsmNode {
  id: string;
  type: CsmNodeType;
  label: string;
  shortLabel: string;
  col: number; // 0: Source, 1: Pathway, 2: Control, 3: Receptor
  row: number; // 0..3
  posteriorRisk: number; // [0, 1]
  status: 'Active' | 'Dormant' | 'Breached' | 'Mitigated';
  evidenceNote: string;
}

export interface CsmEdge {
  id: string;
  from: string;
  to: string;
  priorWeight: number;
  posteriorWeight: number;
  previousWeight: number;
  isControlEdge?: boolean; // Inhibitory edge from Institutional Control
  dormancyAlert: boolean;
  status: 'Complete' | 'Newly Activated' | 'Incomplete' | 'Controlled';
}

export interface ShapleyPathwayAttribution {
  pathwayId: string;
  pathwayLabel: string;
  shapleySharePct: number;
  marginalRiskDelta: number;
  status: 'Complete' | 'Newly Activated' | 'Incomplete';
}

export interface DormancyAlert {
  id: string;
  edgeId: string;
  linkageLabel: string;
  trigger: string;
  prevProb: number;
  currProb: number;
  severity: 'Critical' | 'Elevated';
}

export interface CausalCsmResult {
  nodes: CsmNode[];
  edges: CsmEdge[];
  shapleyAttributions: ShapleyPathwayAttribution[];
  dormancyAlerts: DormancyAlert[];
  compositeReceptorRisk: number;
  activeCompleteLinkages: number;
}

export function runCausalCsm(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  events: CsmEventState
): CausalCsmResult {
  const roundFactor = (events.samplingRound - 1) / 9; // 0 .. 1
  const strictFactor = 1 / Math.max(0.7, jurisdiction.gwThresholdMultiplier);

  // Base source & receptor labels defined on each global benchmark site
  const srcLabels = site.sourceLabels;
  const receptorLabels = site.receptorLabels;

  // Edge weights updated via Bayesian belief propagation from sampling rounds & field events
  const pVadose = Math.min(0.95, 0.62 + 0.16 * roundFactor + (events.capIntegrityDecay ? 0.14 : 0));
  const pFracturePrior = 0.14;
  const pFracture = events.perchedWaterRise
    ? Math.min(0.92, 0.74 + 0.12 * roundFactor)
    : Math.min(0.32, pFracturePrior + 0.08 * roundFactor);

  const pRunoff = Math.min(0.88, 0.44 + 0.11 * roundFactor + (events.capIntegrityDecay ? 0.19 : 0));

  const pTrenchPrior = 0.09;
  const pTrench = events.utilityTrenchExcavation
    ? Math.min(0.89, 0.72 + 0.1 * roundFactor)
    : pTrenchPrior;

  // Institutional control efficacy (inhibits pathway -> receptor transmission)
  const ctrlCap = events.capIntegrityDecay ? 0.28 : 0.76;
  const ctrlBan = events.extractionPermitGranted ? 0.22 : 0.84;
  const ctrlNotice = Math.min(0.88, 0.68 + 0.1 * (strictFactor - 0.85));

  // Compute pathway net activation probabilities
  const pathwayProbs: Record<string, number> = {
    P1: pVadose,
    P2: pFracture,
    P3: pRunoff,
    P4: pTrench,
  };

  // Compute exact receptor risk under any subset S of active pathways (for exact Shapley-SPR)
  const evalReceptorRisk = (activeMask: { P1: boolean; P2: boolean; P3: boolean; P4: boolean }) => {
    const a1 = activeMask.P1 ? pVadose * (1 - ctrlCap * 0.68) : 0;
    const a2 = activeMask.P2 ? pFracture * (1 - ctrlBan * 0.58) : 0;
    const a3 = activeMask.P3 ? pRunoff * (1 - ctrlNotice * 0.55) : 0;
    const a4 = activeMask.P4 ? pTrench * (1 - ctrlNotice * 0.25) : 0;

    // Receptor 1 (Ecological / Surface): driven by P1, P2, P3
    const r1 = 1 - (1 - a1 * 0.78) * (1 - a2 * 0.82) * (1 - a3 * 0.72);
    // Receptor 2 (Groundwater Bore): driven by P1, P2
    const r2 = 1 - (1 - a1 * 0.64) * (1 - a2 * 0.88) * (1 - (events.extractionPermitGranted ? 0.28 : 0.04));
    // Receptor 3 (Utility Workers): driven by P3, P4
    const r3 = 1 - (1 - a3 * 0.35) * (1 - a4 * 0.92);

    return { r1, r2, r3, composite: (r1 * 0.42 + r2 * 0.36 + r3 * 0.22) };
  };

  const fullRisk = evalReceptorRisk({ P1: true, P2: true, P3: true, P4: true });

  // Exact Shapley value over all 2^4 = 16 coalitions of pathways {P1, P2, P3, P4}
  const pathwayIds: ('P1' | 'P2' | 'P3' | 'P4')[] = ['P1', 'P2', 'P3', 'P4'];
  const shapleyRaw: Record<string, number> = { P1: 0, P2: 0, P3: 0, P4: 0 };
  const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));

  for (const pid of pathwayIds) {
    const others = pathwayIds.filter((p) => p !== pid);
    for (let mask = 0; mask < 1 << others.length; mask++) {
      const subset: Record<string, boolean> = { P1: false, P2: false, P3: false, P4: false };
      let size = 0;
      others.forEach((o, i) => {
        if ((mask >> i) & 1) {
          subset[o] = true;
          size++;
        }
      });
      const vWithout = evalReceptorRisk(subset as any).composite;
      const subsetWith = { ...subset, [pid]: true };
      const vWith = evalReceptorRisk(subsetWith as any).composite;
      const weight = (factorial(size) * factorial(4 - size - 1)) / factorial(4);
      shapleyRaw[pid] += weight * (vWith - vWithout);
    }
  }

  const shapleyTotal = Math.max(
    1e-6,
    shapleyRaw.P1 + shapleyRaw.P2 + shapleyRaw.P3 + shapleyRaw.P4
  );

  const pathwayMeta: Record<string, { label: string; short: string }> = {
    P1: { label: 'Vadose Zone Leaching', short: 'Vadose Leaching' },
    P2: { label: 'Preferential Fracture Flow', short: 'Fracture Flow' },
    P3: { label: 'Stormwater Surface Runoff', short: 'Surface Runoff' },
    P4: { label: 'Utility Trench Conduit', short: 'Utility Trench' },
  };

  const shapleyAttributions: ShapleyPathwayAttribution[] = pathwayIds
    .map((pid) => {
      const prob = pathwayProbs[pid];
      const newlyActive =
        (pid === 'P2' && events.perchedWaterRise) ||
        (pid === 'P4' && events.utilityTrenchExcavation);
      const status: ShapleyPathwayAttribution['status'] = newlyActive
        ? 'Newly Activated'
        : prob >= 0.35
        ? 'Complete'
        : 'Incomplete';
      return {
        pathwayId: pid,
        pathwayLabel: pathwayMeta[pid].label,
        shapleySharePct: (shapleyRaw[pid] / shapleyTotal) * 100,
        marginalRiskDelta: shapleyRaw[pid],
        status,
      };
    })
    .sort((a, b) => b.shapleySharePct - a.shapleySharePct);

  const nodes: CsmNode[] = [
    // Column 0: Sources
    {
      id: 'S1',
      type: 'source',
      label: srcLabels[0],
      shortLabel: srcLabels[0],
      col: 0,
      row: 0,
      posteriorRisk: 0.91,
      status: 'Active',
      evidenceNote: `Confirmed source zone (> 12× ${site.analyte} criterion across core bores).`,
    },
    {
      id: 'S2',
      type: 'source',
      label: srcLabels[1],
      shortLabel: srcLabels[1],
      col: 0,
      row: 1.5,
      posteriorRisk: 0.74,
      status: 'Active',
      evidenceNote: `Secondary residual mass observed in perched clay lenses.`,
    },
    {
      id: 'S3',
      type: 'source',
      label: srcLabels[2],
      shortLabel: srcLabels[2],
      col: 0,
      row: 3,
      posteriorRisk: 0.56,
      status: events.capIntegrityDecay ? 'Breached' : 'Mitigated',
      evidenceNote: `Stockpile lot (${site.groundTruth.stockpileVolumeM3} m³) subject to cover inspection.`,
    },
    // Column 1: Pathways
    {
      id: 'P1',
      type: 'pathway',
      label: pathwayMeta.P1.label,
      shortLabel: pathwayMeta.P1.short,
      col: 1,
      row: 0,
      posteriorRisk: pVadose,
      status: 'Active',
      evidenceNote: `Persistent vertical infiltration through unsaturated alluvium.`,
    },
    {
      id: 'P2',
      type: 'pathway',
      label: pathwayMeta.P2.label,
      shortLabel: pathwayMeta.P2.short,
      col: 1,
      row: 1,
      posteriorRisk: pFracture,
      status: events.perchedWaterRise ? 'Breached' : 'Dormant',
      evidenceNote: events.perchedWaterRise
        ? 'Dormancy breach: perched water table rise (+1.4 m) connected fracture network.'
        : 'Currently unsaturated / incomplete pathway under baseline water table.',
    },
    {
      id: 'P3',
      type: 'pathway',
      label: pathwayMeta.P3.label,
      shortLabel: pathwayMeta.P3.short,
      col: 1,
      row: 2,
      posteriorRisk: pRunoff,
      status: events.capIntegrityDecay ? 'Breached' : 'Active',
      evidenceNote: 'Storm-event mobilization across paved apron and perimeter drains.',
    },
    {
      id: 'P4',
      type: 'pathway',
      label: pathwayMeta.P4.label,
      shortLabel: pathwayMeta.P4.short,
      col: 1,
      row: 3,
      posteriorRisk: pTrench,
      status: events.utilityTrenchExcavation ? 'Breached' : 'Dormant',
      evidenceNote: events.utilityTrenchExcavation
        ? 'Dormancy breach: newly excavated unlined utility trench intersects source halo.'
        : 'No active subsurface trench connection recorded.',
    },
    // Column 2: Institutional Controls
    {
      id: 'I1',
      type: 'control',
      label: 'Engineered Clay Cap',
      shortLabel: 'Clay Cap (I-1)',
      col: 2,
      row: 0.3,
      posteriorRisk: 1 - ctrlCap,
      status: events.capIntegrityDecay ? 'Breached' : 'Mitigated',
      evidenceNote: events.capIntegrityDecay
        ? 'Desiccation cracking degraded infiltration barrier efficacy to 28%.'
        : 'Cap permeability verified < 10⁻⁹ m/s at latest audit.',
    },
    {
      id: 'I2',
      type: 'control',
      label: 'Extraction Ban Zone',
      shortLabel: 'Extraction Ban (I-2)',
      col: 2,
      row: 1.5,
      posteriorRisk: 1 - ctrlBan,
      status: events.extractionPermitGranted ? 'Breached' : 'Mitigated',
      evidenceNote: events.extractionPermitGranted
        ? 'Adjacent irrigation permit approved; hydraulic capture gradient increased.'
        : 'Groundwater extraction restriction actively enforced.',
    },
    {
      id: 'I3',
      type: 'control',
      label: jurisdiction.noticeInstrument,
      shortLabel: 'Regulatory Notice (I-3)',
      col: 2,
      row: 2.7,
      posteriorRisk: 1 - ctrlNotice,
      status: 'Mitigated',
      evidenceNote: `Active ${jurisdiction.frameworkCode} institutional restriction on land title.`,
    },
    // Column 3: Receptors
    {
      id: 'R1',
      type: 'receptor',
      label: receptorLabels[0],
      shortLabel: receptorLabels[0],
      col: 3,
      row: 0.3,
      posteriorRisk: fullRisk.r1,
      status: fullRisk.r1 > 0.55 ? 'Breached' : fullRisk.r1 > 0.3 ? 'Active' : 'Mitigated',
      evidenceNote: `Composite posterior exceedance risk ${(fullRisk.r1 * 100).toFixed(1)}%.`,
    },
    {
      id: 'R2',
      type: 'receptor',
      label: receptorLabels[1],
      shortLabel: receptorLabels[1],
      col: 3,
      row: 1.5,
      posteriorRisk: fullRisk.r2,
      status: fullRisk.r2 > 0.55 ? 'Breached' : fullRisk.r2 > 0.3 ? 'Active' : 'Mitigated',
      evidenceNote: `Down-gradient bore arrival probability ${(fullRisk.r2 * 100).toFixed(1)}%.`,
    },
    {
      id: 'R3',
      type: 'receptor',
      label: receptorLabels[2],
      shortLabel: receptorLabels[2],
      col: 3,
      row: 2.7,
      posteriorRisk: fullRisk.r3,
      status: fullRisk.r3 > 0.5 ? 'Breached' : fullRisk.r3 > 0.22 ? 'Active' : 'Mitigated',
      evidenceNote: `Occupational vapor/contact exposure risk ${(fullRisk.r3 * 100).toFixed(1)}%.`,
    },
  ];

  const edges: CsmEdge[] = [
    // Source -> Pathway
    {
      id: 'S1-P1',
      from: 'S1',
      to: 'P1',
      priorWeight: 0.65,
      posteriorWeight: pVadose,
      previousWeight: 0.64,
      dormancyAlert: false,
      status: 'Complete',
    },
    {
      id: 'S1-P2',
      from: 'S1',
      to: 'P2',
      priorWeight: pFracturePrior,
      posteriorWeight: pFracture,
      previousWeight: pFracturePrior,
      dormancyAlert: events.perchedWaterRise,
      status: events.perchedWaterRise ? 'Newly Activated' : 'Incomplete',
    },
    {
      id: 'S2-P2',
      from: 'S2',
      to: 'P2',
      priorWeight: 0.18,
      posteriorWeight: events.perchedWaterRise ? 0.78 : 0.21,
      previousWeight: 0.18,
      dormancyAlert: events.perchedWaterRise,
      status: events.perchedWaterRise ? 'Newly Activated' : 'Incomplete',
    },
    {
      id: 'S2-P3',
      from: 'S2',
      to: 'P3',
      priorWeight: 0.45,
      posteriorWeight: pRunoff,
      previousWeight: 0.45,
      dormancyAlert: false,
      status: 'Complete',
    },
    {
      id: 'S3-P3',
      from: 'S3',
      to: 'P3',
      priorWeight: 0.38,
      posteriorWeight: events.capIntegrityDecay ? 0.76 : 0.42,
      previousWeight: 0.38,
      dormancyAlert: false,
      status: 'Complete',
    },
    {
      id: 'S3-P4',
      from: 'S3',
      to: 'P4',
      priorWeight: pTrenchPrior,
      posteriorWeight: pTrench,
      previousWeight: pTrenchPrior,
      dormancyAlert: events.utilityTrenchExcavation,
      status: events.utilityTrenchExcavation ? 'Newly Activated' : 'Incomplete',
    },
    // Pathway -> Control (mitigation gate)
    {
      id: 'P1-I1',
      from: 'P1',
      to: 'I1',
      priorWeight: 0.7,
      posteriorWeight: pVadose * (1 - ctrlCap * 0.65),
      previousWeight: 0.28,
      isControlEdge: true,
      dormancyAlert: events.capIntegrityDecay,
      status: events.capIntegrityDecay ? 'Newly Activated' : 'Controlled',
    },
    {
      id: 'P2-I2',
      from: 'P2',
      to: 'I2',
      priorWeight: 0.15,
      posteriorWeight: pFracture * (1 - ctrlBan * 0.55),
      previousWeight: 0.1,
      isControlEdge: true,
      dormancyAlert: events.perchedWaterRise || events.extractionPermitGranted,
      status: events.perchedWaterRise || events.extractionPermitGranted ? 'Newly Activated' : 'Incomplete',
    },
    {
      id: 'P3-I3',
      from: 'P3',
      to: 'I3',
      priorWeight: 0.42,
      posteriorWeight: pRunoff * (1 - ctrlNotice * 0.5),
      previousWeight: 0.25,
      isControlEdge: true,
      dormancyAlert: false,
      status: 'Controlled',
    },
    {
      id: 'P4-I3',
      from: 'P4',
      to: 'I3',
      priorWeight: 0.08,
      posteriorWeight: pTrench * (1 - ctrlNotice * 0.25),
      previousWeight: 0.06,
      isControlEdge: true,
      dormancyAlert: events.utilityTrenchExcavation,
      status: events.utilityTrenchExcavation ? 'Newly Activated' : 'Incomplete',
    },
    // Control / Breakthrough -> Receptor
    {
      id: 'I1-R1',
      from: 'I1',
      to: 'R1',
      priorWeight: 0.35,
      posteriorWeight: fullRisk.r1 * 0.85,
      previousWeight: 0.34,
      dormancyAlert: false,
      status: 'Complete',
    },
    {
      id: 'I2-R2',
      from: 'I2',
      to: 'R2',
      priorWeight: 0.22,
      posteriorWeight: fullRisk.r2,
      previousWeight: 0.22,
      dormancyAlert: events.perchedWaterRise || events.extractionPermitGranted,
      status: events.perchedWaterRise || events.extractionPermitGranted ? 'Newly Activated' : 'Controlled',
    },
    {
      id: 'I2-R1',
      from: 'I2',
      to: 'R1',
      priorWeight: 0.19,
      posteriorWeight: pFracture * (1 - ctrlBan * 0.55) * 0.88,
      previousWeight: 0.14,
      dormancyAlert: events.perchedWaterRise,
      status: events.perchedWaterRise ? 'Newly Activated' : 'Incomplete',
    },
    {
      id: 'I3-R3',
      from: 'I3',
      to: 'R3',
      priorWeight: 0.16,
      posteriorWeight: fullRisk.r3,
      previousWeight: 0.14,
      dormancyAlert: events.utilityTrenchExcavation,
      status: events.utilityTrenchExcavation ? 'Newly Activated' : 'Controlled',
    },
  ];

  const dormancyAlerts: DormancyAlert[] = [];
  if (events.perchedWaterRise) {
    dormancyAlerts.push({
      id: 'DA-01',
      edgeId: 'S1-P2',
      linkageLabel: `${srcLabels[0]} → Fracture Flow → ${receptorLabels[1]}`,
      trigger: 'Perched water table rise (+1.4 m) crossed fracture threshold',
      prevProb: pFracturePrior,
      currProb: pFracture,
      severity: 'Critical',
    });
  }
  if (events.utilityTrenchExcavation) {
    dormancyAlerts.push({
      id: 'DA-02',
      edgeId: 'S3-P4',
      linkageLabel: `${srcLabels[2]} → Utility Trench → ${receptorLabels[2]}`,
      trigger: 'New unlined utility excavation bypassed institutional cover',
      prevProb: pTrenchPrior,
      currProb: pTrench,
      severity: 'Critical',
    });
  }
  if (events.capIntegrityDecay) {
    dormancyAlerts.push({
      id: 'DA-03',
      edgeId: 'P1-I1',
      linkageLabel: `Vadose Leaching → Clay Cap (I-1) → ${receptorLabels[0]}`,
      trigger: 'Cap desiccation cracking lowered barrier attenuation below 30%',
      prevProb: 0.28,
      currProb: pVadose * (1 - ctrlCap * 0.65),
      severity: 'Elevated',
    });
  }
  if (events.extractionPermitGranted) {
    dormancyAlerts.push({
      id: 'DA-04',
      edgeId: 'I2-R2',
      linkageLabel: `Extraction Ban (I-2) → ${receptorLabels[1]}`,
      trigger: 'Down-gradient extraction permit increased hydraulic capture velocity',
      prevProb: 0.22,
      currProb: fullRisk.r2,
      severity: 'Elevated',
    });
  }

  const activeCompleteLinkages = edges.filter(
    (e) => e.status === 'Complete' || e.status === 'Newly Activated'
  ).length;

  return {
    nodes,
    edges,
    shapleyAttributions,
    dormancyAlerts,
    compositeReceptorRisk: fullRisk.composite,
    activeCompleteLinkages,
  };
}
