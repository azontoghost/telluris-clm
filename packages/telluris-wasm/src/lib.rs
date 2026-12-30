use std::f64::consts::{PI, SQRT_2};

pub struct PdeSummary {
    pub peak_conc: f64,
    pub receptor_conc: f64,
    pub total_mass: f64,
    pub prb_mass_degraded: f64,
    pub cfl_steps: usize,
}

#[allow(clippy::too_many_arguments)]
pub fn run_reactive_transport_pde(
    nx: usize,
    ny: usize,
    velocity_m_yr: f64,
    dispersion_long: f64,
    dispersion_trans: f64,
    freundlich_kf: f64,
    freundlich_n: f64,
    prb_rate_yr: f64,
    years: f64,
) -> PdeSummary {
    let dx = 360.0 / (nx as f64);
    let dy = 240.0 / (ny as f64);
    let v = velocity_m_yr.max(0.5);
    let dl = dispersion_long.max(0.5);
    let dt_disp = dispersion_trans.max(0.2);
    let kf = freundlich_kf.max(0.0);
    let fn_exp = freundlich_n.clamp(0.5, 1.2);
    let prb_rate = prb_rate_yr.max(0.0);
    let total_time = years.max(0.1);

    let size = nx * ny;
    let mut c = vec![0.0_f64; size];
    let mut c_next = vec![0.0_f64; size];

    let ix0 = (nx as f64 * 0.175).floor() as f64;
    let iy0 = (ny as f64 * 0.5).floor() as f64;
    for y in 0..ny {
        for x in 0..nx {
            let dx2 = ((x as f64 - ix0) / 2.2).powi(2);
            let dy2 = ((y as f64 - iy0) / 2.0).powi(2);
            c[y * nx + x] = 100.0 * (-0.5 * (dx2 + dy2)).exp();
        }
    }

    let max_dt_adv = dx / v;
    let max_dt_diff = 1.0 / (2.0 * dl / (dx * dx) + 2.0 * dt_disp / (dy * dy));
    let dt = (0.35 * max_dt_adv.min(max_dt_diff)).min(0.05);
    let steps = (total_time / dt).ceil().max(1.0) as usize;
    let step_dt = total_time / (steps as f64);

    let prb_x_min = (nx as f64 * 0.425).floor() as usize;
    let prb_x_max = (nx as f64 * 0.475).floor() as usize;
    let prb_y_min = (ny as f64 * 0.2).floor() as usize;
    let prb_y_max = (ny as f64 * 0.78).floor() as usize;

    let mut prb_mass_degraded = 0.0;

    for _ in 0..steps {
        for y in 0..ny {
            for x in 0..nx {
                let idx = y * nx + x;
                let cij = c[idx];
                let c_left = if x > 0 { c[y * nx + (x - 1)] } else { 0.0 };
                let c_right = if x + 1 < nx { c[y * nx + (x + 1)] } else { cij };
                let c_down = if y > 0 { c[(y - 1) * nx + x] } else { cij };
                let c_up = if y + 1 < ny { c[(y + 1) * nx + x] } else { cij };

                let adv = -v * ((cij - c_left) / dx);
                let disp_x = dl * ((c_right - 2.0 * cij + c_left) / (dx * dx));
                let disp_y = dt_disp * ((c_up - 2.0 * cij + c_down) / (dy * dy));

                let in_prb = x >= prb_x_min && x <= prb_x_max && y >= prb_y_min && y <= prb_y_max;
                let sink = if in_prb { prb_rate * cij } else { 0.0 };
                let r_factor = 1.0 + 1.65 * kf * fn_exp * cij.max(0.05).powf(fn_exp - 1.0);
                let next_val = (cij + (step_dt / r_factor) * (adv + disp_x + disp_y - sink)).max(0.0);
                c_next[idx] = next_val;
                if in_prb {
                    prb_mass_degraded += (step_dt / r_factor) * sink * dx * dy;
                }
            }
        }
        std::mem::swap(&mut c, &mut c_next);
    }

    let mut peak_conc = 0.0_f64;
    let mut total_mass = 0.0_f64;
    for &val in &c {
        if val > peak_conc {
            peak_conc = val;
        }
        total_mass += val * dx * dy;
    }

    let rec_x = (nx as f64 * 0.8).floor() as usize;
    let rec_y = (ny as f64 * 0.5).floor() as usize;

    PdeSummary {
        peak_conc,
        receptor_conc: c[rec_y * nx + rec_x],
        total_mass,
        prb_mass_degraded,
        cfl_steps: steps,
    }
}

fn normal_pdf(z: f64) -> f64 {
    (-0.5 * z * z).exp() / (2.0 * PI).sqrt()
}

fn normal_cdf(z: f64) -> f64 {
    let sign = if z < 0.0 { -1.0 } else { 1.0 };
    let x = z.abs() / SQRT_2;
    let t = 1.0 / (1.0 + 0.3275911 * x);
    let erf = 1.0
        - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t
            + 0.254829592)
            * t)
            * (-x * x).exp();
    0.5 * (1.0 + sign * erf)
}

pub fn tobit_log_likelihood(obs: &[f64], censored: &[bool], mu: f64, sigma: f64) -> f64 {
    if sigma <= 1e-4 {
        return -1e12;
    }
    let mut ll = 0.0;
    for (&y, &cens) in obs.iter().zip(censored.iter()) {
        let z = (y - mu) / sigma;
        if cens {
            ll += normal_cdf(z).max(1e-12).ln();
        } else {
            ll += (normal_pdf(z) / sigma).max(1e-12).ln();
        }
    }
    ll
}

// ============================================================================
// 3D Unstructured Finite-Volume Mesh (FVM) Reactive Transport Kernel
// ============================================================================

#[derive(Clone, Debug)]
pub struct Mesh3DCell {
    pub cx: f64,
    pub cy: f64,
    pub cz: f64,
    pub volume: f64,
    pub is_source: bool,
    pub is_prb: bool,
    pub is_receptor: bool,
    /// (neighbor_index, face_area, centroid_distance)
    pub neighbors: Vec<(usize, f64, f64)>,
}

#[derive(Clone, Debug)]
pub struct Unstructured3DResult {
    pub cell_count: usize,
    pub peak_conc: f64,
    pub receptor_conc: f64,
    pub total_mass: f64,
    pub prb_mass_degraded: f64,
    pub cfl_steps: usize,
    pub max_courant: f64,
}

/// Constructs a non-uniform, fault-offset 3D stratigraphic finite-volume mesh
/// with refined resolution near the PRB reactive wall and dipping fault throw in z.
pub fn build_unstructured_3d_fault_mesh(nx: usize, ny: usize, nz: usize) -> Vec<Mesh3DCell> {
    let mut x_edges = Vec::with_capacity(nx + 1);
    x_edges.push(0.0);
    for i in 0..nx {
        let frac = (i as f64 + 0.5) / (nx as f64);
        // Refine cell width around the PRB zone (frac ~ 0.45)
        let refine = 1.0 - 0.35 * (-((frac - 0.45) / 0.14).powi(2)).exp();
        x_edges.push(x_edges[i] + refine);
    }
    let x_scale = 360.0 / x_edges[nx];
    for v in &mut x_edges {
        *v *= x_scale;
    }

    let dy = 240.0 / (ny as f64);
    let dz = 45.0 / (nz as f64);

    let total = nx * ny * nz;
    let mut cells = Vec::with_capacity(total);
    let idx_of = |x: usize, y: usize, z: usize| -> usize { (z * ny + y) * nx + x };

    for z in 0..nz {
        for y in 0..ny {
            for x in 0..nx {
                let dx = x_edges[x + 1] - x_edges[x];
                let cx = 0.5 * (x_edges[x] + x_edges[x + 1]);
                let cy = (y as f64 + 0.5) * dy;
                // Dipping normal fault offset across x = 180 m
                let fault_throw = if cx > 180.0 { -4.5 * ((cx - 180.0) / 180.0) } else { 0.0 };
                let cz = (z as f64 + 0.5) * dz + fault_throw;
                let volume = dx * dy * dz;

                let is_source = ((cx - 65.0) / 28.0).powi(2) + ((cy - 120.0) / 28.0).powi(2) + (z as f64).powi(2) <= 1.2;
                let is_prb = (150.0..=172.0).contains(&cx) && (55.0..=185.0).contains(&cy) && z <= 1;
                let is_receptor = (cx - 285.0).abs() <= dx * 0.6 && (cy - 120.0).abs() <= dy * 0.6 && z == 1;

                cells.push(Mesh3DCell {
                    cx,
                    cy,
                    cz,
                    volume,
                    is_source,
                    is_prb,
                    is_receptor,
                    neighbors: Vec::with_capacity(6),
                });
            }
        }
    }

    for z in 0..nz {
        for y in 0..ny {
            for x in 0..nx {
                let i = idx_of(x, y, z);
                let dx = x_edges[x + 1] - x_edges[x];
                let mut nbrs = Vec::with_capacity(6);
                let dirs: [(isize, isize, isize, f64); 6] = [
                    (-1, 0, 0, dy * dz),
                    (1, 0, 0, dy * dz),
                    (0, -1, 0, dx * dz),
                    (0, 1, 0, dx * dz),
                    (0, 0, -1, dx * dy),
                    (0, 0, 1, dx * dy),
                ];
                for (ox, oy, oz, area) in dirs {
                    let nx_i = x as isize + ox;
                    let ny_i = y as isize + oy;
                    let nz_i = z as isize + oz;
                    if nx_i >= 0 && nx_i < nx as isize && ny_i >= 0 && ny_i < ny as isize && nz_i >= 0 && nz_i < nz as isize {
                        let j = idx_of(nx_i as usize, ny_i as usize, nz_i as usize);
                        let d = ((cells[i].cx - cells[j].cx).powi(2)
                            + (cells[i].cy - cells[j].cy).powi(2)
                            + (cells[i].cz - cells[j].cz).powi(2))
                        .sqrt()
                        .max(1e-6);
                        nbrs.push((j, area, d));
                    }
                }
                cells[i].neighbors = nbrs;
            }
        }
    }

    cells
}

#[allow(clippy::too_many_arguments)]
pub fn run_unstructured_3d_transport(
    cells: &[Mesh3DCell],
    velocity_x: f64,
    dispersion: f64,
    freundlich_kf: f64,
    freundlich_n: f64,
    prb_rate_yr: f64,
    years: f64,
) -> Unstructured3DResult {
    let n = cells.len();
    let v_x = velocity_x.max(0.5);
    let disp = dispersion.max(0.2);
    let kf = freundlich_kf.max(0.0);
    let fn_exp = freundlich_n.clamp(0.5, 1.2);
    let prb_rate = prb_rate_yr.max(0.0);
    let total_time = years.max(0.1);

    let mut c = vec![0.0_f64; n];
    for (i, cell) in cells.iter().enumerate() {
        if cell.is_source {
            c[i] = 100.0;
        }
    }
    let mut c_next = c.clone();

    // Conservative CFL bound across unstructured cell volumes & neighbor distances
    let mut max_rate = 1e-6_f64;
    for cell in cells {
        let mut out_rate = if cell.is_prb { prb_rate } else { 0.0 };
        for &(_j, area, dist) in &cell.neighbors {
            out_rate += (v_x * area + disp * area / dist) / cell.volume;
        }
        if out_rate > max_rate {
            max_rate = out_rate;
        }
    }
    let dt = (0.32 / max_rate).min(0.05);
    let steps = (total_time / dt).ceil().max(1.0) as usize;
    let step_dt = total_time / (steps as f64);
    let max_courant = step_dt * max_rate;

    let mut prb_mass_degraded = 0.0;

    for _ in 0..steps {
        for i in 0..n {
            let cell = &cells[i];
            let ci = c[i];
            let mut flux_sum = 0.0;

            for &(j, area, dist) in &cell.neighbors {
                let cj = c[j];
                let dx_ij = cells[j].cx - cell.cx;
                let n_x = dx_ij / dist;
                let v_n = v_x * n_x;
                // Upwind advective flux (flux out of cell i into j)
                let adv_flux = if v_n >= 0.0 { v_n * ci } else { v_n * cj };
                // Central diffusive flux (into cell i from j)
                let diff_flux = disp * (cj - ci) / dist;
                flux_sum += (diff_flux - adv_flux) * area;
            }

            let sink = if cell.is_prb { prb_rate * ci } else { 0.0 };
            let r_factor = 1.0 + 1.65 * kf * fn_exp * ci.max(0.05).powf(fn_exp - 1.0);
            let dc = (step_dt / r_factor) * (flux_sum / cell.volume - sink);
            c_next[i] = (ci + dc).max(0.0);
            if cell.is_prb {
                prb_mass_degraded += (step_dt / r_factor) * sink * cell.volume;
            }
        }
        std::mem::swap(&mut c, &mut c_next);
    }

    let mut peak_conc = 0.0_f64;
    let mut total_mass = 0.0_f64;
    let mut receptor_conc = 0.0_f64;
    for (i, cell) in cells.iter().enumerate() {
        if c[i] > peak_conc {
            peak_conc = c[i];
        }
        total_mass += c[i] * cell.volume;
        if cell.is_receptor {
            receptor_conc = c[i];
        }
    }

    Unstructured3DResult {
        cell_count: n,
        peak_conc,
        receptor_conc,
        total_mass,
        prb_mass_degraded,
        cfl_steps: steps,
        max_courant,
    }
}

pub struct CoupledDecayChainSummary {
    pub cell_count: usize,
    pub parent_mass: f64,
    pub daughter1_mass: f64,
    pub daughter2_mass: f64,
    pub terminal_sink_mass: f64,
    pub prb_degraded_mass: f64,
    pub mass_balance_rel_err: f64,
    pub cfl_steps: usize,
}

/// Solves a coupled 3-species sequential reactive decay chain (Parent -> Daughter1 -> Daughter2)
/// over an unstructured 3D polyhedral mesh with species-specific retardation factors and PRB sink.
#[allow(clippy::too_many_arguments)]
pub fn run_coupled_3d_decay_chain_fvm(
    cells: &[Mesh3DCell],
    velocity_x: f64,
    dispersion: f64,
    retardation: [f64; 3],
    decay_rates: [f64; 3],
    yield_12: f64,
    yield_23: f64,
    prb_rate_yr: f64,
    years: f64,
) -> CoupledDecayChainSummary {
    let n = cells.len();
    let v_x = velocity_x.max(0.5);
    let disp = dispersion.max(0.2);
    let r = [
        retardation[0].max(1.0),
        retardation[1].max(1.0),
        retardation[2].max(1.0),
    ];
    let k = [
        decay_rates[0].max(0.0),
        decay_rates[1].max(0.0),
        decay_rates[2].max(0.0),
    ];
    let y12 = yield_12.clamp(0.0, 1.0);
    let y23 = yield_23.clamp(0.0, 1.0);
    let prb_rate = prb_rate_yr.max(0.0);
    let total_time = years.max(0.1);

    let mut c1 = vec![0.0_f64; n];
    let mut c2 = vec![0.0_f64; n];
    let mut c3 = vec![0.0_f64; n];
    let mut initial_mass = 0.0;
    for (i, cell) in cells.iter().enumerate() {
        if cell.is_source {
            c1[i] = 100.0;
            initial_mass += 100.0 * cell.volume * r[0];
        }
    }
    let mut c1_next = c1.clone();
    let mut c2_next = c2.clone();
    let mut c3_next = c3.clone();

    let min_r = r[0].min(r[1]).min(r[2]);
    let max_k = k[0].max(k[1]).max(k[2]);
    let mut max_rate = 1e-6_f64;
    for cell in cells {
        let mut out_rate = (max_k + if cell.is_prb { prb_rate } else { 0.0 }) / min_r;
        for &(_j, area, dist) in &cell.neighbors {
            out_rate += (v_x * area + disp * area / dist) / (cell.volume * min_r);
        }
        if out_rate > max_rate {
            max_rate = out_rate;
        }
    }
    let dt = (0.30 / max_rate).min(0.04);
    let steps = (total_time / dt).ceil().max(1.0) as usize;
    let step_dt = total_time / (steps as f64);

    let mut terminal_sink_mass = 0.0;
    let mut prb_degraded_mass = 0.0;

    for _ in 0..steps {
        for i in 0..n {
            let cell = &cells[i];
            let mut f1 = 0.0;
            let mut f2 = 0.0;
            let mut f3 = 0.0;
            for &(j, area, dist) in &cell.neighbors {
                let n_x = (cells[j].cx - cell.cx) / dist;
                let v_n = v_x * n_x;
                let a1 = if v_n >= 0.0 { v_n * c1[i] } else { v_n * c1[j] };
                let a2 = if v_n >= 0.0 { v_n * c2[i] } else { v_n * c2[j] };
                let a3 = if v_n >= 0.0 { v_n * c3[i] } else { v_n * c3[j] };
                f1 += (disp * (c1[j] - c1[i]) / dist - a1) * area;
                f2 += (disp * (c2[j] - c2[i]) / dist - a2) * area;
                f3 += (disp * (c3[j] - c3[i]) / dist - a3) * area;
            }
            let prb_k = if cell.is_prb { prb_rate } else { 0.0 };
            let dec1 = k[0] * c1[i];
            let dec2 = k[1] * c2[i];
            let dec3 = k[2] * c3[i];
            let prb1 = prb_k * c1[i];
            let prb2 = prb_k * c2[i];
            let prb3 = prb_k * c3[i];

            c1_next[i] = (c1[i] + (step_dt / r[0]) * (f1 / cell.volume - dec1 - prb1)).max(0.0);
            c2_next[i] = (c2[i] + (step_dt / r[1]) * (f2 / cell.volume + y12 * dec1 - dec2 - prb2)).max(0.0);
            c3_next[i] = (c3[i] + (step_dt / r[2]) * (f3 / cell.volume + y23 * dec2 - dec3 - prb3)).max(0.0);

            let non_conserved_1 = (1.0 - y12) * dec1 + prb1;
            let non_conserved_2 = (1.0 - y23) * dec2 + prb2;
            let non_conserved_3 = dec3 + prb3;
            terminal_sink_mass += step_dt * cell.volume * (non_conserved_1 + non_conserved_2 + non_conserved_3);
            prb_degraded_mass += step_dt * cell.volume * (prb1 + prb2 + prb3);
        }
        std::mem::swap(&mut c1, &mut c1_next);
        std::mem::swap(&mut c2, &mut c2_next);
        std::mem::swap(&mut c3, &mut c3_next);
    }

    let mut parent_mass = 0.0;
    let mut daughter1_mass = 0.0;
    let mut daughter2_mass = 0.0;
    for (i, cell) in cells.iter().enumerate() {
        parent_mass += c1[i] * cell.volume * r[0];
        daughter1_mass += c2[i] * cell.volume * r[1];
        daughter2_mass += c3[i] * cell.volume * r[2];
    }
    let final_accounted = parent_mass + daughter1_mass + daughter2_mass + terminal_sink_mass;
    let mass_balance_rel_err = if initial_mass > 0.0 {
        (final_accounted - initial_mass).abs() / initial_mass
    } else {
        0.0
    };

    CoupledDecayChainSummary {
        cell_count: n,
        parent_mass,
        daughter1_mass,
        daughter2_mass,
        terminal_sink_mass,
        prb_degraded_mass,
        mass_balance_rel_err,
        cfl_steps: steps,
    }
}

pub struct AdaptiveMesh3DSummary {
    pub initial_cells: usize,
    pub refined_cells: usize,
    pub split_events: usize,
    pub peak_conc: f64,
    pub receptor_conc: f64,
    pub total_mass: f64,
    pub prb_mass_degraded: f64,
    pub mass_balance_rel_err: f64,
}

/// Dynamic Adaptive Mesh Refinement (AMR) over a 3D faulted unstructured mesh:
/// runs a coarse half-horizon, splits high-gradient plume front cells into two half-volume
/// sub-cells conserving exact solute mass, and finishes the second half-horizon.
#[allow(clippy::too_many_arguments)]
pub fn run_dynamic_amr_3d_fvm(
    nx: usize,
    ny: usize,
    nz: usize,
    velocity_x: f64,
    dispersion: f64,
    freundlich_kf: f64,
    freundlich_n: f64,
    prb_rate_yr: f64,
    grad_threshold: f64,
    years: f64,
) -> AdaptiveMesh3DSummary {
    let mut mesh = build_unstructured_3d_fault_mesh(nx, ny, nz);
    let initial_cells = mesh.len();
    let v_x = velocity_x.max(0.5);
    let disp = dispersion.max(0.2);
    let kf = freundlich_kf.max(0.0);
    let fn_exp = freundlich_n.clamp(0.5, 1.2);
    let prb_rate = prb_rate_yr.max(0.0);
    let grad_thresh = grad_threshold.max(0.05);
    let total_time = years.max(0.2);

    let mut c = vec![0.0_f64; initial_cells];
    let mut initial_mass = 0.0;
    for (i, cell) in mesh.iter().enumerate() {
        if cell.is_source {
            c[i] = 100.0;
            initial_mass += 100.0 * cell.volume;
        }
    }
    let mut prb_mass_degraded = 0.0;

    let step_phase = |mesh_ref: &[Mesh3DCell], conc: &mut Vec<f64>, horizon: f64, prb_acc: &mut f64| {
        let n = mesh_ref.len();
        let mut max_rate = 1e-6_f64;
        for cell in mesh_ref {
            let mut out_rate = if cell.is_prb { prb_rate } else { 0.0 };
            for &(_j, area, dist) in &cell.neighbors {
                out_rate += (v_x * area + disp * area / dist) / cell.volume;
            }
            if out_rate > max_rate {
                max_rate = out_rate;
            }
        }
        let dt = (0.28 / max_rate).min(0.04);
        let steps = (horizon / dt).ceil().max(1.0) as usize;
        let step_dt = horizon / (steps as f64);
        let mut c_next = vec![0.0_f64; n];

        for _ in 0..steps {
            for i in 0..n {
                let cell = &mesh_ref[i];
                let ci = conc[i];
                let mut flux_sum = 0.0;
                for &(j, area, dist) in &cell.neighbors {
                    let cj = conc[j];
                    let n_x = (mesh_ref[j].cx - cell.cx) / dist;
                    let v_n = v_x * n_x;
                    let adv = if v_n >= 0.0 { v_n * ci } else { v_n * cj };
                    let diff = disp * (cj - ci) / dist;
                    flux_sum += (diff - adv) * area;
                }
                let sink = if cell.is_prb { prb_rate * ci } else { 0.0 };
                let r_factor = 1.0 + 1.65 * kf * fn_exp * ci.max(0.05).powf(fn_exp - 1.0);
                c_next[i] = (ci + (step_dt / r_factor) * (flux_sum / cell.volume - sink)).max(0.0);
                if cell.is_prb {
                    *prb_acc += (step_dt / r_factor) * sink * cell.volume;
                }
            }
            std::mem::swap(conc, &mut c_next);
        }
    };

    step_phase(&mesh, &mut c, total_time * 0.5, &mut prb_mass_degraded);

    // Dynamic gradient-triggered AMR cell splitting preserving volume and solute mass
    let mut split_events = 0_usize;
    let base_vol = mesh[0].volume;
    let pre_split_n = mesh.len();
    for i in 0..pre_split_n {
        let mut max_grad = 0.0_f64;
        for &(j, _area, dist) in &mesh[i].neighbors {
            let g = (c[j] - c[i]).abs() / dist;
            if g > max_grad {
                max_grad = g;
            }
        }
        if max_grad > grad_thresh && mesh[i].volume > base_vol * 0.4 {
            split_events += 1;
            let half_vol = mesh[i].volume * 0.5;
            mesh[i].volume = half_vol;
            let new_idx = mesh.len();
            let sub_dist = 10.0;
            let sub_area = half_vol / (sub_dist * 2.0);
            let new_cell = Mesh3DCell {
                cx: mesh[i].cx + sub_dist * 0.5,
                cy: mesh[i].cy,
                cz: mesh[i].cz,
                volume: half_vol,
                is_source: false,
                is_prb: mesh[i].is_prb,
                is_receptor: mesh[i].is_receptor,
                neighbors: vec![(i, sub_area, sub_dist)],
            };
            mesh[i].neighbors.push((new_idx, sub_area, sub_dist));
            mesh.push(new_cell);
            c.push(c[i]);
        }
    }

    step_phase(&mesh, &mut c, total_time * 0.5, &mut prb_mass_degraded);

    let mut peak_conc = 0.0_f64;
    let mut total_mass = 0.0_f64;
    let mut receptor_conc = 0.0_f64;
    for (i, cell) in mesh.iter().enumerate() {
        if c[i] > peak_conc {
            peak_conc = c[i];
        }
        total_mass += c[i] * cell.volume;
        if cell.is_receptor {
            receptor_conc = c[i];
        }
    }
    let accounted = total_mass + prb_mass_degraded;
    let mass_balance_rel_err = if initial_mass > 0.0 {
        (accounted - initial_mass).abs() / initial_mass
    } else {
        0.0
    };

    AdaptiveMesh3DSummary {
        initial_cells,
        refined_cells: mesh.len(),
        split_events,
        peak_conc,
        receptor_conc,
        total_mass,
        prb_mass_degraded,
        mass_balance_rel_err,
    }
}

pub struct IsothermUq3DSummary {
    pub n_draws: usize,
    pub receptor_p05: f64,
    pub receptor_p50: f64,
    pub receptor_p95: f64,
    pub mass_p05: f64,
    pub mass_p50: f64,
    pub mass_p95: f64,
}

/// Propagates an ensemble of Freundlich (K_f, n) sorption isotherm draws through the
/// unstructured 3D faulted FVM solver and computes P05/P50/P95 breakthrough quantiles.
#[allow(clippy::too_many_arguments)]
pub fn run_isotherm_uq_3d_fvm(
    nx: usize,
    ny: usize,
    nz: usize,
    kf_samples: &[f64],
    n_samples: &[f64],
    velocity_x: f64,
    dispersion: f64,
    prb_rate_yr: f64,
    years: f64,
) -> IsothermUq3DSummary {
    let mesh = build_unstructured_3d_fault_mesh(nx, ny, nz);
    let m = kf_samples.len().min(n_samples.len()).max(1);
    let mut rec_vals = Vec::with_capacity(m);
    let mut mass_vals = Vec::with_capacity(m);
    for i in 0..m {
        let res = run_unstructured_3d_transport(
            &mesh,
            velocity_x,
            dispersion,
            kf_samples[i],
            n_samples[i],
            prb_rate_yr,
            years,
        );
        rec_vals.push(res.receptor_conc);
        mass_vals.push(res.total_mass);
    }
    rec_vals.sort_by(|a, b| a.partial_cmp(b).unwrap());
    mass_vals.sort_by(|a, b| a.partial_cmp(b).unwrap());
    let q = |arr: &[f64], p: f64| -> f64 {
        let idx = ((arr.len() - 1) as f64 * p).floor() as usize;
        arr[idx.min(arr.len() - 1)]
    };

    IsothermUq3DSummary {
        n_draws: m,
        receptor_p05: q(&rec_vals, 0.05),
        receptor_p50: q(&rec_vals, 0.50),
        receptor_p95: q(&rec_vals, 0.95),
        mass_p05: q(&mass_vals, 0.05),
        mass_p50: q(&mass_vals, 0.50),
        mass_p95: q(&mass_vals, 0.95),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_prb_attenuates_plume_mass() {
        let no_prb = run_reactive_transport_pde(40, 24, 18.0, 12.0, 3.0, 0.45, 0.85, 0.0, 5.0);
        let with_prb = run_reactive_transport_pde(40, 24, 18.0, 12.0, 3.0, 0.45, 0.85, 1.6, 5.0);
        assert!(with_prb.total_mass < no_prb.total_mass);
        assert!(with_prb.prb_mass_degraded > 0.0);
        assert!(with_prb.peak_conc >= 0.0);
    }

    #[test]
    fn test_tobit_log_likelihood_parity() {
        let obs = [1.5, 0.5, 2.1, 0.5, 1.8];
        let cens = [false, true, false, true, false];
        let ll = tobit_log_likelihood(&obs, &cens, 1.2, 0.65);
        assert!((ll - (-6.877027177323406)).abs() < 1e-5, "ll={ll}");
    }

    #[test]
    fn test_unstructured_3d_mass_conservation_and_nonnegativity() {
        let mesh = build_unstructured_3d_fault_mesh(14, 10, 3);
        let res = run_unstructured_3d_transport(&mesh, 12.0, 6.0, 0.0, 1.0, 0.0, 4.0);
        let initial_mass: f64 = mesh.iter().filter(|c| c.is_source).map(|c| 100.0 * c.volume).sum();
        assert_eq!(res.cell_count, 14 * 10 * 3);
        assert!(res.peak_conc >= 0.0);
        assert!(res.max_courant <= 0.5);
        assert!((res.total_mass - initial_mass).abs() / initial_mass < 1e-6, "mass={}", res.total_mass);
    }

    #[test]
    fn test_unstructured_3d_prb_attenuation_and_fault_exchange() {
        let mesh = build_unstructured_3d_fault_mesh(16, 10, 3);
        let no_prb = run_unstructured_3d_transport(&mesh, 18.0, 8.0, 0.35, 0.85, 0.0, 6.0);
        let with_prb = run_unstructured_3d_transport(&mesh, 18.0, 8.0, 0.35, 0.85, 2.5, 6.0);
        assert!(with_prb.prb_mass_degraded > 0.0);
        assert!(with_prb.total_mass < no_prb.total_mass);
        assert!(with_prb.receptor_conc <= no_prb.receptor_conc);
    }

    #[test]
    fn test_coupled_3d_decay_chain_daughter_ingrowth() {
        let mesh = build_unstructured_3d_fault_mesh(12, 8, 3);
        let res = run_coupled_3d_decay_chain_fvm(
            &mesh,
            14.0,
            6.0,
            [1.6, 1.3, 1.1],
            [0.35, 0.20, 0.08],
            0.85,
            0.80,
            0.5,
            4.0,
        );
        assert!(res.daughter1_mass > 0.0, "daughter1={}", res.daughter1_mass);
        assert!(res.daughter2_mass > 0.0, "daughter2={}", res.daughter2_mass);
        assert!(res.prb_degraded_mass > 0.0);
        assert!(res.parent_mass >= 0.0);
    }

    #[test]
    fn test_coupled_3d_decay_chain_mass_balance() {
        let mesh = build_unstructured_3d_fault_mesh(10, 8, 3);
        let res = run_coupled_3d_decay_chain_fvm(
            &mesh,
            10.0,
            4.0,
            [1.0, 1.0, 1.0],
            [0.30, 0.15, 0.05],
            1.0,
            1.0,
            0.0,
            3.0,
        );
        assert!(res.mass_balance_rel_err < 1e-9, "rel_err={}", res.mass_balance_rel_err);
    }

    #[test]
    fn test_dynamic_amr_3d_fvm_refinement_and_mass_conservation() {
        let res = run_dynamic_amr_3d_fvm(10, 6, 3, 12.0, 5.0, 0.0, 1.0, 0.0, 0.4, 3.0);
        assert!(res.split_events > 0, "expected AMR splits");
        assert!(res.refined_cells > res.initial_cells);
        assert!(res.mass_balance_rel_err < 1e-6, "rel_err={}", res.mass_balance_rel_err);
    }

    #[test]
    fn test_isotherm_uq_3d_fvm_monotonic_quantiles() {
        let kfs = [0.15, 0.25, 0.40, 0.60, 0.85];
        let ns = [0.75, 0.82, 0.88, 0.94, 1.02];
        let res = run_isotherm_uq_3d_fvm(10, 6, 3, &kfs, &ns, 16.0, 6.0, 1.2, 4.0);
        assert_eq!(res.n_draws, 5);
        assert!(res.receptor_p05 <= res.receptor_p50 && res.receptor_p50 <= res.receptor_p95);
        assert!(res.mass_p05 <= res.mass_p50 && res.mass_p50 <= res.mass_p95);
    }
}
