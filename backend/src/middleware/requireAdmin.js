const ApiError = require('../utils/ApiError');
const crypto = require('crypto');
const env = require('../config/env');
const { serviceQuery } = require('../db/context');

/**
 * Gates the internal Admin API.
 * Accepts either an authenticated platform admin or super_admin/admin role,
 * OR a static bootstrap token via the X-Admin-Token header.
 */
async function requireAdmin(req, res, next) {
  try {
    const headerToken = req.headers['x-admin-token'];
    if (env.adminBootstrapToken && typeof headerToken === 'string') {
      const a = Buffer.from(headerToken);
      const b = Buffer.from(env.adminBootstrapToken);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
    }

    if (!req.user) throw ApiError.unauthorized('Admin access requires authentication.');

    if (
      req.user.isSuperAdmin ||
      req.user.isPlatformAdmin ||
      (req.user.roles && req.user.roles.some((r) => ['super_admin', 'admin', 'manager'].includes(r))) ||
      (req.user.permissions && (req.user.permissions.includes('dashboard.read') || req.user.permissions.includes('*')))
    ) {
      return next();
    }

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
