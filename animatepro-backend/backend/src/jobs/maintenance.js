const { withTransaction } = require('../db/context');
const logger = require('../config/logger');

// Arbitrary constant identifying this job in Postgres advisory locks.
const ADVISORY_LOCK_KEY = 727001;
const VERSIONS_TO_KEEP = 50;

/**
 * Housekeeping that nothing else in the system does:
 *  - renews subscriptions whose billing period has ended (otherwise usage
 *    counters would never reset), or ends ones flagged cancel_at_period_end
 *  - pre-creates upcoming audit_logs partitions (otherwise audit inserts start
 *    failing when the pre-created months run out)
 *  - purges expired/revoked sessions and spent verification tokens
 *  - prunes project_versions to the newest N per project
 *
 * Safe to run from several API instances at once: a transaction-level
 * advisory lock lets exactly one instance do the work per tick, and every
 * statement is idempotent anyway.
 */
async function runMaintenance() {
  return withTransaction({ service: true }, async (client) => {
    const lock = await client.query(`SELECT pg_try_advisory_xact_lock($1) AS got`, [ADVISORY_LOCK_KEY]);
    if (!lock.rows[0].got) return { skipped: true };

    const result = {};

    // 1. Billing-period rollover. Advance by whole 30-day periods until
    //    current_period_end is in the future (handles the server being down for a while).
    const renewed = await client.query(
      `UPDATE app.subscriptions
       SET current_period_start = current_period_end,
           current_period_end   = current_period_end + interval '30 days'
       WHERE status IN ('active', 'trialing') AND cancel_at_period_end = false AND current_period_end <= now()`
    );
    result.subscriptionsRenewed = renewed.rowCount;
    const canceled = await client.query(
      `UPDATE app.subscriptions SET status = 'canceled'
       WHERE cancel_at_period_end = true AND current_period_end <= now() AND status <> 'canceled'`
    );
    result.subscriptionsCanceled = canceled.rowCount;

    // 2. Audit-log partitions for the current month and the next three.
    for (let i = 0; i <= 3; i++) {
      await client.query(`SELECT app.create_audit_log_partition((date_trunc('month', now()) + ($1 || ' months')::interval)::date)`, [String(i)]);
    }

    // 3. Expired / spent credentials.
    const sessions = await client.query(
      `DELETE FROM app.sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'`
    );
    const tokens = await client.query(
      `DELETE FROM app.verification_tokens WHERE expires_at < now() - interval '1 day' OR consumed_at < now() - interval '1 day'`
    );
    result.sessionsPurged = sessions.rowCount;
    result.tokensPurged = tokens.rowCount;

    // 4. Version-history pruning (keep the newest N snapshots per project).
    const pruned = await client.query(
      `DELETE FROM app.project_versions v USING (
         SELECT id, row_number() OVER (PARTITION BY project_id ORDER BY created_at DESC) AS rn FROM app.project_versions
       ) ranked
       WHERE v.id = ranked.id AND ranked.rn > $1`,
      [VERSIONS_TO_KEEP]
    );
    result.versionsPruned = pruned.rowCount;

    return result;
  });
}

let timer = null;
function startMaintenanceScheduler(intervalMs = 60 * 60 * 1000) {
  const tick = () =>
    runMaintenance()
      .then((r) => logger.info('Maintenance tick complete', r))
      .catch((err) => logger.error('Maintenance tick failed', { error: err.message }));
  tick();
  timer = setInterval(tick, intervalMs);
  timer.unref(); // never keep the process alive just for the scheduler
}
function stopMaintenanceScheduler() { if (timer) clearInterval(timer); }

module.exports = { runMaintenance, startMaintenanceScheduler, stopMaintenanceScheduler };
