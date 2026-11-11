const { serviceQuery } = require('../db/context');

/** Writes one row to the append-only, partitioned audit log
 *  (007_admin.sql). Always runs as a service-context insert, per that
 *  table's RLS policy (only a trusted context may write audit rows). Never
 *  throws into the caller's request/response flow on failure — logging a
 *  failure to audit should not fail the user-facing action itself, though
 *  in production this would also alert on repeated failures. */
async function logAction({ orgId = null, actorUserId = null, actorIsAdmin = false, action, targetType = null, targetId = null, metadata = {}, ip = null }) {
  try {
    let validActorId = null;
    if (actorUserId) {
      try {
        const u = await serviceQuery(`SELECT id FROM app.users WHERE id = $1`, [actorUserId]);
        if (u.rows.length > 0) validActorId = u.rows[0].id;
      } catch {}
    }
    await serviceQuery(
      `INSERT INTO app.audit_logs (org_id, actor_user_id, actor_is_admin, action, target_type, target_id, metadata, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [orgId, validActorId, actorIsAdmin, action, targetType, targetId, JSON.stringify(metadata), ip]
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Failed to write audit log entry:', err.message);
  }
}

module.exports = { logAction };
