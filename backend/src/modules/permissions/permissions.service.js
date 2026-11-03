const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

async function listPermissions({ resource, search } = {}) {
  const conditions = [];
  const values = [];

  if (resource) {
    values.push(resource);
    conditions.push(`resource = $${values.length}`);
  }
  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(name ILIKE $${values.length} OR slug ILIKE $${values.length} OR description ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const query = `
    SELECT id, name, slug, resource, action, description, created_at
    FROM app.permissions
    ${whereClause}
    ORDER BY resource ASC, action ASC
  `;

  const { rows } = await serviceQuery(query, values);

  // Group by resource for convenient display
  const grouped = {};
  for (const perm of rows) {
    if (!grouped[perm.resource]) grouped[perm.resource] = [];
    grouped[perm.resource].push(perm);
  }

  return {
    permissions: rows,
    grouped,
    total: rows.length,
  };
}

async function getPermission(id) {
  const { rows } = await serviceQuery(
    `SELECT id, name, slug, resource, action, description, created_at
     FROM app.permissions WHERE id = $1`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Permission not found.');
  return rows[0];
}

async function createPermission(data, actorId) {
  const { name, slug, resource, action, description } = data;

  const existing = await serviceQuery('SELECT id FROM app.permissions WHERE slug = $1', [slug]);
  if (existing.rows.length > 0) {
    throw ApiError.conflict('A permission with this slug already exists.');
  }

  const { rows } = await serviceQuery(
    `INSERT INTO app.permissions (name, slug, resource, action, description)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name, slug, resource, action, description || null]
  );
  const permission = rows[0];

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'permission.created',
    targetType: 'permission',
    targetId: permission.id,
    metadata: { name, slug, resource, action },
  });

  return permission;
}

async function updatePermission(id, data, actorId) {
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

  if (fields.length === 0) throw ApiError.badRequest('No fields provided to update.');

  values.push(id);
  const { rows } = await serviceQuery(
    `UPDATE app.permissions SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`,
    values
  );
  if (rows.length === 0) throw ApiError.notFound('Permission not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'permission.updated',
    targetType: 'permission',
    targetId: id,
    metadata: data,
  });

  return rows[0];
}

async function deletePermission(id, actorId) {
  const permRes = await serviceQuery('SELECT name, slug FROM app.permissions WHERE id = $1', [id]);
  if (permRes.rows.length === 0) throw ApiError.notFound('Permission not found.');

  await serviceQuery('DELETE FROM app.permissions WHERE id = $1', [id]);

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'permission.deleted',
    targetType: 'permission',
    targetId: id,
    metadata: permRes.rows[0],
  });
}

module.exports = {
  listPermissions,
  getPermission,
  createPermission,
  updatePermission,
  deletePermission,
};

