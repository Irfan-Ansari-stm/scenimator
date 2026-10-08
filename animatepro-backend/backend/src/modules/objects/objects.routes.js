const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');


const objectShape = {
  parentObjectId: z.string().uuid().nullable().optional(),
  assetId: z.string().uuid().nullable().optional(),
  objectType: z.enum(['shape', 'image', 'text', 'character_part', 'camera', 'audio', 'group']),
  name: z.string().min(1).max(120).optional(),
  zIndex: z.number().int().optional(),
  isVisible: z.boolean().optional(),
  isLocked: z.boolean().optional(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
  width: z.number().min(0).optional(),
  height: z.number().min(0).optional(),
  rotationDeg: z.number().optional(),
  scaleX: z.number().optional(),
  scaleY: z.number().optional(),
  opacity: z.number().min(0).max(1).optional(),
  fillColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  strokeColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  strokeWidth: z.number().min(0).optional(),
  properties: z.record(z.string(), z.any()).optional(),
};
const createSchema = z.object(objectShape);
const updateSchema = z.object(objectShape).partial().omit({ objectType: true }).extend({ objectType: z.enum(['shape', 'image', 'text', 'character_part', 'camera', 'audio', 'group']).optional() });

const COLUMN_MAP = {
  parentObjectId: 'parent_object_id', assetId: 'asset_id', objectType: 'object_type', name: 'name',
  zIndex: 'z_index', isVisible: 'is_visible', isLocked: 'is_locked', positionX: 'position_x', positionY: 'position_y',
  width: 'width', height: 'height', rotationDeg: 'rotation_deg', scaleX: 'scale_x', scaleY: 'scale_y', opacity: 'opacity',
  fillColor: 'fill_color', strokeColor: 'stroke_color', strokeWidth: 'stroke_width', properties: 'properties',
};

router.get('/scenes/:sceneId/objects', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.objects WHERE scene_id = $1 ORDER BY z_index ASC, created_at ASC`, [req.params.sceneId])
  );
  res.json(rows);
});

router.post('/scenes/:sceneId/objects', validate({ body: createSchema }), async (req, res) => {
  const data = req.body;
  const columns = ['scene_id', 'object_type'];
  const values = [req.params.sceneId, data.objectType];
  for (const [key, column] of Object.entries(COLUMN_MAP)) {
    if (key === 'objectType') continue;
    if (data[key] !== undefined) {
      values.push(key === 'properties' ? JSON.stringify(data[key]) : data[key]);
      columns.push(column);
    }
  }
  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`INSERT INTO app.objects (${columns.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`, values)
  );
  res.status(201).json(rows[0]);
});

router.get('/objects/:id', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.objects WHERE id = $1`, [req.params.id])
  );
  if (rows.length === 0) throw ApiError.notFound('Object not found.');
  res.json(rows[0]);
});

// Every child object under a given parent (a character's rig parts).
router.get('/objects/:id/children', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.objects WHERE parent_object_id = $1 ORDER BY created_at ASC`, [req.params.id])
  );
  res.json(rows);
});

router.patch('/objects/:id', validate({ body: updateSchema }), async (req, res) => {
  const fields = []; const values = [];
  for (const [key, column] of Object.entries(COLUMN_MAP)) {
    if (req.body[key] !== undefined) {
      values.push(key === 'properties' ? JSON.stringify(req.body[key]) : req.body[key]);
      fields.push(`${column} = $${values.length}`);
    }
  }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(req.params.id);
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`UPDATE app.objects SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('Object not found.');
  res.json(rows[0]);
});

router.delete('/objects/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.objects WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Object not found.');
  res.status(204).send();
});

module.exports = router;
