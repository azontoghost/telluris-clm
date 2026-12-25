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
}
