const ApiError = require('../utils/ApiError');
const crypto = require('crypto');
const env = require('../config/env');
const { serviceQuery } = require('../db/context');

/** Gates the internal Admin API. Accepts either an authenticated platform
 *  admin user (app.users.is_platform_admin) OR a static bootstrap token via
 *  the X-Admin-Token header, useful for local development/CI. */
async function requireAdmin(req, res, next) {
  try {
    const headerToken = req.headers['x-admin-token'];
    if (env.adminBootstrapToken && typeof headerToken === 'string') {
      const a = Buffer.from(headerToken);
      const b = Buffer.from(env.adminBootstrapToken);
      // Constant-time comparison so the token can't be recovered via timing.
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
    }

    if (!req.user) throw ApiError.unauthorized('Admin access requires authentication.');

    const { rows } = await serviceQuery(
      `SELECT is_platform_admin FROM app.users WHERE id = $1 AND deleted_at IS NULL`,
      [req.user.id]
    );
    if (rows.length === 0 || !rows[0].is_platform_admin) {
      throw ApiError.forbidden('Platform admin access required.');
    }
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = requireAdmin;
