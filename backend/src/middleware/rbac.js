const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/jwt');
const { withTransaction } = require('../db/context');
const { logAction } = require('../utils/audit');

/**
 * Loads the user profile along with their assigned roles and distinct permissions.
 */
async function fetchUserRbac(userId) {
  return withTransaction({ service: true }, async (client) => {
    // 1. Fetch user record
    const userRes = await client.query(
      `SELECT id, email, display_name, avatar_url, is_active, is_platform_admin, deleted_at, last_login_at, created_at
       FROM app.users
       WHERE id = $1`,
      [userId]
    );
    if (userRes.rows.length === 0) return null;
    const user = userRes.rows[0];

    // 2. Fetch assigned roles
    const rolesRes = await client.query(
      `SELECT r.id, r.name, r.slug, r.is_system
       FROM app.user_roles ur
       JOIN app.roles r ON r.id = ur.role_id
       WHERE ur.user_id = $1 AND r.is_active = true`,
      [userId]
    );
    const roles = rolesRes.rows;

    // 3. Fetch distinct permissions from all assigned roles
    let permissions = [];
    if (roles.length > 0) {
      const roleIds = roles.map((r) => r.id);
      const permRes = await client.query(
        `SELECT DISTINCT p.slug
         FROM app.role_permissions rp
         JOIN app.permissions p ON p.id = rp.permission_id
         WHERE rp.role_id = ANY($1::uuid[])`,
        [roleIds]
      );
      permissions = permRes.rows.map((row) => row.slug);
    }

    const isSuperAdmin = Boolean(
      user.is_platform_admin || roles.some((r) => r.slug === 'super_admin')
    );

    return {
      id: user.id,
      email: user.email,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
      isActive: user.is_active,
      isPlatformAdmin: user.is_platform_admin,
      isSuperAdmin,
      deletedAt: user.deleted_at,
      lastLoginAt: user.last_login_at,
      createdAt: user.created_at,
      roles: roles.map((r) => r.slug),
      roleObjects: roles,
      permissions,
    };
  });
}

/**
 * Authentication middleware that verifies the Bearer JWT and attaches the
 * full user RBAC profile (roles, permissions, isSuperAdmin) to req.user.
 */
async function authenticate(req, res, next) {
  // Support API Key & Personal API Token authentication pass-through
  if (req.user && (req.apiKey || req.user.isPersonalApiToken)) {
    return next();
  }

  // Support static Admin bootstrap token for test/CI if configured
  const adminToken = req.headers['x-admin-token'];
  const env = require('../config/env');
  if (env.adminBootstrapToken && adminToken === env.adminBootstrapToken) {
    req.user = {
      id: '00000000-0000-0000-0000-000000000000',
      email: 'system-admin@local',
      displayName: 'System Admin (Bootstrap)',
      isPlatformAdmin: true,
      isSuperAdmin: true,
      roles: ['super_admin'],
      roleObjects: [{ id: '00000000-0000-0000-0000-000000000000', name: 'Super Admin', slug: 'super_admin', is_system: true }],
      permissions: ['*'],
    };
    return next();
  }

  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw ApiError.unauthorized('Authentication required: missing or invalid Bearer token.');
  }

  const payload = verifyAccessToken(token);
  const rbacUser = await fetchUserRbac(payload.sub);

  if (!rbacUser) {
    throw ApiError.unauthorized('User account no longer exists.');
  }
  if (!rbacUser.isActive || rbacUser.deletedAt) {
    throw ApiError.forbidden('Your account has been deactivated or disabled.');
  }

  req.user = rbacUser;
  next();
}

/**
 * Requires one or more permissions.
 * Deny-by-default: Super Admin has full bypass; otherwise user must possess ALL specified permissions.
 */
function requirePermission(...requiredPermissions) {
  return async (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required.'));
    }

    if (req.user.isSuperAdmin || (req.user.permissions && req.user.permissions.includes('*'))) {
      return next();
    }

    const missing = requiredPermissions.filter(
      (p) => !req.user.permissions || !req.user.permissions.includes(p)
    );

    if (missing.length > 0) {
      logAction({
        actorUserId: req.user.id,
        action: 'security.authorization_failed',
        metadata: {
          path: req.originalUrl,
          method: req.method,
          required: requiredPermissions,
          missing,
        },
        ip: req.ip,
      }).catch(() => {});

      return next(
        ApiError.forbidden(`Access denied. Missing required permission(s): ${missing.join(', ')}`)
      );
    }

    next();
  };
}

/**
 * Requires at least one of the specified roles.
 */
function requireRole(...allowedRoles) {
  return async (req, res, next) => {
    if (!req.user) {
      return next(ApiError.unauthorized('Authentication required.'));
    }

    if (req.user.isSuperAdmin) {
      return next();
    }

    const hasRole = allowedRoles.some((r) => req.user.roles && req.user.roles.includes(r));
    if (!hasRole) {
      return next(
        ApiError.forbidden(`Access denied. Requires one of roles: ${allowedRoles.join(', ')}`)
      );
    }

    next();
  };
}

module.exports = {
  fetchUserRbac,
  authenticate,
  requirePermission,
  requireRole,
};

