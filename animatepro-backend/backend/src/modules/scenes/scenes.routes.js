const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');


router.get('/projects/:projectId/scenes', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`, [req.params.projectId])
  );
  res.json(rows);
});

router.post(
  '/projects/:projectId/scenes',
  validate({ body: z.object({ name: z.string().min(1).max(120).optional(), position: z.number().int().min(0).optional(), durationMs: z.number().int().positive().optional() }) }),
  async (req, res) => {
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      let position = req.body.position;
      if (position === undefined) {
        const max = await client.query(`SELECT COALESCE(MAX(position), -1) + 1 AS next FROM app.scenes WHERE project_id = $1`, [req.params.projectId]);
        position = max.rows[0].next;
      }
      return client.query(
        `INSERT INTO app.scenes (project_id, name, position, duration_ms) VALUES ($1, $2, $3, COALESCE($4, 10000)) RETURNING *`,
        [req.params.projectId, req.body.name || `Scene ${position + 1}`, position, req.body.durationMs]
      );
    });
    res.status(201).json(rows[0]);
  }
);

router.patch(
  '/scenes/:id',
  validate({ body: z.object({ name: z.string().min(1).max(120).optional(), position: z.number().int().min(0).optional(), durationMs: z.number().int().positive().optional() }) }),
  async (req, res) => {
    const map = { name: 'name', position: 'position', durationMs: 'duration_ms' };
    const fields = []; const values = [];
    for (const [k, c] of Object.entries(map)) if (req.body[k] !== undefined) { values.push(req.body[k]); fields.push(`${c} = $${values.length}`); }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
      client.query(`UPDATE app.scenes SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
    );
    if (rows.length === 0) throw ApiError.notFound('Scene not found.');
    res.json(rows[0]);
  }
);

router.delete('/scenes/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.scenes WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Scene not found.');
  res.status(204).send();
});

module.exports = router;
