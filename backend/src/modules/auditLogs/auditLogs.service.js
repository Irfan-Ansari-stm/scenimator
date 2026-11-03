const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

async function listAuditLogs({ actor, action, targetType, targetId, startDate, endDate, search, limit = 50, offset = 0 }) {
  const conditions = [];
  const values = [];

  if (actor) {
    values.push(actor);
    conditions.push(`(al.actor_user_id::text = $${values.length} OR u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length})`);
  }

  if (action) {
    values.push(`%${action}%`);
    conditions.push(`al.action ILIKE $${values.length}`);
  }

  if (targetType) {
    values.push(targetType);
    conditions.push(`al.target_type = $${values.length}`);
  }

  if (targetId) {
    values.push(targetId);
    conditions.push(`al.target_id::text = $${values.length}`);
  }

  if (startDate) {
    values.push(startDate);
    conditions.push(`al.created_at >= $${values.length}`);
  }

  if (endDate) {
    values.push(endDate);
    conditions.push(`al.created_at <= $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(al.action ILIKE $${values.length} OR al.metadata::text ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `
    SELECT count(*) 
    FROM app.audit_logs al
    LEFT JOIN app.users u ON u.id = al.actor_user_id
    ${whereClause}
  `;
  const countRes = await serviceQuery(countQuery, values);
  const total = parseInt(countRes.rows[0].count, 10);

  values.push(limit, offset);
  const query = `
    SELECT 
      al.id, al.org_id, al.actor_user_id, al.actor_is_admin, al.action, 
      al.target_type, al.target_id, al.metadata, al.ip_address, al.created_at,
      u.email AS actor_email, u.display_name AS actor_name
    FROM app.audit_logs al
    LEFT JOIN app.users u ON u.id = al.actor_user_id
    ${whereClause}
    ORDER BY al.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);
  return {
    total,
    logs: rows,
  };
}

async function getAuditLog(id) {
  const { rows } = await serviceQuery(
    `SELECT 
      al.id, al.org_id, al.actor_user_id, al.actor_is_admin, al.action, 
      al.target_type, al.target_id, al.metadata, al.ip_address, al.created_at,
      u.email AS actor_email, u.display_name AS actor_name
     FROM app.audit_logs al
     LEFT JOIN app.users u ON u.id = al.actor_user_id
     WHERE al.id = $1`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Audit log entry not found.');
  return rows[0];
}

module.exports = {
  listAuditLogs,
  getAuditLog,
};

