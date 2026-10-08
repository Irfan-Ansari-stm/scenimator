const rateLimit = require('express-rate-limit');
const env = require('../config/env');

// General API limiter: generous, just a backstop against abuse.
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.apiRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
});

// Tight limiter for auth endpoints (login/signup/password reset) to slow
// down credential-stuffing and brute-force attempts.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { message: 'Too many attempts. Please try again later.' } },
});

module.exports = { apiLimiter, authLimiter };
