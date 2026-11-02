const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

const orgGuard = [requireAuth, requireOrgContext];

const EFFECT_TYPES = [
  'filter', 'color_grade', 'adjust', 'shadow', 'glow', 'outer_glow',
  'inner_shadow', 'outline', 'stroke', 'pixelate', 'noise', 'vignette',
  'duotone', 'background_blur', 'blur', 'motion_blur', 'bloom',
  'transition', 'compositing'
];

const createSchema = z.object({
  effectType: z.enum(EFFECT_TYPES),
  isEnabled: z.boolean().optional(),
  params: z.record(z.string(), z.any()).optional(),
});

const projectEffectSchema = z.object({
  objectId: z.string().uuid().optional(),
  sceneId: z.string().uuid().optional(),
  effectType: z.enum(EFFECT_TYPES),
  isEnabled: z.boolean().optional(),
  params: z.record(z.string(), z.any()).optional(),
}).refine((data) => (data.objectId && !data.sceneId) || (!data.objectId && data.sceneId), {
  message: 'Either objectId or sceneId must be provided, but not both.',
});

// ------------------------------------------------------------------ Preset Catalogs
// GET /api/effects/presets
router.get(['/presets', '/effects/presets'], async (req, res) => {
  const { type, category, search } = req.query;
  const conditions = [];
  const values = [];

  if (type) {
    values.push(type);
    conditions.push(`preset_type = $${values.length}`);
  }
  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length})`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await serviceQuery(
    `SELECT * FROM app.effect_presets ${whereClause} ORDER BY preset_type ASC, sort_order ASC`,
    values
  );
  res.json(rows);
});

// GET /api/effects/filters
router.get(['/filters', '/effects/filters'], async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.effect_presets WHERE preset_type = 'filter' ORDER BY sort_order ASC`
  );
  res.json(rows);
});

// GET /api/effects/color-grading
router.get(['/color-grading', '/effects/color-grading'], async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.effect_presets WHERE preset_type = 'color_grade' ORDER BY sort_order ASC`
  );
  res.json(rows);
});

// GET /api/effects/visual
router.get(['/visual', '/effects/visual'], async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.effect_presets WHERE preset_type = 'visual' ORDER BY sort_order ASC`
  );
  res.json(rows);
});

// ------------------------------------------------------------------ Object & Scene Targets
// GET /api/objects/:objectId/effects
router.get('/objects/:objectId/effects', orgGuard, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.effect_configs WHERE object_id = $1 ORDER BY created_at ASC`, [req.params.objectId])
  );
  res.json(rows);
});

// POST /api/objects/:objectId/effects
router.post('/objects/:objectId/effects', orgGuard, validate({ body: createSchema }), async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `INSERT INTO app.effect_configs (object_id, effect_type, is_enabled, params) VALUES ($1, $2, COALESCE($3, true), COALESCE($4, '{}'::jsonb)) RETURNING *`,
      [req.params.objectId, req.body.effectType, req.body.isEnabled, req.body.params ? JSON.stringify(req.body.params) : null]
    )
  );
  res.status(201).json(rows[0]);
});

// GET /api/scenes/:sceneId/effects
router.get('/scenes/:sceneId/effects', orgGuard, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.effect_configs WHERE scene_id = $1 ORDER BY created_at ASC`, [req.params.sceneId])
  );
  res.json(rows);
});

// POST /api/scenes/:sceneId/effects
router.post('/scenes/:sceneId/effects', orgGuard, validate({ body: createSchema }), async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `INSERT INTO app.effect_configs (scene_id, effect_type, is_enabled, params) VALUES ($1, $2, COALESCE($3, true), COALESCE($4, '{}'::jsonb)) RETURNING *`,
      [req.params.sceneId, req.body.effectType, req.body.isEnabled, req.body.params ? JSON.stringify(req.body.params) : null]
    )
  );
  res.status(201).json(rows[0]);
});

// ------------------------------------------------------------------ Project-Level Effect Endpoints
// GET /api/projects/:projectId/effects
router.get('/projects/:projectId/effects', orgGuard, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `SELECT DISTINCT ec.*
       FROM app.effect_configs ec
       LEFT JOIN app.objects o ON o.id = ec.object_id
       LEFT JOIN app.scenes sc ON sc.id = ec.scene_id OR sc.id = o.scene_id
       WHERE sc.project_id = $1
       ORDER BY ec.created_at ASC`,
      [req.params.projectId]
    )
  );
  res.json(rows);
});

// POST /api/projects/:projectId/effects
router.post('/projects/:projectId/effects', orgGuard, validate({ body: projectEffectSchema }), async (req, res) => {
  const { objectId, sceneId, effectType, isEnabled, params } = req.body;
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
    // Validate target belongs to the project
    if (objectId) {
      const objCheck = await client.query(
        `SELECT 1 FROM app.objects o JOIN app.scenes sc ON sc.id = o.scene_id WHERE o.id = $1 AND sc.project_id = $2`,
        [objectId, req.params.projectId]
      );
      if (objCheck.rowCount === 0) throw ApiError.notFound('Target object does not belong to this project.');
    } else {
      const sceneCheck = await client.query(
        `SELECT 1 FROM app.scenes WHERE id = $1 AND project_id = $2`,
        [sceneId, req.params.projectId]
      );
      if (sceneCheck.rowCount === 0) throw ApiError.notFound('Target scene does not belong to this project.');
    }

    return client.query(
      `INSERT INTO app.effect_configs (object_id, scene_id, effect_type, is_enabled, params)
       VALUES ($1, $2, $3, COALESCE($4, true), COALESCE($5, '{}'::jsonb))
       RETURNING *`,
      [objectId || null, sceneId || null, effectType, isEnabled, params ? JSON.stringify(params) : null]
    );
  });
  res.status(201).json(rows[0]);
});

// PATCH /api/projects/:projectId/effects/:effectId
router.patch(
  '/projects/:projectId/effects/:effectId',
  orgGuard,
  validate({ body: z.object({ isEnabled: z.boolean().optional(), params: z.record(z.string(), z.any()).optional() }) }),
  async (req, res) => {
    const fields = [];
    const values = [];
    if (req.body.isEnabled !== undefined) {
      values.push(req.body.isEnabled);
      fields.push(`is_enabled = $${values.length}`);
    }
    if (req.body.params !== undefined) {
      values.push(JSON.stringify(req.body.params));
      fields.push(`params = $${values.length}`);
    }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');

    values.push(req.params.effectId);
    values.push(req.params.projectId);

    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(
        `UPDATE app.effect_configs ec
         SET ${fields.join(', ')}
         WHERE ec.id = $${values.length - 1}
           AND EXISTS (
             SELECT 1 FROM app.scenes sc
             LEFT JOIN app.objects o ON o.scene_id = sc.id
             WHERE sc.project_id = $${values.length}
               AND (sc.id = ec.scene_id OR o.id = ec.object_id)
           )
         RETURNING *`,
        values
      )
    );
    if (rows.length === 0) throw ApiError.notFound('Effect not found in this project.');
    res.json(rows[0]);
  }
);

// DELETE /api/projects/:projectId/effects/:effectId
router.delete('/projects/:projectId/effects/:effectId', orgGuard, async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `DELETE FROM app.effect_configs ec
       WHERE ec.id = $1
         AND EXISTS (
           SELECT 1 FROM app.scenes sc
           LEFT JOIN app.objects o ON o.scene_id = sc.id
           WHERE sc.project_id = $2
             AND (sc.id = ec.scene_id OR o.id = ec.object_id)
         )`,
      [req.params.effectId, req.params.projectId]
    )
  );
  if (rowCount === 0) throw ApiError.notFound('Effect not found in this project.');
  res.status(204).send();
});

// ------------------------------------------------------------------ Generic Effect CRUD
// GET /api/effects/:id
router.get(['/:id', '/effects/:id'], orgGuard, async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.effect_configs WHERE id = $1`, [req.params.id])
  );
  if (rows.length === 0) throw ApiError.notFound('Effect not found.');
  res.json(rows[0]);
});

// PATCH /api/effects/:id
router.patch(
  ['/:id', '/effects/:id'],
  orgGuard,
  validate({ body: z.object({ isEnabled: z.boolean().optional(), params: z.record(z.string(), z.any()).optional() }) }),
  async (req, res) => {
    const fields = [];
    const values = [];
    if (req.body.isEnabled !== undefined) {
      values.push(req.body.isEnabled);
      fields.push(`is_enabled = $${values.length}`);
    }
    if (req.body.params !== undefined) {
      values.push(JSON.stringify(req.body.params));
      fields.push(`params = $${values.length}`);
    }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(`UPDATE app.effect_configs SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
    );
    if (rows.length === 0) throw ApiError.notFound('Effect not found.');
    res.json(rows[0]);
  }
);

// DELETE /api/effects/:id
router.delete(['/:id', '/effects/:id'], orgGuard, async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.effect_configs WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Effect not found.');
  res.status(204).send();
});

module.exports = router;
