const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { sanitizeUser } = require('../auth/auth.service');

const updateSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  avatarUrl: z.string().url().optional().nullable(),
});

router.patch('/me', requireAuth, validate({ body: updateSchema }), async (req, res) => {
  const fields = [];
  const values = [];
  if (req.body.displayName !== undefined) { values.push(req.body.displayName); fields.push(`display_name = $${values.length}`); }
  if (req.body.avatarUrl !== undefined) { values.push(req.body.avatarUrl); fields.push(`avatar_url = $${values.length}`); }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(req.user.id);

  const user = await withTransaction({ userId: req.user.id, service: true }, (client) =>
    client.query(`UPDATE app.users SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  res.status(200).json(sanitizeUser(user.rows[0]));
});

router.delete('/me', requireAuth, async (req, res) => {
  await serviceQuery(`UPDATE app.users SET deleted_at = now(), is_active = false WHERE id = $1`, [req.user.id]);
  res.status(204).send();
});

module.exports = router;
