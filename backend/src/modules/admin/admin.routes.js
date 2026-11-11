const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const requireAdmin = require('../../middleware/requireAdmin');
const { serviceQuery } = require('../../db/context');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');
const { ALL_SECTIONS } = require('../dashboard/dashboard.routes');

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

router.get('/dashboard/stats', async (req, res) => {
  const [userStats, roleCount, permCount, orgs, projects, recentSignups] = await Promise.all([
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        count(*) FILTER (WHERE is_active = true)::int AS active,
        count(*) FILTER (WHERE is_active = false)::int AS inactive
      FROM app.users WHERE deleted_at IS NULL
    `),
    serviceQuery(`SELECT count(*)::int AS c FROM app.roles WHERE is_active = true`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.permissions`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.organizations WHERE deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.projects WHERE deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.users WHERE created_at >= now() - interval '7 days' AND deleted_at IS NULL`),
  ]);

  res.status(200).json({
    totalUsers: userStats.rows[0].total,
    activeUsers: userStats.rows[0].active,
    inactiveUsers: userStats.rows[0].inactive,
    totalRoles: roleCount.rows[0].c,
    totalPermissions: permCount.rows[0].c,
    totalOrganizations: orgs.rows[0].c,
    totalProjects: projects.rows[0].c,
    recentSignups: recentSignups.rows[0].c,
  });
});

router.get('/dashboard/activity', async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT al.id, al.action, al.target_type, al.target_id, al.metadata, al.created_at,
            u.email AS actor_email, u.display_name AS actor_name
     FROM app.audit_logs al
     LEFT JOIN app.users u ON u.id = al.actor_user_id
     ORDER BY al.created_at DESC
     LIMIT 20`
  );
  res.status(200).json(rows);
});

router.get('/dashboard/users', async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT u.id, u.email, u.display_name, u.is_active, u.created_at, u.last_login_at,
            COALESCE(json_agg(r.name) FILTER (WHERE r.name IS NOT NULL), '[]') AS roles
     FROM app.users u
     LEFT JOIN app.user_roles ur ON ur.user_id = u.id
     LEFT JOIN app.roles r ON r.id = ur.role_id
     WHERE u.deleted_at IS NULL
     GROUP BY u.id
     ORDER BY u.created_at DESC
     LIMIT 10`
  );
  res.status(200).json(rows);
});

router.get('/dashboard/roles', async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT r.id, r.name, r.slug, r.is_system,
            (SELECT count(*)::int FROM app.user_roles ur WHERE ur.role_id = r.id) AS user_count,
            (SELECT count(*)::int FROM app.role_permissions rp WHERE rp.role_id = r.id) AS permission_count
     FROM app.roles r
     WHERE r.is_active = true
     ORDER BY user_count DESC, r.name ASC`
  );
  res.status(200).json(rows);
});

router.get('/dashboard/security', async (req, res) => {
  const [activeSessions, failedLogins, mfaUsers, recentPwChanges] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS c FROM app.sessions WHERE revoked_at IS NULL AND expires_at > now()`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.audit_logs WHERE action = 'security.authorization_failed' AND created_at >= now() - interval '24 hours'`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.user_credentials WHERE mfa_enabled = true`),
    serviceQuery(`SELECT count(*)::int AS c FROM app.audit_logs WHERE action LIKE '%password%' AND created_at >= now() - interval '7 days'`),
  ]);

  res.status(200).json({
    activeSessions: activeSessions.rows[0].c,
    failedAuthAttempts24h: failedLogins.rows[0].c,
    mfaEnrolledUsers: mfaUsers.rows[0].c,
    recentPasswordEvents: recentPwChanges.rows[0].c,
  });
});

// ------------------------------------------------------------------ settings
router.get('/settings', async (req, res) => {
  const { rows } = await serviceQuery(`SELECT * FROM app.system_settings ORDER BY category, key`);
  res.status(200).json(rows);
});

router.patch(
  '/settings',
  validate({
    body: z.object({
      settings: z.array(
        z.object({
          key: z.string().min(1),
          value: z.any(),
        })
      ),
    }),
  }),
  async (req, res) => {
    for (const item of req.body.settings) {
      await serviceQuery(
        `UPDATE app.system_settings SET value = $1::jsonb, updated_by = $2, updated_at = now()
         WHERE key = $3`,
        [JSON.stringify(item.value), req.user.id, item.key]
      );
    }

    await logAction({
      actorUserId: req.user.id,
      actorIsAdmin: true,
      action: 'settings.updated',
      targetType: 'system_settings',
      metadata: { updatedKeys: req.body.settings.map((s) => s.key) },
    });

    const { rows } = await serviceQuery(`SELECT * FROM app.system_settings ORDER BY category, key`);
    res.status(200).json(rows);
  }
);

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

// --------------------------------------------------- dynamic dashboard access
router.get('/dashboard-access/:roleId', async (req, res) => {
  const { roleId } = req.params;
  const roleRes = await serviceQuery(`SELECT id, name, slug, description, is_system FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');

  const role = roleRes.rows[0];
  const { rows: configRows } = await serviceQuery(
    `SELECT section_key, is_enabled, allowed_pages FROM app.role_dashboard_config WHERE role_id = $1`,
    [roleId]
  );

  const configMap = new Map();
  for (const c of configRows) {
    configMap.set(c.section_key, {
      isEnabled: c.is_enabled,
      allowedPages: Array.isArray(c.allowed_pages) ? c.allowed_pages : [],
    });
  }

  // Merge with ALL_SECTIONS
  const sections = ALL_SECTIONS.map((sec) => {
    const existing = configMap.get(sec.key);
    return {
      key: sec.key,
      label: sec.label,
      icon: sec.icon,
      isEnabled: existing !== undefined ? existing.isEnabled : true,
      allowedPages: existing !== undefined ? existing.allowedPages : sec.pages.map((p) => p.id),
      allPages: sec.pages,
    };
  });

  res.json({
    role,
    sections,
  });
});

router.put(
  '/dashboard-access/:roleId',
  validate({
    body: z.object({
      sections: z.array(
        z.object({
          key: z.string().min(1),
          isEnabled: z.boolean(),
          allowedPages: z.array(z.string()).default([]),
        })
      ),
    }),
  }),
  async (req, res) => {
    const { roleId } = req.params;
    const roleRes = await serviceQuery(`SELECT id, name, slug, is_system FROM app.roles WHERE id = $1`, [roleId]);
    if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
    const role = roleRes.rows[0];

    // Anti-lockout: Prevent disabling core admin access for super_admin
    if (role.slug === 'super_admin') {
      const systemSec = req.body.sections.find((s) => s.key === 'system');
      const rolesSec = req.body.sections.find((s) => s.key === 'roles');
      if (systemSec && !systemSec.isEnabled) {
        throw ApiError.badRequest('Cannot disable system administration access for the Super Admin role.');
      }
      if (rolesSec && !rolesSec.isEnabled) {
        throw ApiError.badRequest('Cannot disable role & permission management for the Super Admin role.');
      }
    }

    // Persist sections to app.role_dashboard_config
    for (const sec of req.body.sections) {
      await serviceQuery(
        `INSERT INTO app.role_dashboard_config (role_id, section_key, is_enabled, allowed_pages, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (role_id, section_key) DO UPDATE
         SET is_enabled = EXCLUDED.is_enabled, allowed_pages = EXCLUDED.allowed_pages, updated_at = now()`,
        [roleId, sec.key, sec.isEnabled, JSON.stringify(sec.allowedPages)]
      );
    }

    await logAction({
      actorUserId: req.user.id,
      actorIsAdmin: true,
      action: 'rbac.dashboard_access_updated',
      targetType: 'role',
      targetId: roleId,
      metadata: {
        roleSlug: role.slug,
        configuredSections: req.body.sections.map((s) => ({ key: s.key, enabled: s.isEnabled })),
      },
    });

    res.json({ success: true, message: `Dashboard access successfully updated for role '${role.name}'.` });
  }
);

// ------------------------------------------------------------- system health
router.get('/system/health', async (req, res) => {
  const [dbStats, assetStats, jobStats, modStats] = await Promise.all([
    serviceQuery(`
      SELECT 
        pg_database_size(current_database()) AS db_bytes,
        version() AS pg_version,
        (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database())::int AS active_connections
    `),
    serviceQuery(`
      SELECT 
        count(*)::int AS total_assets,
        COALESCE(sum(file_size_bytes), 0)::bigint AS total_asset_bytes
      FROM app.assets
    `),
    serviceQuery(`
      SELECT 
        count(*) FILTER (WHERE status IN ('queued', 'processing'))::int AS pending_jobs,
        count(*) FILTER (WHERE status = 'succeeded')::int AS succeeded_jobs,
        count(*) FILTER (WHERE status = 'failed')::int AS failed_jobs
      FROM app.export_jobs
    `),
    serviceQuery(`
      SELECT count(*)::int AS pending_flags FROM app.moderation_flags WHERE status = 'pending'
    `),
  ]);

  const mem = process.memoryUsage();
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    nodeVersion: process.version,
    memory: {
      rssBytes: mem.rss,
      heapUsedBytes: mem.heapUsed,
      heapTotalBytes: mem.heapTotal,
    },
    database: {
      status: 'connected',
      activeConnections: dbStats.rows[0].active_connections,
      sizeBytes: parseInt(dbStats.rows[0].db_bytes, 10),
      version: dbStats.rows[0].pg_version,
    },
    storage: {
      totalAssets: assetStats.rows[0].total_assets,
      totalBytes: parseInt(assetStats.rows[0].total_asset_bytes, 10),
    },
    backgroundJobs: {
      pending: jobStats.rows[0].pending_jobs,
      succeeded: jobStats.rows[0].succeeded_jobs,
      failed: jobStats.rows[0].failed_jobs,
    },
    moderation: {
      pendingReviews: modStats.rows[0].pending_flags,
    },
  });
});

// ---------------------------------------------------------- overview metrics
router.get('/overview-metrics', async (req, res) => {
  const [userCounts, orgCounts, projectCounts, assetCounts, exportCounts, subscriptionCounts] = await Promise.all([
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        count(*) FILTER (WHERE is_active = true)::int AS active,
        count(*) FILTER (WHERE is_active = false)::int AS suspended,
        count(*) FILTER (WHERE created_at >= date_trunc('month', now()))::int AS created_this_month
      FROM app.users WHERE deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        (SELECT count(DISTINCT org_id)::int FROM app.organization_members) AS active_workspaces
      FROM app.organizations WHERE deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        (SELECT count(*)::int FROM app.scenes) AS total_scenes,
        (SELECT count(*)::int FROM app.objects) AS total_objects
      FROM app.projects WHERE deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        COALESCE(sum(file_size_bytes), 0)::bigint AS total_bytes
      FROM app.assets
    `),
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        count(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
        count(*) FILTER (WHERE status = 'failed')::int AS failed
      FROM app.export_jobs
    `),
    serviceQuery(`
      SELECT p.key AS plan, count(s.id)::int AS subscriber_count
      FROM app.plans p
      LEFT JOIN app.subscriptions s ON s.plan_id = p.id AND s.status = 'active'
      GROUP BY p.key
    `),
  ]);

  res.json({
    users: userCounts.rows[0],
    organizations: orgCounts.rows[0],
    projects: projectCounts.rows[0],
    assets: assetCounts.rows[0],
    exports: exportCounts.rows[0],
    subscriptions: subscriptionCounts.rows,
  });
});

// System Administration Enterprise Subsystems
router.use('/system', require('../system/system.routes'));
router.use('/', require('../system/system.routes'));

module.exports = router;
