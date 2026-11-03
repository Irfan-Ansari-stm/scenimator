const { pool } = require('./pool');

/**
 * Every write (and most reads) must go through this helper. It checks out a
 * client, opens a transaction, sets the PostgreSQL session variables that
 * the schema's Row-Level Security policies key off (app.current_user_id,
 * app.current_org_id, app.is_service_context — see 001_core.sql), runs the
 * caller's callback, and commits/rolls back as one unit of work.
 *
 * Using set_config(..., true) (the third "is_local" argument) scopes each
 * setting to the current transaction only, so nothing can leak onto the
 * next request that happens to reuse this same pooled connection.
 *
 * context:
 *   { service: true }                          -> bypasses tenant RLS entirely
 *                                                  (signup, SCIM, admin, cross-tenant jobs)
 *   { userId, orgId }                           -> normal authenticated, org-scoped request
 *   { userId }                                  -> authenticated but not yet org-scoped
 *                                                  (e.g. "list my organizations")
 */
async function withTransaction(context, callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (context.service) {
      await client.query(`SELECT set_config('app.is_service_context', 'true', true)`);
    } else {
      await client.query(`SELECT set_config('app.is_service_context', 'false', true)`);
      if (context.userId) {
        await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [context.userId]);
      }
      if (context.orgId) {
        await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [context.orgId]);
      }
    }

    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Convenience wrapper for a single-statement read in a service context. */
async function serviceQuery(text, params) {
  return withTransaction({ service: true }, (client) => client.query(text, params));
}

module.exports = { withTransaction, serviceQuery };
