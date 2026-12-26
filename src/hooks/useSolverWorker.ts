import { useEffect, useRef, useState } from 'react';
import {
  BENCHMARK_SITES,
  BenchmarkSite,
  JURISDICTIONS,
  RegulatoryRuleGraph,
} from '../data/benchmarks';
import {
  GlobalPortfolioResult,
  InverseDesignResult,
  solveGlobalPortfolioAllocation,
  solveInverseRemediationDesign,
} from '../models/novelDecisionEngine';
import type { SolverWorkerResponse } from '../workers/solverWorker';

let sharedWorker: Worker | null = null;
function getSharedSolverWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!sharedWorker) {
    sharedWorker = new Worker(new URL('../workers/solverWorker.ts', import.meta.url), {
      type: 'module',
    });
  }
  return sharedWorker;
}

export function usePortfolioSolver(
  globalBudgetM: number,
  carbonPricePerTonne: number,
  equityWeight: number,
  enabled = true
): { result: GlobalPortfolioResult | null; computing: boolean } {
  const [result, setResult] = useState<GlobalPortfolioResult | null>(null);
  const [computing, setComputing] = useState(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const worker = getSharedSolverWorker();
    if (!worker) {
      setResult(
        solveGlobalPortfolioAllocation({
          sites: Object.values(BENCHMARK_SITES),
          jurisdictions: JURISDICTIONS,
          globalBudgetM,
          carbonPricePerTonne,
          equityWeight,
        })
      );
      setComputing(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    setComputing(true);

    const onMsg = (e: MessageEvent<SolverWorkerResponse>) => {
      if (e.data.id === reqIdRef.current && e.data.type === 'portfolio') {
        setResult(e.data.result);
        setComputing(false);
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({
      id: reqId,
      type: 'portfolio',
      payload: { globalBudgetM, carbonPricePerTonne, equityWeight },
    });

    return () => {
      worker.removeEventListener('message', onMsg);
    };
  }, [enabled, globalBudgetM, carbonPricePerTonne, equityWeight]);

  return { result, computing };
}

export function useInverseSolver(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  targetExceedancePct: number,
  maxLiabilityK: number,
  maxCarbonTonnes: number,
  enabled = true
): { result: InverseDesignResult | null; computing: boolean } {
  const [result, setResult] = useState<InverseDesignResult | null>(null);
  const [computing, setComputing] = useState(false);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;

    const worker = getSharedSolverWorker();
    if (!worker) {
      setResult(
        solveInverseRemediationDesign({
          site,
          jurisdiction,
          targetExceedancePct,
          maxLiabilityK,
          maxCarbonTonnes,
        })
      );
      setComputing(false);
      return;
    }

    const reqId = ++reqIdRef.current;
    setComputing(true);

    const onMsg = (e: MessageEvent<SolverWorkerResponse>) => {
      if (e.data.id === reqIdRef.current && e.data.type === 'inverse') {
        setResult(e.data.result);
        setComputing(false);
      }
    };
    worker.addEventListener('message', onMsg);
    worker.postMessage({
      id: reqId,
      type: 'inverse',
      payload: { site, jurisdiction, targetExceedancePct, maxLiabilityK, maxCarbonTonnes },
    });

    return () => {
      worker.removeEventListener('message', onMsg);
    };
  }, [enabled, site, jurisdiction, targetExceedancePct, maxLiabilityK, maxCarbonTonnes]);

  return { result, computing };
}
