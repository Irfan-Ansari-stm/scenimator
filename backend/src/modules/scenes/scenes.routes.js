const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

// GET /projects/:projectId/scenes
router.get('/projects/:projectId/scenes', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`, [req.params.projectId])
  );
  res.json(rows);
});

// POST /projects/:projectId/scenes
router.post(
  '/projects/:projectId/scenes',
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      position: z.number().int().min(0).optional(),
      durationMs: z.number().int().positive().optional(),
      transitionType: z.string().optional(),
      transitionDurationMs: z.number().int().min(0).optional(),
      backgroundColor: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      let position = req.body.position;
      if (position === undefined) {
        const max = await client.query(
          `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM app.scenes WHERE project_id = $1`,
          [req.params.projectId]
        );
        position = max.rows[0].next;
      }
      return client.query(
        `INSERT INTO app.scenes (project_id, name, position, duration_ms, transition_type, transition_duration_ms, background_color)
         VALUES ($1, $2, $3, COALESCE($4, 10000), COALESCE($5, 'none'), COALESCE($6, 500), $7)
         RETURNING *`,
        [
          req.params.projectId,
          req.body.name || `Scene ${position + 1}`,
          position,
          req.body.durationMs,
          req.body.transitionType,
          req.body.transitionDurationMs,
          req.body.backgroundColor,
        ]
      );
    });
    res.status(201).json(rows[0]);
  }
);

// POST /scenes/:id/duplicate - Complete deep clone of a scene and all objects & keyframes
router.post('/scenes/:id/duplicate', async (req, res) => {
  const { id } = req.params;
  const clonedScene = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
    // 1. Source scene
    const srcRes = await client.query(`SELECT * FROM app.scenes WHERE id = $1`, [id]);
    if (!srcRes.rows.length) throw ApiError.notFound('Scene not found.');
    const src = srcRes.rows[0];

    // 2. Next position
    const posRes = await client.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM app.scenes WHERE project_id = $1`,
      [src.project_id]
    );
    const nextPos = posRes.rows[0].next;

    // 3. Insert new scene
    const newSceneRes = await client.query(
      `INSERT INTO app.scenes (project_id, name, position, duration_ms, transition_type, transition_duration_ms, background_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        src.project_id,
        `${src.name} (Copy)`,
        nextPos,
        src.duration_ms,
        src.transition_type || 'none',
        src.transition_duration_ms || 500,
        src.background_color || null,
      ]
    );
    const newScene = newSceneRes.rows[0];

    // 4. Clone all objects
    const objRes = await client.query(
      `SELECT * FROM app.objects WHERE scene_id = $1 ORDER BY z_index ASC`,
      [id]
    );

    const oldToNewObjId = new Map();

    for (const o of objRes.rows) {
      const insObj = await client.query(
        `INSERT INTO app.objects (
          scene_id, asset_id, object_type, name, z_index, is_visible, is_locked,
          position_x, position_y, width, height, rotation_deg, scale_x, scale_y,
          opacity, fill_color, stroke_color, stroke_width, properties, color_tag
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11, $12, $13, $14,
          $15, $16, $17, $18, $19, $20
        ) RETURNING id`,
        [
          newScene.id, o.asset_id, o.object_type, o.name, o.z_index, o.is_visible, o.is_locked,
          o.position_x, o.position_y, o.width, o.height, o.rotation_deg, o.scale_x, o.scale_y,
          o.opacity, o.fill_color, o.stroke_color, o.stroke_width, o.properties ? JSON.stringify(o.properties) : '{}', o.color_tag || 'none'
        ]
      );
      oldToNewObjId.set(o.id, insObj.rows[0].id);
    }

    // Connect parents
    for (const o of objRes.rows) {
      if (o.parent_object_id && oldToNewObjId.has(o.parent_object_id)) {
        const newChildId = oldToNewObjId.get(o.id);
        const newParentId = oldToNewObjId.get(o.parent_object_id);
        await client.query(`UPDATE app.objects SET parent_object_id = $1 WHERE id = $2`, [newParentId, newChildId]);
      }
    }

    // Clone tracks and keyframes
    for (const o of objRes.rows) {
      const newObjId = oldToNewObjId.get(o.id);
      const tracksRes = await client.query(`SELECT * FROM app.animation_tracks WHERE object_id = $1`, [o.id]);
      for (const t of tracksRes.rows) {
        const insTrack = await client.query(
          `INSERT INTO app.animation_tracks (object_id, property, loop_mode, playback_speed, source)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [newObjId, t.property, t.loop_mode, t.playback_speed, t.source]
        );
        const newTrackId = insTrack.rows[0].id;
        const kfsRes = await client.query(`SELECT * FROM app.keyframes WHERE track_id = $1`, [t.id]);
        for (const kf of kfsRes.rows) {
          await client.query(
            `INSERT INTO app.keyframes (track_id, time_ms, value_numeric, value_extra, easing, custom_easing_curve)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [newTrackId, kf.time_ms, kf.value_numeric, kf.value_extra ? JSON.stringify(kf.value_extra) : null, kf.easing, kf.custom_easing_curve]
          );
        }
      }
    }

    // Clone scene effects
    const effRes = await client.query(`SELECT * FROM app.effect_configs WHERE scene_id = $1`, [id]);
    for (const eff of effRes.rows) {
      await client.query(
        `INSERT INTO app.effect_configs (scene_id, effect_type, params, is_enabled) VALUES ($1, $2, $3, $4)`,
        [newScene.id, eff.effect_type, eff.params ? JSON.stringify(eff.params) : '{}', eff.is_enabled]
      );
    }

    return newScene;
  });

  res.status(201).json(clonedScene);
});

// PATCH /scenes/:id
router.patch(
  '/scenes/:id',
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      position: z.number().int().min(0).optional(),
      durationMs: z.number().int().positive().optional(),
      transitionType: z.string().optional(),
      transitionDurationMs: z.number().int().min(0).optional(),
      backgroundColor: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const map = {
      name: 'name',
      position: 'position',
      durationMs: 'duration_ms',
      transitionType: 'transition_type',
      transitionDurationMs: 'transition_duration_ms',
      backgroundColor: 'background_color',
    };
    const fields = [];
    const values = [];
    for (const [k, c] of Object.entries(map)) {
      if (req.body[k] !== undefined) {
        values.push(req.body[k]);
        fields.push(`${c} = $${values.length}`);
      }
    }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(`UPDATE app.scenes SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
    );
    if (rows.length === 0) throw ApiError.notFound('Scene not found.');
    res.json(rows[0]);
  }
);

// PUT /scenes/:id
router.put('/scenes/:id', async (req, res) => {
  const map = {
    name: 'name',
    position: 'position',
    durationMs: 'duration_ms',
    transitionType: 'transition_type',
    transitionDurationMs: 'transition_duration_ms',
    backgroundColor: 'background_color',
  };
  const fields = [];
  const values = [];
  for (const [k, c] of Object.entries(map)) {
    if (req.body[k] !== undefined) {
      values.push(req.body[k]);
      fields.push(`${c} = $${values.length}`);
    }
  }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(req.params.id);
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`UPDATE app.scenes SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('Scene not found.');
  res.json(rows[0]);
});

// DELETE /scenes/:id
router.delete('/scenes/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.scenes WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Scene not found.');
  res.status(204).send();
});

module.exports = router;
