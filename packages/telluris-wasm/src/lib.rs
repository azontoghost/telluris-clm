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
}
