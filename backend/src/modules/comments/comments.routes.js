const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { notifyUser } = require('../notifications/notifications.service');


router.get('/projects/:projectId/comments', async (req, res) => {
  const includeResolved = req.query.includeResolved === 'true';
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `SELECT c.*, u.display_name AS author_name FROM app.comments c JOIN app.users u ON u.id = c.author_id
       WHERE c.project_id = $1 ${includeResolved ? '' : 'AND c.resolved_at IS NULL'}
       ORDER BY c.created_at DESC`,
      [req.params.projectId]
    )
  );
  res.json(rows);
});

router.post(
  '/projects/:projectId/comments',
  validate({ body: z.object({ body: z.string().min(1).max(2000), objectId: z.string().uuid().optional(), timeMs: z.number().int().min(0).optional() }) }),
  async (req, res) => {
    const { comment, ownerId } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      const project = await client.query(`SELECT owner_id FROM app.projects WHERE id = $1 AND deleted_at IS NULL`, [req.params.projectId]);
      if (project.rows.length === 0) throw ApiError.notFound('Project not found.');
      const inserted = await client.query(
        `INSERT INTO app.comments (project_id, object_id, time_ms, author_id, body) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [req.params.projectId, req.body.objectId || null, req.body.timeMs ?? null, req.user.id, req.body.body]
      );
      return { comment: inserted.rows[0], ownerId: project.rows[0].owner_id };
    });
    if (ownerId !== req.user.id) {
      await notifyUser(ownerId, 'comment_mention', { projectId: req.params.projectId, commentId: comment.id, authorId: req.user.id });
    }
    const rows = [comment];
    res.status(201).json(rows[0]);
  }
);

router.patch('/comments/:id/resolve', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`UPDATE app.comments SET resolved_at = now(), resolved_by = $1 WHERE id = $2 RETURNING *`, [req.user.id, req.params.id])
  );
  if (rows.length === 0) throw ApiError.notFound('Comment not found.');
  res.json(rows[0]);
});

router.delete('/comments/:id', async (req, res) => {
  const { rowCount } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`DELETE FROM app.comments WHERE id = $1`, [req.params.id])
  );
  if (rowCount === 0) throw ApiError.notFound('Comment not found.');
  res.status(204).send();
});

module.exports = router;
