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

export function usePortfolioSolver(
  globalBudgetM: number,
  carbonPricePerTonne: number,
  equityWeight: number
): { result: GlobalPortfolioResult; computing: boolean } {
  const [result, setResult] = useState<GlobalPortfolioResult>(() =>
    solveGlobalPortfolioAllocation({
      sites: Object.values(BENCHMARK_SITES),
      jurisdictions: JURISDICTIONS,
      globalBudgetM,
      carbonPricePerTonne,
      equityWeight,
    })
  );
  const [computing, setComputing] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setResult(
        solveGlobalPortfolioAllocation({
          sites: Object.values(BENCHMARK_SITES),
          jurisdictions: JURISDICTIONS,
          globalBudgetM,
          carbonPricePerTonne,
          equityWeight,
        })
      );
      return;
    }

    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('../workers/solverWorker.ts', import.meta.url), {
        type: 'module',
      });
    }
    const worker = workerRef.current;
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
  }, [globalBudgetM, carbonPricePerTonne, equityWeight]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  return { result, computing };
}

export function useInverseSolver(
  site: BenchmarkSite,
  jurisdiction: RegulatoryRuleGraph,
  targetExceedancePct: number,
  maxLiabilityK: number,
  maxCarbonTonnes: number
): { result: InverseDesignResult; computing: boolean } {
  const [result, setResult] = useState<InverseDesignResult>(() =>
    solveInverseRemediationDesign({
      site,
      jurisdiction,
      targetExceedancePct,
      maxLiabilityK,
      maxCarbonTonnes,
    })
  );
  const [computing, setComputing] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    if (typeof Worker === 'undefined') {
      setResult(
        solveInverseRemediationDesign({
          site,
          jurisdiction,
          targetExceedancePct,
          maxLiabilityK,
          maxCarbonTonnes,
        })
      );
      return;
    }

    if (!workerRef.current) {
      workerRef.current = new Worker(new URL('../workers/solverWorker.ts', import.meta.url), {
        type: 'module',
      });
    }
    const worker = workerRef.current;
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
  }, [site, jurisdiction, targetExceedancePct, maxLiabilityK, maxCarbonTonnes]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  return { result, computing };
}
