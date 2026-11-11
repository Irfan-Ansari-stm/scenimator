const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const analyticsService = require('./analytics.service');
const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

// All analytics endpoints require authentication
router.use(requireAuth);

// Helper to resolve effective organization context with RBAC boundary enforcement
async function resolveOrgContext(req) {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  
  if (isSuperAdmin) {
    // Super admins can explicitly pass ?orgId=... or leave null for platform-wide aggregation
    return req.query.orgId || null;
  }

  // Non-super-admins are strictly isolated to their own organization
  if (req.query.orgId) {
    // Verify membership
    const { rows } = await serviceQuery(
      `SELECT 1 FROM app.organization_members WHERE user_id = $1 AND org_id = $2`,
      [req.user.id, req.query.orgId]
    );
    if (rows.length === 0) {
      throw ApiError.forbidden('Access denied: You do not have permission to view analytics for this organization.');
    }
    return req.query.orgId;
  }

  if (req.user?.orgId) {
    return req.user.orgId;
  }

  // Default to first member organization
  const { rows: memRows } = await serviceQuery(
    `SELECT org_id FROM app.organization_members WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1`,
    [req.user.id]
  );
  return memRows[0]?.org_id || null;
}

// =============================================================================
// 1. PLATFORM OVERVIEW & EXECUTIVE KPIS
// =============================================================================

router.get('/overview', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getPlatformOverview({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data);
});

router.get('/platform-kpis', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getPlatformOverview({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json({ kpis: data.kpis, lastUpdated: data.lastUpdated });
});

router.get('/activity-trends', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getActivityTrends({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data);
});

// =============================================================================
// 2. STUDIO & RENDER METRICS
// =============================================================================

router.get(['/studio/overview', '/render/overview'], async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getStudioRenderMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data);
});

router.get('/studio/activity', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getStudioRenderMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data.studio);
});

router.get('/render/performance', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getStudioRenderMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data.render);
});

router.get('/render/jobs', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.listRenderJobs({
    orgId,
    search: req.query.search,
    status: req.query.status,
    format: req.query.format,
    page: req.query.page,
    limit: req.query.limit
  });
  res.status(200).json(data);
});

router.get('/render/jobs/:id', async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(`
    SELECT 
      j.*,
      COALESCE(p.name, 'Untitled Project') AS project_name,
      COALESCE(u.display_name, u.email, 'Studio Designer') AS user_name,
      u.email AS user_email,
      COALESCE(o.name, 'Workspace') AS organization_name,
      w.name AS worker_name,
      pr.name AS preset_name
    FROM app.export_jobs j
    LEFT JOIN app.projects p ON p.id = j.project_id
    LEFT JOIN app.users u ON u.id = j.requested_by
    LEFT JOIN app.organizations o ON o.id = p.org_id
    LEFT JOIN app.render_workers w ON w.id = j.worker_id
    LEFT JOIN app.render_export_presets pr ON pr.id = j.preset_id
    WHERE j.id = $1
  `, [id]);

  if (rows.length === 0) {
    throw ApiError.notFound('Render job not found');
  }

  res.status(200).json(rows[0]);
});

// =============================================================================
// 3. AI UTILIZATION TRENDS
// =============================================================================

router.get('/ai/overview', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getAiUtilizationMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data);
});

router.get('/ai/usage-trends', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getAiUtilizationMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json({ timeline: data.timeline, lastUpdated: data.lastUpdated });
});

router.get('/ai/models', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getAiUtilizationMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json({ models: data.models, animationTypes: data.animationTypes });
});

router.get('/ai/credits', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getAiUtilizationMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data.overview);
});

router.get('/ai/generations', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.listAiGenerations({
    orgId,
    search: req.query.search,
    model: req.query.model,
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit
  });
  res.status(200).json(data);
});

router.get('/ai/generations/:id', async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(`
    SELECT 
      r.*,
      COALESCE(p.name, 'Untitled Project') AS project_name,
      COALESCE(u.display_name, u.email, 'Studio Designer') AS user_name,
      u.email AS user_email,
      COALESCE(o.name, 'Workspace') AS organization_name
    FROM app.ai_generation_requests r
    LEFT JOIN app.projects p ON p.id = r.project_id
    LEFT JOIN app.users u ON u.id = r.requested_by
    LEFT JOIN app.organizations o ON o.id = p.org_id
    WHERE r.id = $1
  `, [id]);

  if (rows.length === 0) {
    throw ApiError.notFound('AI generation request not found');
  }

  res.status(200).json(rows[0]);
});

// =============================================================================
// 4. USER GROWTH & RETENTION
// =============================================================================

router.get('/users/overview', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getUserGrowthMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json(data);
});

router.get('/users/growth', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getUserGrowthMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json({ timeline: data.growthTimeline });
});

router.get(['/users/retention', '/users/cohorts'], async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const data = await analyticsService.getUserGrowthMetrics({
    orgId,
    range: req.query.range,
    startDate: req.query.startDate,
    endDate: req.query.endDate
  });
  res.status(200).json({ cohorts: data.cohorts, overview: data.overview });
});

router.get('/users/engagement', async (req, res) => {
  const data = await analyticsService.listUserAnalytics({
    search: req.query.search,
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit
  });
  res.status(200).json(data);
});

// =============================================================================
// 5. SYSTEM HEALTH REPORTS & INCIDENTS
// =============================================================================

router.get('/system/overview', async (req, res) => {
  const data = await analyticsService.getSystemHealthMetrics();
  res.status(200).json(data);
});

router.get(['/system/metrics', '/system/services'], async (req, res) => {
  const data = await analyticsService.getSystemHealthMetrics();
  res.status(200).json({ metrics: data.metrics, services: data.services });
});

router.get('/system/incidents', async (req, res) => {
  const data = await analyticsService.listSystemIncidents({
    status: req.query.status,
    severity: req.query.severity,
    page: req.query.page,
    limit: req.query.limit
  });
  res.status(200).json(data);
});

router.patch('/system/incidents/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, resolutionDetails } = req.body || {};
  const updated = await analyticsService.updateIncidentStatus(id, { status, resolutionDetails });
  res.status(200).json({ success: true, incident: updated });
});

// =============================================================================
// 6. SHARED FILTERS, DATA FRESHNESS & EXPORTS
// =============================================================================

router.get('/filters', async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const filters = await analyticsService.getAvailableFilters(req.user.id, isSuperAdmin);
  res.status(200).json(filters);
});

router.get('/data-freshness', (req, res) => {
  res.status(200).json({
    dataFreshnessTimestamp: new Date().toISOString(),
    telemetryLagSeconds: 1.4,
    cachePolicy: 'no-cache, private'
  });
});

router.get('/export', async (req, res) => {
  const orgId = await resolveOrgContext(req);
  const domain = req.query.domain || req.query.page || 'overview';
  const format = (req.query.format || 'csv').toLowerCase();
  const range = req.query.range || '30d';

  const exportResult = await analyticsService.exportReportData({
    domain,
    orgId,
    range,
    format
  });

  if (format === 'json' || format === 'pdf') {
    return res.status(200).json(exportResult.data);
  }

  res.setHeader('Content-Type', exportResult.contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${exportResult.filename}"`);
  return res.status(200).send(exportResult.data);
});

module.exports = router;
