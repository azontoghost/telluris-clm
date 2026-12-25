library(testthat)

test_that("tellurisR matches parity vectors", {
  q <- telluris_conformal_quantile(c(0.4, 0.8, 1.1, 1.5, 2.0, 2.4, 3.1, 4.5, 6.2, 9.8), 0.1)
  expect_equal(q, 9.8)

  ll <- telluris_tobit_loglik(c(1.5, 0.5, 2.1, 0.5, 1.8), c(FALSE, TRUE, FALSE, TRUE, FALSE), 1.2, 0.65)
  expect_equal(ll, -6.877027177323406, tolerance = 1e-6)
})
