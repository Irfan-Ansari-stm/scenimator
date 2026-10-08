const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');


const EFFECT_TYPES = ['filter', 'color_grade', 'shadow', 'glow', 'motion_blur', 'bloom', 'vignette', 'transition', 'compositing'];
const createSchema = z.object({
  effectType: z.enum(EFFECT_TYPES),
  isEnabled: z.boolean().optional(),
  params: z.record(z.string(), z.any()).optional(),
});

router.get('/objects/:objectId/effects', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.effect_configs WHERE object_id = $1 ORDER BY created_at ASC`, [req.params.objectId])
  );
  res.json(rows);
});
router.post('/objects/:objectId/effects', validate({ body: createSchema }), async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `INSERT INTO app.effect_configs (object_id, effect_type, is_enabled, params) VALUES ($1, $2, COALESCE($3, true), COALESCE($4, '{}'::jsonb)) RETURNING *`,
      [req.params.objectId, req.body.effectType, req.body.isEnabled, req.body.params ? JSON.stringify(req.body.params) : null]
    )
  );
  res.status(201).json(rows[0]);
});

router.get('/scenes/:sceneId/effects', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.effect_configs WHERE scene_id = $1 ORDER BY created_at ASC`, [req.params.sceneId])
  );
  res.json(rows);
});
router.post('/scenes/:sceneId/effects', validate({ body: createSchema }), async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `INSERT INTO app.effect_configs (scene_id, effect_type, is_enabled, params) VALUES ($1, $2, COALESCE($3, true), COALESCE($4, '{}'::jsonb)) RETURNING *`,
      [req.params.sceneId, req.body.effectType, req.body.isEnabled, req.body.params ? JSON.stringify(req.body.params) : null]
    )
  );
  res.status(201).json(rows[0]);
});

router.patch(
  '/effects/:id',
  validate({ body: z.object({ isEnabled: z.boolean().optional(), params: z.record(z.string(), z.any()).optional() }) }),
  async (req, res) => {
    const fields = []; const values = [];
    if (req.body.isEnabled !== undefined) { values.push(req.body.isEnabled); fields.push(`is_enabled = $${values.length}`); }
    if (req.body.params !== undefined) { values.push(JSON.stringify(req.body.params)); fields.push(`params = $${values.length}`); }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(`UPDATE app.effect_configs SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
    );
    if (rows.length === 0) throw ApiError.notFound('Effect not found.');
    res.json(rows[0]);
  }
);

router.delete('/effects/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.effect_configs WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Effect not found.');
  res.status(204).send();
});

module.exports = router;
