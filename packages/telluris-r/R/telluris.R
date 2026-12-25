telluris_conformal_quantile <- function(scores, alpha = 0.05) {
  if (length(scores) == 0) stop("scores must be non-empty")
  ordered <- sort(as.numeric(scores))
  n <- length(ordered)
  rank_idx <- min(n, max(1L, ceiling((n + 1) * (1.0 - alpha))))
  ordered[rank_idx]
}

telluris_tobit_loglik <- function(obs, censored, mu, sigma) {
  if (sigma <= 1e-4) return(-1e12)
  ll <- 0.0
  for (i in seq_along(obs)) {
    z <- (obs[i] - mu) / sigma
    if (isTRUE(censored[i])) {
      ll <- ll + log(max(1e-12, pnorm(z)))
    } else {
      ll <- ll + log(max(1e-12, dnorm(z) / sigma))
    }
  }
  ll
}

telluris_reactive_transport_pde <- function(
  nx = 40L, ny = 24L, velocity_m_yr = 18.0, dispersion_long = 12.0,
  dispersion_trans = 3.0, freundlich_kf = 0.45, freundlich_n = 0.85,
  prb_rate_yr = 1.6, years = 5.0
) {
  dx <- 360.0 / nx
  dy <- 240.0 / ny
  v <- max(0.5, velocity_m_yr)
  dl <- max(0.5, dispersion_long)
  dt_disp <- max(0.2, dispersion_trans)
  kf <- max(0.0, freundlich_kf)
  fn <- min(1.2, max(0.5, freundlich_n))
  prb_rate <- max(0.0, prb_rate_yr)
  total_time <- max(0.1, years)

  c_mat <- matrix(0.0, nrow = ny, ncol = nx)
  ix0 <- floor(nx * 0.175) + 1L
  iy0 <- floor(ny * 0.5) + 1L
  for (y in seq_len(ny)) {
    for (x in seq_len(nx)) {
      dx2 <- ((x - ix0) / 2.2)^2
      dy2 <- ((y - iy0) / 2.0)^2
      c_mat[y, x] <- 100.0 * exp(-0.5 * (dx2 + dy2))
    }
  }

  max_dt_adv <- dx / v
  max_dt_diff <- 1.0 / (2.0 * dl / (dx * dx) + 2.0 * dt_disp / (dy * dy))
  dt <- min(0.05, 0.35 * min(max_dt_adv, max_dt_diff))
  steps <- max(1L, ceiling(total_time / dt))
  step_dt <- total_time / steps

  prb_x_min <- floor(nx * 0.425) + 1L
  prb_x_max <- floor(nx * 0.475) + 1L
  prb_y_min <- floor(ny * 0.2) + 1L
  prb_y_max <- floor(ny * 0.78) + 1L
  prb_mass_degraded <- 0.0

  for (s in seq_len(steps)) {
    c_next <- c_mat
    for (y in seq_len(ny)) {
      for (x in seq_len(nx)) {
        cij <- c_mat[y, x]
        c_left <- if (x > 1L) c_mat[y, x - 1L] else 0.0
        c_right <- if (x < nx) c_mat[y, x + 1L] else cij
        c_down <- if (y > 1L) c_mat[y - 1L, x] else cij
        c_up <- if (y < ny) c_mat[y + 1L, x] else cij

        adv <- -v * ((cij - c_left) / dx)
        disp_x <- dl * ((c_right - 2.0 * cij + c_left) / (dx * dx))
        disp_y <- dt_disp * ((c_up - 2.0 * cij + c_down) / (dy * dy))

        in_prb <- (x >= prb_x_min && x <= prb_x_max && y >= prb_y_min && y <= prb_y_max)
        sink <- if (in_prb) prb_rate * cij else 0.0
        r_factor <- 1.0 + 1.65 * kf * fn * (max(cij, 0.05)^(fn - 1.0))
        c_next[y, x] <- max(0.0, cij + (step_dt / r_factor) * (adv + disp_x + disp_y - sink))
        if (in_prb) prb_mass_degraded <- prb_mass_degraded + (step_dt / r_factor) * sink * dx * dy
      }
    }
    c_mat <- c_next
  }

  list(
    peak_conc = max(c_mat),
    total_mass = sum(c_mat) * dx * dy,
    prb_mass_degraded = prb_mass_degraded,
    cfl_steps = steps
  )
}
