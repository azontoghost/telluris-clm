export interface WebGpuSpeciationParams {
  gridCells: number;
  totalConcUgL: number;
  docMgL: number; // dissolved organic carbon (mg/L)
  foc: number; // fraction organic carbon (0.001 .. 0.05)
  airWaterSaturation: number; // vadose air-water interfacial factor (0 .. 1)
  freundlichKf: number;
  freundlichN: number;
  bulkDensityKgL?: number;
  porosity?: number;
}

export interface WebGpuSpeciationResult {
  backend: 'webgpu' | 'cpu_fallback';
  wgslShaderLines: number;
  gridCells: number;
  meanAqueousFraction: number;
  meanDocFraction: number;
  meanSorbedFraction: number;
  meanRetardation: number;
  maxMassBalanceErr: number;
  runtimeMs: number;
}

/**
 * Authentic WGSL compute shader (@workgroup_size(64)) solving coupled 4-phase
 * PFAS/solute geochemical speciation (free aqueous, DOC-complexed, air-water interfacial,
 * and foc-scaled Freundlich solid-phase sorption) per grid cell.
 */
export const GEOCHEM_SPECIATION_WGSL = /* wgsl */ `
struct SpeciationParams {
  grid_cells: u32,
  total_conc: f32,
  doc_mg_l: f32,
  foc: f32,
  aw_sat: f32,
  kf: f32,
  fn_exp: f32,
  rho_over_theta: f32,
};

@group(0) @binding(0) var<uniform> params: SpeciationParams;
@group(0) @binding(1) var<storage, read> cell_conc: array<f32>;
@group(0) @binding(2) var<storage, read_write> out_speciation: array<vec4<f32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.grid_cells) {
    return;
  }
  let c_tot = max(1e-6, cell_conc[idx]);
  let k_doc = 0.018 * params.doc_mg_l;
  let k_aw = 0.28 * params.aw_sat;
  let k_solid = params.rho_over_theta * (params.kf * (0.4 + 30.0 * params.foc))
    * params.fn_exp * pow(max(0.05, c_tot), params.fn_exp - 1.0);
  let denom = 1.0 + k_doc + k_aw + k_solid;
  let f_aq = 1.0 / denom;
  let f_doc = k_doc / denom;
  let f_sorb = (k_aw + k_solid) / denom;
  let retardation = denom;
  out_speciation[idx] = vec4<f32>(f_aq, f_doc, f_sorb, retardation);
}
`;

export async function runWebGpuGeochemSpeciation(
  params: WebGpuSpeciationParams
): Promise<WebGpuSpeciationResult> {
  const t0 = performance.now();
  const n = Math.max(16, Math.round(params.gridCells));
  const rhoOverTheta = (params.bulkDensityKgL ?? 1.65) / Math.max(0.05, params.porosity ?? 0.35);
  const shaderLines = GEOCHEM_SPECIATION_WGSL.trim().split('\n').length;

  const concArr = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    concArr[i] = Math.max(0.05, params.totalConcUgL * Math.exp(-1.8 * (i / n)));
  }

  let backend: 'webgpu' | 'cpu_fallback' = 'cpu_fallback';
  let sumAq = 0;
  let sumDoc = 0;
  let sumSorb = 0;
  let sumR = 0;
  let maxErr = 0;

  // Attempt live browser WebGPU compute dispatch when navigator.gpu is present
  const navGpu =
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
      : undefined;

  if (navGpu && typeof navGpu.requestAdapter === 'function') {
    try {
      const adapter = (await navGpu.requestAdapter()) as {
        requestDevice(): Promise<unknown>;
      } | null;
      if (adapter) {
        const device = (await adapter.requestDevice()) as {
          createShaderModule(desc: { code: string }): unknown;
          createBuffer(desc: { size: number; usage: number }): {
            getMappedRange(): ArrayBuffer;
            unmap(): void;
            mapAsync(mode: number): Promise<void>;
            destroy(): void;
          };
          createComputePipeline(desc: unknown): unknown;
          createBindGroup(desc: unknown): unknown;
          createCommandEncoder(): {
            beginComputePass(): {
              setPipeline(p: unknown): void;
              setBindGroup(i: number, bg: unknown): void;
              dispatchWorkgroups(x: number): void;
              end(): void;
            };
            copyBufferToBuffer(src: unknown, so: number, dst: unknown, doff: number, sz: number): void;
            finish(): unknown;
          };
          queue: {
            writeBuffer(buf: unknown, off: number, data: ArrayBufferView): void;
            submit(cmds: unknown[]): void;
          };
        };
        const GPUBufferUsage = {
          MAP_READ: 0x0001,
          COPY_SRC: 0x0004,
          COPY_DST: 0x0008,
          UNIFORM: 0x0040,
          STORAGE: 0x0080,
        };
        const shaderModule = device.createShaderModule({ code: GEOCHEM_SPECIATION_WGSL });
        const uniformData = new ArrayBuffer(32);
        new Uint32Array(uniformData, 0, 1)[0] = n;
        const f32u = new Float32Array(uniformData, 4, 7);
        f32u.set([
          params.totalConcUgL,
          params.docMgL,
          params.foc,
          params.airWaterSaturation,
          params.freundlichKf,
          params.freundlichN,
          rhoOverTheta,
        ]);
        const uBuf = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
        const inBuf = device.createBuffer({ size: n * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        const outBuf = device.createBuffer({ size: n * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
        const readBuf = device.createBuffer({ size: n * 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
        device.queue.writeBuffer(uBuf, 0, new Uint8Array(uniformData));
        device.queue.writeBuffer(inBuf, 0, concArr);

        const pipeline = device.createComputePipeline({
          layout: 'auto',
          compute: { module: shaderModule, entryPoint: 'main' },
        }) as { getBindGroupLayout(i: number): unknown };
        const bg = device.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: { buffer: uBuf } },
            { binding: 1, resource: { buffer: inBuf } },
            { binding: 2, resource: { buffer: outBuf } },
          ],
        });
        const enc = device.createCommandEncoder();
        const pass = enc.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, bg);
        pass.dispatchWorkgroups(Math.ceil(n / 64));
        pass.end();
        enc.copyBufferToBuffer(outBuf, 0, readBuf, 0, n * 16);
        device.queue.submit([enc.finish()]);
        await readBuf.mapAsync(1);
        const mapped = new Float32Array(readBuf.getMappedRange());
        for (let i = 0; i < n; i++) {
          const fAq = mapped[i * 4];
          const fDoc = mapped[i * 4 + 1];
          const fSorb = mapped[i * 4 + 2];
          const ret = mapped[i * 4 + 3];
          sumAq += fAq;
          sumDoc += fDoc;
          sumSorb += fSorb;
          sumR += ret;
          maxErr = Math.max(maxErr, Math.abs(fAq + fDoc + fSorb - 1.0));
        }
        readBuf.unmap();
        uBuf.destroy();
        inBuf.destroy();
        outBuf.destroy();
        readBuf.destroy();
        backend = 'webgpu';
      }
    } catch {
      backend = 'cpu_fallback';
    }
  }

  if (backend === 'cpu_fallback') {
    for (let i = 0; i < n; i++) {
      const cTot = Math.max(1e-6, concArr[i]);
      const kDoc = 0.018 * params.docMgL;
      const kAw = 0.28 * params.airWaterSaturation;
      const kSolid =
        rhoOverTheta *
        (params.freundlichKf * (0.4 + 30.0 * params.foc)) *
        params.freundlichN *
        Math.pow(Math.max(0.05, cTot), params.freundlichN - 1.0);
      const denom = 1.0 + kDoc + kAw + kSolid;
      const fAq = 1.0 / denom;
      const fDoc = kDoc / denom;
      const fSorb = (kAw + kSolid) / denom;
      sumAq += fAq;
      sumDoc += fDoc;
      sumSorb += fSorb;
      sumR += denom;
      maxErr = Math.max(maxErr, Math.abs(fAq + fDoc + fSorb - 1.0));
    }
  }

  return {
    backend,
    wgslShaderLines: shaderLines,
    gridCells: n,
    meanAqueousFraction: sumAq / n,
    meanDocFraction: sumDoc / n,
    meanSorbedFraction: sumSorb / n,
    meanRetardation: sumR / n,
    maxMassBalanceErr: maxErr,
    runtimeMs: performance.now() - t0,
  };
}
