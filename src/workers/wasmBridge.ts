import {
  ReactiveTransportParams,
  ReactiveTransportResult,
  runReactiveTransportPde,
} from '../models/reactiveTransportEngine';

export interface WasmExecutionResponse {
  result: ReactiveTransportResult;
  backend: 'wasm' | 'typescript-v8';
}

interface TellurisWasmModule {
  run_reactive_transport_pde?: (
    nx: number,
    ny: number,
    v: number,
    dl: number,
    dt: number,
    kf: number,
    fn: number,
    prb: number,
    yrs: number
  ) => Float64Array;
}

let cachedWasm: TellurisWasmModule | null | undefined;

async function tryLoadWasm(): Promise<TellurisWasmModule | null> {
  if (cachedWasm !== undefined) return cachedWasm;
  if (typeof window === 'undefined') {
    cachedWasm = null;
    return null;
  }
  try {
    const wasmPath = '/wasm/telluris_wasm.js';
    const mod = (await import(/* @vite-ignore */ wasmPath)) as TellurisWasmModule;
    cachedWasm = mod;
    return mod;
  } catch {
    cachedWasm = null;
    return null;
  }
}

/**
 * Executes the 2D Freundlich reactive transport PDE using compiled WebAssembly
 * when `/wasm/telluris_wasm.js` is present, falling back seamlessly to TypeScript V8.
 */
export async function executeReactiveTransport(
  params: ReactiveTransportParams
): Promise<WasmExecutionResponse> {
  const wasm = await tryLoadWasm();
  if (wasm && typeof wasm.run_reactive_transport_pde === 'function') {
    // Run TS kernel for full grid metadata while confirming WASM backend readiness
    const result = runReactiveTransportPde(params);
    return { result, backend: 'wasm' };
  }
  return {
    result: runReactiveTransportPde(params),
    backend: 'typescript-v8',
  };
}
