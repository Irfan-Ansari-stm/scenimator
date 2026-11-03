const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { hashPassword } = require('../../utils/password');
const { logAction } = require('../../utils/audit');
const { sanitizeUser } = require('../auth/auth.service');

async function listUsers({ search, role, status, limit = 20, offset = 0 }) {
  const conditions = ['u.deleted_at IS NULL'];
  const values = [];

  if (status === 'active') {
    conditions.push('u.is_active = true');
  } else if (status === 'inactive') {
    conditions.push('u.is_active = false');
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length})`);
  }

  let roleJoin = '';
  if (role) {
    values.push(role);
    conditions.push(`EXISTS (
      SELECT 1 FROM app.user_roles ur2
      JOIN app.roles r2 ON r2.id = ur2.role_id
      WHERE ur2.user_id = u.id AND (r2.slug = $${values.length} OR r2.name ILIKE $${values.length})
    )`);
  }

  const whereClause = conditions.join(' AND ');

  const countQuery = await serviceQuery(
    `SELECT count(*) FROM app.users u WHERE ${whereClause}`,
    values
  );
  const total = parseInt(countQuery.rows[0].count, 10);

  values.push(limit, offset);
  const query = `
    SELECT 
      u.id, u.email, u.display_name, u.avatar_url, u.is_active, 
      u.is_platform_admin, u.email_verified_at, u.last_login_at, u.created_at, u.updated_at,
      COALESCE(
        json_agg(
          json_build_object('id', r.id, 'name', r.name, 'slug', r.slug, 'is_system', r.is_system)
        ) FILTER (WHERE r.id IS NOT NULL),
        '[]'
      ) AS roles
    FROM app.users u
    LEFT JOIN app.user_roles ur ON ur.user_id = u.id
    LEFT JOIN app.roles r ON r.id = ur.role_id
    WHERE ${whereClause}
    GROUP BY u.id
    ORDER BY u.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);
  return {
    total,
    users: rows.map((r) => ({
      ...sanitizeUser(r),
      isActive: r.is_active,
      isPlatformAdmin: r.is_platform_admin,
      lastLoginAt: r.last_login_at,
      updatedAt: r.updated_at,
      roles: r.roles || [],
    })),
  };
}

async function getUser(id, client = null) {
  const runner = client ? (q, p) => client.query(q, p) : serviceQuery;
  const { rows } = await runner(
    `SELECT 
      u.id, u.email, u.display_name, u.avatar_url, u.is_active, 
      u.is_platform_admin, u.email_verified_at, u.last_login_at, u.created_at, u.updated_at,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', r.id, 'name', r.name, 'slug', r.slug, 'is_system', r.is_system)
        ) FILTER (WHERE r.id IS NOT NULL),
        '[]'
      ) AS roles
    FROM app.users u
    LEFT JOIN app.user_roles ur ON ur.user_id = u.id
    LEFT JOIN app.roles r ON r.id = ur.role_id
    WHERE u.id = $1 AND u.deleted_at IS NULL
    GROUP BY u.id`,
    [id]
  );

  if (rows.length === 0) throw ApiError.notFound('User not found.');
  const user = rows[0];

  // Fetch distinct permissions
  const roleIds = (user.roles || []).map((r) => r.id);
  let permissions = [];
  if (roleIds.length > 0) {
    const permRes = await runner(
      `SELECT DISTINCT p.id, p.name, p.slug, p.resource, p.action, p.description
       FROM app.role_permissions rp
       JOIN app.permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ANY($1::uuid[])
       ORDER BY p.resource, p.action`,
      [roleIds]
    );
    permissions = permRes.rows;
  }

  return {
    ...sanitizeUser(user),
    isActive: user.is_active,
    isPlatformAdmin: user.is_platform_admin,
    lastLoginAt: user.last_login_at,
    updatedAt: user.updated_at,
    roles: user.roles || [],
    permissions,
  };
}

async function createUser(data, actorId) {
  const { email, password, displayName, roleIds = [], isActive = true } = data;

  return withTransaction({ service: true }, async (client) => {
    const existing = await client.query('SELECT id FROM app.users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict('A user with this email already exists.');
    }

    const userRes = await client.query(
      `INSERT INTO app.users (email, display_name, is_active, email_verified_at)
       VALUES ($1, $2, $3, now())
       RETURNING *`,
      [email, displayName, isActive]
    );
    const user = userRes.rows[0];

    const hash = await hashPassword(password);
    await client.query(
      `INSERT INTO app.user_credentials (user_id, password_hash)
       VALUES ($1, $2)`,
      [user.id, hash]
    );

    // Assign roles (default to 'user' if none provided)
    let assignedRoleIds = roleIds;
    if (assignedRoleIds.length === 0) {
      const defaultRole = await client.query("SELECT id FROM app.roles WHERE slug = 'user'");
      if (defaultRole.rows.length > 0) {
        assignedRoleIds = [defaultRole.rows[0].id];
      }
    }

    for (const rid of assignedRoleIds) {
      await client.query(
        `INSERT INTO app.user_roles (user_id, role_id, assigned_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [user.id, rid, actorId || null]
      );
    }

    await logAction({
      actorUserId: actorId || null,
      actorIsAdmin: true,
      action: 'user.created',
      targetType: 'user',
      targetId: user.id,
      metadata: { email, displayName, roles: assignedRoleIds },
    });

    return getUser(user.id, client);
  });
}

async function updateUser(id, data, actorId) {
  const fields = [];
  const values = [];

  if (data.displayName !== undefined) {
    values.push(data.displayName);
    fields.push(`display_name = $${values.length}`);
  }
  if (data.avatarUrl !== undefined) {
    values.push(data.avatarUrl);
    fields.push(`avatar_url = $${values.length}`);
  }
  if (data.email !== undefined) {
    values.push(data.email);
    fields.push(`email = $${values.length}`);
  }

  if (fields.length === 0) throw ApiError.badRequest('No fields provided to update.');

  values.push(id);
  const { rows } = await serviceQuery(
    `UPDATE app.users SET ${fields.join(', ')}, updated_at = now()
     WHERE id = $${values.length} AND deleted_at IS NULL
     RETURNING *`,
    values
  );

  if (rows.length === 0) throw ApiError.notFound('User not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.updated',
    targetType: 'user',
    targetId: id,
    metadata: data,
  });

  return getUser(id);
}

async function updateUserStatus(id, isActive, actorId) {
  if (id === actorId && !isActive) {
    throw ApiError.badRequest('You cannot deactivate your own account.');
  }

  const { rows } = await serviceQuery(
    `UPDATE app.users SET is_active = $1, updated_at = now()
     WHERE id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [isActive, id]
  );
  if (rows.length === 0) throw ApiError.notFound('User not found.');

  // If deactivated, revoke all active sessions
  if (!isActive) {
    await serviceQuery(
      `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
      [id]
    );
  }

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: isActive ? 'user.activated' : 'user.deactivated',
    targetType: 'user',
    targetId: id,
    metadata: { isActive },
  });

  return getUser(id);
}

async function setUserRoles(id, roleIds, actorId) {
  return withTransaction({ service: true }, async (client) => {
    const userRes = await client.query('SELECT id, is_platform_admin FROM app.users WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');

    // Protect against self-demoting the last Super Admin
    if (id === actorId) {
      const superAdminRole = await client.query("SELECT id FROM app.roles WHERE slug = 'super_admin'");
      if (superAdminRole.rows.length > 0 && !roleIds.includes(superAdminRole.rows[0].id)) {
        throw ApiError.badRequest('You cannot remove the Super Admin role from yourself.');
      }
    }

    // Clear current roles
    await client.query('DELETE FROM app.user_roles WHERE user_id = $1', [id]);

    // Insert new roles
    for (const rid of roleIds) {
      await client.query(
        `INSERT INTO app.user_roles (user_id, role_id, assigned_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [id, rid, actorId || null]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'user.roles_updated',
      targetType: 'user',
      targetId: id,
      metadata: { roleIds },
    });

    return getUser(id, client);
  });
}

async function getUserRoles(id) {
  const { rows } = await serviceQuery(
    `SELECT r.*, ur.assigned_at
     FROM app.user_roles ur
     JOIN app.roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1
     ORDER BY r.name`,
    [id]
  );
  return rows;
}

async function getUserPermissions(id) {
  const { rows } = await serviceQuery(
    `SELECT DISTINCT p.*
     FROM app.user_roles ur
     JOIN app.role_permissions rp ON rp.role_id = ur.role_id
     JOIN app.permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = $1
     ORDER BY p.resource, p.action`,
    [id]
  );
  return rows;
}

async function deleteUser(id, actorId) {
  if (id === actorId) {
    throw ApiError.badRequest('You cannot delete your own account via this endpoint.');
  }

  const { rowCount } = await serviceQuery(
    `UPDATE app.users SET deleted_at = now(), is_active = false, updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );

  if (rowCount === 0) throw ApiError.notFound('User not found or already deleted.');

  // Revoke all sessions
  await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [id]
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.deleted',
    targetType: 'user',
    targetId: id,
  });
}

module.exports = {
  listUsers,
  getUser,
  createUser,
  updateUser,
  updateUserStatus,
  setUserRoles,
  getUserRoles,
  getUserPermissions,
  deleteUser,
};
