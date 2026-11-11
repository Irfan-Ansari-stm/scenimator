const router = require('express').Router();
const { z } = require('zod');
const systemService = require('./system.service');
const { requireAuth } = require('../../middleware/auth');
const requireAdmin = require('../../middleware/requireAdmin');
const validate = require('../../middleware/validate');
const ApiError = require('../../utils/ApiError');

// Gate all system admin routes with requireAuth and requireAdmin
router.use(requireAuth, requireAdmin);

// =========================================================================
// 1. SYSTEM SETTINGS
// =========================================================================

// GET /api/admin/system/settings
router.get('/settings', async (req, res) => {
  const result = await systemService.getSettings();
  res.status(200).json(result);
});

// PUT /api/admin/system/settings (and PATCH)
const updateSettingsSchema = z.object({
  settings: z.array(
    z.object({
      key: z.string().min(1),
      value: z.any(),
      category: z.string().optional(),
      description: z.string().optional()
    })
  )
});

router.put('/settings', validate({ body: updateSettingsSchema }), async (req, res) => {
  const result = await systemService.updateSettings(req.body.settings, req.user.id);
  res.status(200).json(result);
});

router.patch('/settings', validate({ body: updateSettingsSchema }), async (req, res) => {
  const result = await systemService.updateSettings(req.body.settings, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/system/settings/reset
router.post('/settings/reset', async (req, res) => {
  const result = await systemService.resetSettings(req.user.id);
  res.status(200).json(result);
});

// =========================================================================
// 2. FEATURE FLAGS
// =========================================================================

// GET /api/admin/feature-flags
router.get('/feature-flags', async (req, res) => {
  const result = await systemService.listFeatureFlags({
    environment: req.query.environment,
    category: req.query.category,
    search: req.query.search,
    isEnabled: req.query.isEnabled !== undefined ? req.query.isEnabled === 'true' : undefined
  });
  res.status(200).json(result);
});

// POST /api/admin/feature-flags
const createFlagSchema = z.object({
  key: z.string().min(1).max(100),
  name: z.string().optional(),
  description: z.string().max(500).optional(),
  category: z.string().optional(),
  environment: z.enum(['development', 'staging', 'production']).default('production'),
  isEnabled: z.boolean().default(false),
  rolloutPercentage: z.number().int().min(0).max(100).default(0),
  orgAllowList: z.array(z.string()).default([]),
  userGroupAllowList: z.array(z.string()).default([]),
  activationAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional()
});

router.post('/feature-flags', validate({ body: createFlagSchema }), async (req, res) => {
  const result = await systemService.createFeatureFlag(req.body, req.user.id);
  res.status(201).json(result);
});

// PUT & PATCH /api/admin/feature-flags/:id
const updateFlagSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  category: z.string().optional(),
  isEnabled: z.boolean().optional(),
  rolloutPercentage: z.number().int().min(0).max(100).optional(),
  orgAllowList: z.array(z.string()).optional(),
  userGroupAllowList: z.array(z.string()).optional(),
  activationAt: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional()
});

router.put('/feature-flags/:id', validate({ body: updateFlagSchema }), async (req, res) => {
  const result = await systemService.updateFeatureFlag(req.params.id, req.body, req.user.id);
  res.status(200).json(result);
});

router.patch('/feature-flags/:id', validate({ body: updateFlagSchema }), async (req, res) => {
  const result = await systemService.updateFeatureFlag(req.params.id, req.body, req.user.id);
  res.status(200).json(result);
});

// DELETE /api/admin/feature-flags/:id
router.delete('/feature-flags/:id', async (req, res) => {
  const result = await systemService.deleteFeatureFlag(req.params.id, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/feature-flags/:id/rollback
router.post('/feature-flags/:id/rollback', async (req, res) => {
  const result = await systemService.rollbackFeatureFlag(req.params.id, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/feature-flags/evaluate
router.post('/feature-flags/evaluate', async (req, res) => {
  const { key, orgId, environment } = req.body || {};
  if (!key) throw ApiError.badRequest('Key is required for evaluation.');
  const result = await systemService.evaluateFeature(key, orgId, environment);
  res.status(200).json(result);
});

// =========================================================================
// 3. SYSTEM HEALTH & NODES
// =========================================================================

// GET /api/admin/system/health
router.get('/health', async (req, res) => {
  const result = await systemService.getSystemHealth();
  res.status(200).json(result);
});

// GET /api/admin/system/nodes
router.get('/nodes', async (req, res) => {
  const result = await systemService.getNodes();
  res.status(200).json(result);
});

// GET /api/admin/system/nodes/:id
router.get('/nodes/:id', async (req, res) => {
  const result = await systemService.getNodeDetails(req.params.id);
  res.status(200).json(result);
});

// GET /api/admin/system/metrics
router.get('/metrics', async (req, res) => {
  const result = await systemService.getSystemMetrics();
  res.status(200).json(result);
});

// GET /api/admin/system/incidents
router.get('/incidents', async (req, res) => {
  const result = await systemService.getIncidents(req.query.status);
  res.status(200).json(result);
});

// =========================================================================
// 4. DATABASE POOLS & PARTITIONS
// =========================================================================

// GET /api/admin/database/overview
router.get('/database/overview', async (req, res) => {
  const result = await systemService.getDatabaseOverview();
  res.status(200).json(result);
});

// GET /api/admin/database/pools
router.get('/database/pools', async (req, res) => {
  const result = await systemService.getDatabasePools();
  res.status(200).json(result);
});

// GET /api/admin/database/metrics & /slow-queries
router.get('/database/metrics', async (req, res) => {
  const result = await systemService.getDatabasePerformance();
  res.status(200).json(result);
});

router.get('/database/slow-queries', async (req, res) => {
  const result = await systemService.getDatabasePerformance();
  res.status(200).json(result.slowQueries);
});

// GET /api/admin/database/partitions
router.get('/database/partitions', async (req, res) => {
  const result = await systemService.getPartitions();
  res.status(200).json(result);
});

// POST /api/admin/database/partitions
router.post('/database/partitions', async (req, res) => {
  const { targetDate } = req.body || {};
  if (!targetDate) throw ApiError.badRequest('targetDate (YYYY-MM-DD) is required.');
  const result = await systemService.createPartition(targetDate, req.user.id);
  res.status(201).json(result);
});

// =========================================================================
// 5. MAINTENANCE
// =========================================================================

// GET /api/admin/maintenance
router.get('/maintenance', async (req, res) => {
  const [status, windows] = await Promise.all([
    systemService.getMaintenanceStatus(),
    systemService.listMaintenanceWindows()
  ]);
  res.status(200).json({ status, windows });
});

// POST /api/admin/maintenance
const createMaintenanceSchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  maintenanceMode: z.enum(['platform_wide', 'api', 'ai_generation', 'rendering', 'database', 'storage']).default('platform_wide'),
  affectedServices: z.array(z.string()).default(['all']),
  startTime: z.string(),
  endTime: z.string(),
  maintenanceMessage: z.string().optional(),
  notifyUsers: z.boolean().default(true)
});

router.post('/maintenance', validate({ body: createMaintenanceSchema }), async (req, res) => {
  const result = await systemService.createMaintenanceWindow(req.body, req.user.id);
  res.status(201).json(result);
});

// POST /api/admin/maintenance/:id/start
router.post('/maintenance/:id/start', async (req, res) => {
  const result = await systemService.startMaintenanceWindow(req.params.id, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/maintenance/:id/end
router.post('/maintenance/:id/end', async (req, res) => {
  const result = await systemService.endMaintenanceWindow(req.params.id, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/maintenance/:id/cancel
router.post('/maintenance/:id/cancel', async (req, res) => {
  const result = await systemService.cancelMaintenanceWindow(req.params.id, req.user.id);
  res.status(200).json(result);
});

// =========================================================================
// 6. BACKUPS
// =========================================================================

// GET /api/admin/backups
router.get('/backups', async (req, res) => {
  const result = await systemService.listBackups();
  res.status(200).json(result);
});

// GET /api/admin/backups/metrics
router.get('/backups/metrics', async (req, res) => {
  const result = await systemService.getBackupMetrics();
  res.status(200).json(result);
});

// POST /api/admin/backups
router.post('/backups', async (req, res) => {
  const result = await systemService.createBackup(req.body || {}, req.user.id);
  res.status(201).json(result);
});

// GET /api/admin/backups/:id
router.get('/backups/:id', async (req, res) => {
  const result = await systemService.getBackup(req.params.id);
  res.status(200).json(result);
});

// POST /api/admin/backups/:id/verify
router.post('/backups/:id/verify', async (req, res) => {
  const result = await systemService.verifyBackup(req.params.id, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/backups/:id/restore
router.post('/backups/:id/restore', async (req, res) => {
  const result = await systemService.restoreBackup(req.params.id, req.body || {}, req.user.id);
  res.status(200).json(result);
});

// POST /api/admin/backups/:id/cancel
router.post('/backups/:id/cancel', async (req, res) => {
  const result = await systemService.cancelBackup(req.params.id, req.user.id);
  res.status(200).json(result);
});

// GET /api/admin/backups/:id/download
router.get('/backups/:id/download', async (req, res) => {
  const backup = await systemService.getBackup(req.params.id);
  const filePath = systemService.getBackupFilePath(backup.filePath);
  res.download(filePath, `${backup.name}.json.gz`);
});

module.exports = router;
