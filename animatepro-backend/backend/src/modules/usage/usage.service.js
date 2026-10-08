const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

// Fixed column maps (never built from client input) for the usage view.
const USED_COLUMN = { ai_generation: 'ai_generations_used', export_minutes: 'export_minutes_used', storage_mb: 'storage_mb_used' };
const LIMIT_COLUMN = { ai_generation: 'ai_generation_limit', export_minutes: 'export_minutes_limit', storage_mb: 'storage_limit_mb' };

/** Atomically adds `amount` (may be negative, for refunds) to the org's
 *  counter for its CURRENT billing period. The period timestamps are passed
 *  from the subscriptions row straight into app.increment_usage() inside ONE
 *  SQL statement. They must never round-trip through JavaScript: a JS Date
 *  keeps only milliseconds while timestamptz stores microseconds, so a
 *  round-tripped value would never equal subscriptions.current_period_start
 *  again and the usage view's join would silently miss the counter row. */
async function incrementUsage(client, orgId, metric, amount) {
  const { rows } = await client.query(
    `SELECT (u).* FROM (
       SELECT app.increment_usage(s.org_id, $2, s.current_period_start, s.current_period_end, $3) AS u
       FROM app.subscriptions s WHERE s.org_id = $1
     ) t`,
    [orgId, metric, amount]
  );
  return rows[0] || null;
}

/** Quota-checked reservation. Locks the org's subscription row (FOR UPDATE)
 *  so concurrent requests from the same org are serialized through the
 *  check-and-increment -- without the lock, N parallel requests could all
 *  read "used < limit" and collectively blow past the plan limit. Reserving
 *  up-front (and refunding on failure) closes that race. Runs inside the
 *  caller's transaction. */
async function reserveUsage(client, orgId, metric, amount, overLimitMessage) {
  const lock = await client.query(`SELECT 1 FROM app.subscriptions WHERE org_id = $1 FOR UPDATE`, [orgId]);
  if (lock.rows.length === 0) return; // no subscription -> nothing to meter
  const { rows } = await client.query(
    `SELECT ${USED_COLUMN[metric]} AS used, ${LIMIT_COLUMN[metric]} AS lim FROM app.v_organization_current_usage WHERE org_id = $1`,
    [orgId]
  );
  if (rows.length > 0 && rows[0].lim !== null && Number(rows[0].used) + amount > rows[0].lim) {
    throw new ApiError(429, overLimitMessage);
  }
  await incrementUsage(client, orgId, metric, amount);
}

/** Storage is MEASURED (sum of the org's live uploads), not incremented, so
 *  it self-corrects after deletes. Timestamps again stay inside SQL. */
async function syncStorageUsage(client, orgId) {
  await client.query(
    `INSERT INTO app.usage_counters (org_id, metric, period_start, period_end, used)
     SELECT s.org_id, 'storage_mb', s.current_period_start, s.current_period_end,
            COALESCE((SELECT SUM(file_size_bytes) FROM app.assets
                      WHERE org_id = s.org_id AND source = 'upload' AND deleted_at IS NULL), 0) / 1048576.0
     FROM app.subscriptions s WHERE s.org_id = $1
     ON CONFLICT (org_id, metric, period_start) DO UPDATE SET used = EXCLUDED.used`,
    [orgId]
  );
}

async function getCurrentUsage(userId, orgId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.v_organization_current_usage WHERE org_id = $1`, [orgId])
  );
  if (!rows[0]) return null;
  // pg returns NUMERIC as strings (to avoid precision loss); usage figures are
  // small, so expose real JSON numbers to API clients.
  const row = rows[0];
  for (const key of ['ai_generations_used', 'export_minutes_used', 'storage_mb_used']) row[key] = Number(row[key]);
  return row;
}

module.exports = { incrementUsage, reserveUsage, syncStorageUsage, getCurrentUsage };
