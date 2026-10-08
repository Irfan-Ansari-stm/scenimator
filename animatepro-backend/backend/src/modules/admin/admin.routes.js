const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const requireAdmin = require('../../middleware/requireAdmin');
const { serviceQuery } = require('../../db/context');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

// Admin routes run entirely in a service context (see db/context.js) since
// they are explicitly cross-tenant by design; requireAdmin is the gate that
// replaces per-org RLS scoping for this surface.
router.use(requireAuth, requireAdmin);

// --------------------------------------------------------------- dashboard
router.get('/dashboard', async (req, res) => {
  const [users, orgs, projects, aiToday] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS c FROM app.users WHERE deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.organizations WHERE deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.projects WHERE deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.ai_generation_requests WHERE requested_at >= date_trunc('day', now())`),
  ]);
  const recentOrgs = await serviceQuery(
    `SELECT o.id, o.name, p.key AS plan, (SELECT count(*) FROM app.organization_members m WHERE m.org_id = o.id) AS member_count
     FROM app.organizations o LEFT JOIN app.subscriptions s ON s.org_id = o.id LEFT JOIN app.plans p ON p.id = s.plan_id
     WHERE o.deleted_at IS NULL ORDER BY o.created_at DESC LIMIT 10`
  );
  res.json({
    totalUsers: users.rows[0].c,
    totalOrganizations: orgs.rows[0].c,
    totalProjects: projects.rows[0].c,
    aiGenerationsToday: aiToday.rows[0].c,
    recentOrganizations: recentOrgs.rows,
  });
});

// -------------------------------------------------------------- moderation
router.get('/moderation', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const status = req.query.status || 'pending';
  const { rows } = await serviceQuery(
    `SELECT * FROM app.moderation_flags WHERE status = $1 ORDER BY created_at ASC LIMIT $2 OFFSET $3`,
    [status, limit, offset]
  );
  res.json(rows);
});

router.post(
  '/moderation',
  validate({ body: z.object({ targetType: z.enum(['asset', 'template']), targetId: z.string().uuid(), reason: z.string().min(1).max(500), orgId: z.string().uuid().optional() }) }),
  async (req, res) => {
    const { rows } = await serviceQuery(
      `INSERT INTO app.moderation_flags (target_type, target_id, org_id, reason, flagged_by, reported_by_user_id)
       VALUES ($1, $2, $3, $4, 'user_report', $5) RETURNING *`,
      [req.body.targetType, req.body.targetId, req.body.orgId || null, req.body.reason, req.user.id]
    );
    res.status(201).json(rows[0]);
  }
);

router.patch(
  '/moderation/:id',
  validate({ body: z.object({ status: z.enum(['approved', 'rejected']), reviewNotes: z.string().max(1000).optional() }) }),
  async (req, res) => {
    const { rows } = await serviceQuery(
      `UPDATE app.moderation_flags SET status = $1, reviewed_by = $2, reviewed_at = now(), review_notes = $3 WHERE id = $4 RETURNING *`,
      [req.body.status, req.user.id, req.body.reviewNotes || null, req.params.id]
    );
    if (rows.length === 0) throw ApiError.notFound('Moderation flag not found.');
    await logAction({ orgId: rows[0].org_id, actorUserId: req.user.id, actorIsAdmin: true, action: `moderation.${req.body.status}`, targetType: rows[0].target_type, targetId: rows[0].target_id, metadata: { reviewNotes: req.body.reviewNotes } });
    res.json(rows[0]);
  }
);

// ------------------------------------------------------------ feature flags
router.get('/feature-flags', async (req, res) => {
  const { rows } = await serviceQuery(`SELECT * FROM app.feature_flags ORDER BY key ASC, environment ASC`);
  res.json(rows);
});

router.post(
  '/feature-flags',
  validate({
    body: z.object({
      key: z.string().min(1).max(100),
      description: z.string().max(500).optional(),
      environment: z.enum(['development', 'staging', 'production']),
      isEnabled: z.boolean().optional(),
      rolloutPercentage: z.number().int().min(0).max(100).optional(),
    }),
  }),
  async (req, res) => {
    const { rows } = await serviceQuery(
      `INSERT INTO app.feature_flags (key, description, environment, is_enabled, rollout_percentage, created_by)
       VALUES ($1, $2, $3, COALESCE($4, false), COALESCE($5, 0), $6)
       ON CONFLICT (key, environment) DO UPDATE SET description = EXCLUDED.description, is_enabled = EXCLUDED.is_enabled, rollout_percentage = EXCLUDED.rollout_percentage
       RETURNING *`,
      [req.body.key, req.body.description || null, req.body.environment, req.body.isEnabled, req.body.rolloutPercentage, req.user.id]
    );
    res.status(201).json(rows[0]);
  }
);

router.patch(
  '/feature-flags/:id',
  validate({ body: z.object({ isEnabled: z.boolean().optional(), rolloutPercentage: z.number().int().min(0).max(100).optional(), orgAllowList: z.array(z.string().uuid()).optional() }) }),
  async (req, res) => {
    const fields = []; const values = [];
    if (req.body.isEnabled !== undefined) { values.push(req.body.isEnabled); fields.push(`is_enabled = $${values.length}`); }
    if (req.body.rolloutPercentage !== undefined) { values.push(req.body.rolloutPercentage); fields.push(`rollout_percentage = $${values.length}`); }
    if (req.body.orgAllowList !== undefined) { values.push(req.body.orgAllowList); fields.push(`org_allow_list = $${values.length}`); }
    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(req.params.id);
    const { rows } = await serviceQuery(`UPDATE app.feature_flags SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values);
    if (rows.length === 0) throw ApiError.notFound('Feature flag not found.');
    res.json(rows[0]);
  }
);

router.delete('/feature-flags/:id', async (req, res) => {
  const { rowCount } = await serviceQuery(`DELETE FROM app.feature_flags WHERE id = $1`, [req.params.id]);
  if (rowCount === 0) throw ApiError.notFound('Feature flag not found.');
  res.status(204).send();
});

// ----------------------------------------------------------------- audit log
router.get('/audit-logs', async (req, res) => {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 });
  const conditions = [];
  const values = [];
  if (req.query.orgId) { values.push(req.query.orgId); conditions.push(`org_id = $${values.length}`); }
  if (req.query.action) { values.push(req.query.action); conditions.push(`action = $${values.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  values.push(limit, offset);
  const { rows } = await serviceQuery(
    `SELECT * FROM app.audit_logs ${where} ORDER BY created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  res.json(rows);
});

module.exports = router;
