const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');


const PROPERTIES = [
  'position_x', 'position_y', 'scale_x', 'scale_y', 'rotation_deg', 'opacity', 'width', 'height', 'fill_color',
  'stroke_color', 'stroke_width', 'transform_origin',
  'effect_blur', 'effect_glow', 'effect_brightness', 'effect_contrast', 'effect_saturation', 'effect_hue', 'effect_shadow',
  'camera_zoom', 'camera_x', 'camera_y', 'camera_rot', 'audio_volume',
];
const EASINGS = ['linear', 'ease_in', 'ease_out', 'ease_in_out', 'bounce', 'elastic', 'custom', 'hold', 'step'];

// ------------------------------------------------------------------ tracks
router.get('/objects/:objectId/tracks', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.animation_tracks WHERE object_id = $1 ORDER BY created_at ASC`, [req.params.objectId])
  );
  res.json(rows);
});

router.post(
  '/objects/:objectId/tracks',
  validate({
    body: z.object({
      property: z.enum(PROPERTIES),
      loopMode: z.enum(['none', 'loop', 'ping_pong']).optional(),
      playbackSpeed: z.number().positive().optional(),
    }),
  }),
  async (req, res) => {
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(
        `INSERT INTO app.animation_tracks (object_id, property, loop_mode, playback_speed, source)
         VALUES ($1, $2, COALESCE($3, 'none'), COALESCE($4, 1.0), 'manual') RETURNING *`,
        [req.params.objectId, req.body.property, req.body.loopMode || 'none', req.body.playbackSpeed ?? 1.0]
      )
    );
    res.status(201).json(rows[0]);
  }
);

router.patch(
  '/tracks/:id',
  validate({ body: z.object({ loopMode: z.enum(['none', 'loop', 'ping_pong']).optional(), playbackSpeed: z.number().positive().optional() }) }),
  async (req, res) => {
    const fields = []; const values = [];
    if (req.body.loopMode !== undefined) { values.push(req.body.loopMode); fields.push(`loop_mode = $${values.length}`); }
    if (req.body.playbackSpeed !== undefined) { values.push(req.body.playbackSpeed); fields.push(`playback_speed = $${values.length}`); }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(`UPDATE app.animation_tracks SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
    );
    if (rows.length === 0) throw ApiError.notFound('Track not found.');
    res.json(rows[0]);
  }
);

router.delete('/tracks/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.animation_tracks WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Track not found.');
  res.status(204).send();
});

// --------------------------------------------------------------- keyframes
router.get('/tracks/:trackId/keyframes', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.keyframes WHERE track_id = $1 ORDER BY time_ms ASC`, [req.params.trackId])
  );
  res.json(rows);
});

const keyframeBaseSchema = z.object({
  timeMs: z.number().int().min(0),
  valueNumeric: z.number().optional(),
  valueExtra: z.record(z.string(), z.any()).optional(),
  easing: z.enum(EASINGS).optional(),
  customEasingCurve: z.array(z.number()).length(4).optional(),
});
const keyframeSchema = keyframeBaseSchema.refine((d) => d.valueNumeric !== undefined || d.valueExtra !== undefined, {
  message: 'Either valueNumeric or valueExtra must be provided.',
});

router.post('/tracks/:trackId/keyframes', validate({ body: keyframeSchema }), async (req, res) => {
  const { timeMs, valueNumeric, valueExtra, easing, customEasingCurve } = req.body;
  if (easing === 'custom' && !customEasingCurve) throw ApiError.badRequest('customEasingCurve is required when easing is "custom".');

  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `INSERT INTO app.keyframes (track_id, time_ms, value_numeric, value_extra, easing, custom_easing_curve)
       VALUES ($1, $2, $3, $4, COALESCE($5, 'ease_in_out'), $6)
       ON CONFLICT (track_id, time_ms) DO UPDATE SET
         value_numeric = EXCLUDED.value_numeric, value_extra = EXCLUDED.value_extra,
         easing = EXCLUDED.easing, custom_easing_curve = EXCLUDED.custom_easing_curve
       RETURNING *`,
      [req.params.trackId, timeMs, valueNumeric ?? null, valueExtra ? JSON.stringify(valueExtra) : null, easing, customEasingCurve || null]
    )
  );
  res.status(201).json(rows[0]);
});

router.patch('/keyframes/:id', validate({ body: keyframeBaseSchema.partial() }), async (req, res) => {
  const map = { timeMs: 'time_ms', valueNumeric: 'value_numeric', easing: 'easing', customEasingCurve: 'custom_easing_curve' };
  const fields = []; const values = [];
  for (const [k, c] of Object.entries(map)) if (req.body[k] !== undefined) { values.push(req.body[k]); fields.push(`${c} = $${values.length}`); }
  if (req.body.valueExtra !== undefined) { values.push(JSON.stringify(req.body.valueExtra)); fields.push(`value_extra = $${values.length}`); }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(req.params.id);
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`UPDATE app.keyframes SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('Keyframe not found.');
  res.json(rows[0]);
});

router.delete('/keyframes/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.keyframes WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Keyframe not found.');
  res.status(204).send();
});

module.exports = router;
