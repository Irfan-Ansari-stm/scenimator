const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

async function listRoles() {
  const query = `
    SELECT 
      r.id, r.name, r.slug, r.description, r.is_system, r.is_active, r.created_at, r.updated_at,
      (SELECT count(*) FROM app.user_roles ur WHERE ur.role_id = r.id)::int AS user_count,
      (SELECT count(*) FROM app.role_permissions rp WHERE rp.role_id = r.id)::int AS permission_count
    FROM app.roles r
    ORDER BY r.is_system DESC, r.name ASC
  `;
  const { rows } = await serviceQuery(query);
  return rows;
}

async function getRole(id, client = null) {
  const runner = client ? (q, p) => client.query(q, p) : serviceQuery;
  const { rows } = await runner(
    `SELECT 
      r.id, r.name, r.slug, r.description, r.is_system, r.is_active, r.created_at, r.updated_at,
      (SELECT count(*) FROM app.user_roles ur WHERE ur.role_id = r.id)::int AS user_count
     FROM app.roles r WHERE r.id = $1`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = rows[0];

  const permRes = await runner(
    `SELECT p.*
     FROM app.role_permissions rp
     JOIN app.permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = $1
     ORDER BY p.resource, p.action`,
    [id]
  );
  role.permissions = permRes.rows;

  return role;
}

async function createRole(data, actorId) {
  const { name, slug, description, isSystem = false, permissionIds = [] } = data;

  return withTransaction({ service: true }, async (client) => {
    const existing = await client.query('SELECT id FROM app.roles WHERE slug = $1', [slug]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict('A role with this slug already exists.');
    }

    const { rows } = await client.query(
      `INSERT INTO app.roles (name, slug, description, is_system, is_active)
       VALUES ($1, $2, $3, $4, true)
       RETURNING *`,
      [name, slug, description || null, isSystem]
    );
    const role = rows[0];

    for (const pid of permissionIds) {
      await client.query(
        `INSERT INTO app.role_permissions (role_id, permission_id)
         VALUES ($1, $2)
         ON CONFLICT (role_id, permission_id) DO NOTHING`,
        [role.id, pid]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'role.created',
      targetType: 'role',
      targetId: role.id,
      metadata: { name, slug, permissionIds },
    });

    return getRole(role.id, client);
  });
}

async function updateRole(id, data, actorId) {
  const fields = [];
  const values = [];

  if (data.name !== undefined) {
    values.push(data.name);
    fields.push(`name = $${values.length}`);
  }
  if (data.description !== undefined) {
    values.push(data.description);
    fields.push(`description = $${values.length}`);
  }
  if (data.isActive !== undefined) {
    values.push(data.isActive);
    fields.push(`is_active = $${values.length}`);
  }

  if (fields.length === 0) throw ApiError.badRequest('No fields provided to update.');

  values.push(id);
  const { rows } = await serviceQuery(
    `UPDATE app.roles SET ${fields.join(', ')}, updated_at = now()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );
  if (rows.length === 0) throw ApiError.notFound('Role not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'role.updated',
    targetType: 'role',
    targetId: id,
    metadata: data,
  });

  return getRole(id);
}

async function deleteRole(id, actorId) {
  const roleRes = await serviceQuery('SELECT is_system, name FROM app.roles WHERE id = $1', [id]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');

  if (roleRes.rows[0].is_system) {
    throw ApiError.badRequest(`Protected system role "${roleRes.rows[0].name}" cannot be deleted.`);
  }

  await serviceQuery('DELETE FROM app.roles WHERE id = $1', [id]);

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'role.deleted',
    targetType: 'role',
    targetId: id,
    metadata: { name: roleRes.rows[0].name },
  });
}

async function getRolePermissions(id) {
  const { rows } = await serviceQuery(
    `SELECT p.*
     FROM app.role_permissions rp
     JOIN app.permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = $1
     ORDER BY p.resource, p.action`,
    [id]
  );
  return rows;
}

async function setRolePermissions(id, permissionIds, actorId) {
  return withTransaction({ service: true }, async (client) => {
    const roleRes = await client.query('SELECT id, is_system, slug FROM app.roles WHERE id = $1', [id]);
    if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');

    // Protect super_admin from losing critical permissions
    if (roleRes.rows[0].slug === 'super_admin' && permissionIds.length < 5) {
      throw ApiError.badRequest('Super Admin role must retain all core administrative permissions.');
    }

    await client.query('DELETE FROM app.role_permissions WHERE role_id = $1', [id]);

    for (const pid of permissionIds) {
      await client.query(
        `INSERT INTO app.role_permissions (role_id, permission_id)
         VALUES ($1, $2)
         ON CONFLICT (role_id, permission_id) DO NOTHING`,
        [id, pid]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'role.permissions_updated',
      targetType: 'role',
      targetId: id,
      metadata: { permissionCount: permissionIds.length },
    });

    return getRole(id, client);
  });
}

module.exports = {
  listRoles,
  getRole,
  createRole,
  updateRole,
  deleteRole,
  getRolePermissions,
  setRolePermissions,
};
