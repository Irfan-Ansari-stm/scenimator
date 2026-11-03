const { serviceQuery } = require('../../db/context');
const logger = require('../../config/logger');

const NOTIF_TYPES = ['export_finished', 'ai_generation_ready', 'comment_mention', 'product_updates', 'weekly_usage_summary'];
// Transactional notifications default ON; marketing/digest default OFF.
// (An absent preference row means "use the default" -- see 008_seed_and_grants.sql.)
const DEFAULTS = { export_finished: true, ai_generation_ready: true, comment_mention: true, product_updates: false, weekly_usage_summary: false };

/** Creates an in-app notification for a user IF their preferences allow it.
 *  Runs as a service context because the caller is often a DIFFERENT user
 *  from the recipient (e.g. someone commenting on your project), which the
 *  notifications RLS policy (owner-only) would otherwise forbid. Best-effort:
 *  a notification failure must never fail the action that triggered it. */
async function notifyUser(userId, type, payload) {
  try {
    const pref = await serviceQuery(
      `SELECT is_enabled FROM app.notification_preferences WHERE user_id = $1 AND notification_type = $2`,
      [userId, type]
    );
    const enabled = pref.rows.length ? pref.rows[0].is_enabled : DEFAULTS[type];
    if (!enabled) return null;
    const { rows } = await serviceQuery(
      `INSERT INTO app.notifications (user_id, notification_type, payload) VALUES ($1, $2, $3) RETURNING *`,
      [userId, type, JSON.stringify(payload || {})]
    );
    return rows[0];
  } catch (err) {
    logger.warn('Failed to create notification', { userId, type, error: err.message });
    return null;
  }
}

module.exports = { notifyUser, NOTIF_TYPES, DEFAULTS };
