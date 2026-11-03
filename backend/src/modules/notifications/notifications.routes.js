const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { serviceQuery, withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');


const { NOTIF_TYPES, DEFAULTS } = require('./notifications.service');

router.get('/notifications', requireAuth, async (req, res) => {
  const unreadOnly = req.query.unreadOnly === 'true';
  const { rows } = await withTransaction({ userId: req.user.id }, (client) =>
    client.query(
      `SELECT * FROM app.notifications WHERE user_id = $1 ${unreadOnly ? 'AND read_at IS NULL' : ''} ORDER BY created_at DESC LIMIT 100`,
      [req.user.id]
    )
  );
  res.json(rows);
});

router.patch('/notifications/:id/read', requireAuth, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id }, (client) =>
    client.query(`UPDATE app.notifications SET read_at = now() WHERE id = $1 AND user_id = $2 RETURNING *`, [req.params.id, req.user.id])
  );
  if (rows.length === 0) throw ApiError.notFound('Notification not found.');
  res.json(rows[0]);
});

router.get('/notification-preferences', requireAuth, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id }, (client) =>
    client.query(`SELECT * FROM app.notification_preferences WHERE user_id = $1`, [req.user.id])
  );
  // Fill in defaults for any type without an explicit row (transactional = on, marketing/digest = off).
  const explicit = new Map(rows.map((r) => [r.notification_type, r.is_enabled]));
  res.json(NOTIF_TYPES.map((type) => ({ notificationType: type, isEnabled: explicit.has(type) ? explicit.get(type) : DEFAULTS[type] })));
});

router.patch(
  '/notification-preferences/:type',
  requireAuth,
  validate({ body: z.object({ isEnabled: z.boolean() }) }),
  async (req, res) => {
    if (!NOTIF_TYPES.includes(req.params.type)) throw ApiError.badRequest('Unknown notification type.');
    const { rows } = await withTransaction({ userId: req.user.id }, (client) =>
      client.query(
        `INSERT INTO app.notification_preferences (user_id, notification_type, is_enabled) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, notification_type) DO UPDATE SET is_enabled = EXCLUDED.is_enabled RETURNING *`,
        [req.user.id, req.params.type, req.body.isEnabled]
      )
    );
    res.json(rows[0]);
  }
);

module.exports = router;
