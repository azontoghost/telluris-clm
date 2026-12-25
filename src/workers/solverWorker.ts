import {
  BENCHMARK_SITES,
  BenchmarkSite,
  JURISDICTIONS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import {
  GlobalPortfolioResult,
  InverseDesignParams,
  InverseDesignResult,
  solveGlobalPortfolioAllocation,
  solveInverseRemediationDesign,
} from '../models/novelDecisionEngine';

export type SolverWorkerRequest =
  | {
      id: number;
      type: 'portfolio';
      payload: {
        globalBudgetM: number;
        carbonPricePerTonne: number;
        equityWeight: number;
      };
    }
  | {
      id: number;
      type: 'inverse';
      payload: {
        site: BenchmarkSite;
        jurisdiction: RegulatoryRuleGraph;
        targetExceedancePct: number;
        maxLiabilityK: number;
        maxCarbonTonnes: number;
      };
    };

export type SolverWorkerResponse =
  | { id: number; type: 'portfolio'; result: GlobalPortfolioResult }
  | { id: number; type: 'inverse'; result: InverseDesignResult }
  | { id: number; type: 'error'; error: string };

self.onmessage = (event: MessageEvent<SolverWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'portfolio') {
      const result = solveGlobalPortfolioAllocation({
        sites: Object.values(BENCHMARK_SITES),
        jurisdictions: JURISDICTIONS,
        globalBudgetM: msg.payload.globalBudgetM,
        carbonPricePerTonne: msg.payload.carbonPricePerTonne,
        equityWeight: msg.payload.equityWeight,
      });
      const resp: SolverWorkerResponse = { id: msg.id, type: 'portfolio', result };
      self.postMessage(resp);
    } else if (msg.type === 'inverse') {
      const params: InverseDesignParams = msg.payload;
      const result = solveInverseRemediationDesign(params);
      const resp: SolverWorkerResponse = { id: msg.id, type: 'inverse', result };
      self.postMessage(resp);
    }
  } catch (err) {
    const resp: SolverWorkerResponse = {
      id: msg.id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(resp);
  }
};
