import math
from typing import Dict


def run_reactive_transport_pde(
    nx: int = 40,
    ny: int = 24,
    velocity_m_yr: float = 18.0,
    dispersion_long: float = 12.0,
    dispersion_trans: float = 3.0,
    freundlich_kf: float = 0.45,
    freundlich_n: float = 0.85,
    prb_rate_yr: float = 1.6,
    years: float = 5.0,
) -> Dict[str, float]:
    """2D advection-dispersion-Freundlich-sorption PDE with PRB sink."""
    dx = 360.0 / nx
    dy = 240.0 / ny
    v = max(0.5, velocity_m_yr)
    dl = max(0.5, dispersion_long)
    dt_disp = max(0.2, dispersion_trans)
    kf = max(0.0, freundlich_kf)
    fn = min(1.2, max(0.5, freundlich_n))
    prb_rate = max(0.0, prb_rate_yr)
    total_time = max(0.1, years)

    size = nx * ny
    c = [0.0] * size
    c_next = [0.0] * size

    ix0 = math.floor(nx * 0.175)
    iy0 = math.floor(ny * 0.5)
    for y in range(ny):
        for x in range(nx):
            dx2 = ((x - ix0) / 2.2) ** 2
            dy2 = ((y - iy0) / 2.0) ** 2
            c[y * nx + x] = 100.0 * math.exp(-0.5 * (dx2 + dy2))

    max_dt_adv = dx / v
    max_dt_diff = 1.0 / (2.0 * dl / (dx * dx) + 2.0 * dt_disp / (dy * dy))
    dt = min(0.05, 0.35 * min(max_dt_adv, max_dt_diff))
    steps = max(1, math.ceil(total_time / dt))
    step_dt = total_time / steps

    prb_x_min = math.floor(nx * 0.425)
    prb_x_max = math.floor(nx * 0.475)
    prb_y_min = math.floor(ny * 0.2)
    prb_y_max = math.floor(ny * 0.78)

    prb_mass_degraded = 0.0

    for _ in range(steps):
        for y in range(ny):
            for x in range(nx):
                idx = y * nx + x
                cij = c[idx]
                c_left = c[y * nx + (x - 1)] if x > 0 else 0.0
                c_right = c[y * nx + (x + 1)] if x < nx - 1 else cij
                c_down = c[(y - 1) * nx + x] if y > 0 else cij
                c_up = c[(y + 1) * nx + x] if y < ny - 1 else cij

                adv = -v * ((cij - c_left) / dx)
                disp_x = dl * ((c_right - 2.0 * cij + c_left) / (dx * dx))
                disp_y = dt_disp * ((c_up - 2.0 * cij + c_down) / (dy * dy))

                in_prb = prb_x_min <= x <= prb_x_max and prb_y_min <= y <= prb_y_max
                sink = prb_rate * cij if in_prb else 0.0
                r_factor = 1.0 + 1.65 * kf * fn * (max(cij, 0.05) ** (fn - 1.0))
                next_val = max(0.0, cij + (step_dt / r_factor) * (adv + disp_x + disp_y - sink))
                c_next[idx] = next_val
                if in_prb:
                    prb_mass_degraded += (step_dt / r_factor) * sink * dx * dy
        c, c_next = c_next, c

    peak_conc = max(c)
    total_mass = sum(c) * dx * dy
    rec_x = math.floor(nx * 0.8)
    rec_y = math.floor(ny * 0.5)

    return {
        "peak_conc": peak_conc,
        "receptor_conc": c[rec_y * nx + rec_x],
        "total_mass": total_mass,
        "prb_mass_degraded": prb_mass_degraded,
        "cfl_steps": float(steps),
    }
