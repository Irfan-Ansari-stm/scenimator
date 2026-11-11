const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { requireOrgContext } = require('../middleware/orgContext');
const { apiKeyAuth } = require('../middleware/apiKeyAuth');

// Support API key authentication on API routes
router.use(apiKeyAuth);

// ---- Routers that manage their own auth/org scoping ----
router.use('/auth', require('../modules/auth/auth.routes'));
router.use('/account', require('../modules/account/account.routes'));
router.use('/users', require('../modules/users/users.routes'));
router.use('/roles', require('../modules/roles/roles.routes'));
router.use('/permissions', require('../modules/permissions/permissions.routes'));
router.use('/rbac', require('../modules/rbac/rbac.routes'));
router.use('/audit-logs', require('../modules/auditLogs/auditLogs.routes'));
router.use('/organizations', require('../modules/organizations/organizations.routes'));
router.use('/scim/v2', require('../modules/organizations/scim.routes'));
router.use('/assets', require('../modules/assets/assets.routes'));
router.use('/uploads', require('../modules/uploads/uploads.routes'));
router.use('/stock', require('../modules/stock/stock.routes'));
router.use('/projects', require('../modules/projects/projects.routes')); // gates every /projects/* path (auth + org)
router.use('/admin', require('../modules/admin/admin.routes'));
router.use('/system', require('../modules/system/system.routes'));
router.use('/dashboard', require('../modules/dashboard/dashboard.routes').router);
router.use('/analytics', require('../modules/analytics/analytics.routes'));
router.use('/templates', require('../modules/templates/templates.routes'));
router.use('/presets', require('../modules/presets/presets.routes'));
router.use('/render', require('../modules/render/render.routes'));
router.use('/studio', require('../modules/studio/studio.routes'));
router.use('/text-presets', require('../modules/textPresets/textPresets.routes'));
router.use('/shapes', require('../modules/shapes/shapes.routes'));
router.use('/elements', require('../modules/elements/elements.routes'));
router.use('/effects', require('../modules/effects/effects.routes'));
router.use('/billing', require('../modules/billing/billing.routes'));
router.use('/', require('../modules/billing/billing.routes'));
router.use('/developer', require('../modules/developer/developer.routes'));
router.use('/security', require('../modules/security/security.routes'));
router.use('/moderation', require('../modules/moderation/moderation.routes'));
router.use('/', require('../modules/usage/usage.routes'));
router.use('/', require('../modules/notifications/notifications.routes'));
router.use('/', require('../modules/exportJobs/exportJobs.routes'));

// Public Contact & Feedback endpoint
router.post('/contact', async (req, res) => {
  const { name, email, topic, message } = req.body || {};
  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Name, email, and message are required.' });
  }
  try {
    const { serviceQuery } = require('../db/context');
    await serviceQuery(
      `INSERT INTO app.audit_logs (action, actor_id, org_id, target_type, target_id, details)
       VALUES ('contact.submission', NULL, NULL, 'contact', gen_random_uuid(), $1)`,
      [JSON.stringify({ name, email, topic: topic || 'support', message, submittedAt: new Date().toISOString() })]
    );
  } catch (err) {
    console.error('Failed to log contact submission:', err);
  }
  res.status(200).json({ success: true, message: 'Message received by AnimatePro studio team.' });
});

// ---- Org-scoped editor resources ----
// Guards are attached by explicit path PREFIX (never router-wide at '/'),
// so they cannot leak onto unrelated routes or turn unknown URLs into
// confusing 400/401 responses instead of a clean 404.
// Paths nested under /projects/:projectId/* are already guarded by the
// projects router above.
const orgGuard = [requireAuth, requireOrgContext];
['/scenes', '/objects', '/tracks', '/keyframes', '/ai-animate', '/ai', '/comments']
  .forEach((prefix) => router.use(prefix, orgGuard));

router.use('/', require('../modules/scenes/scenes.routes'));
router.use('/', require('../modules/objects/objects.routes'));
router.use('/', require('../modules/animation/animation.routes'));
router.use('/', require('../modules/effects/effects.routes'));
router.use('/', require('../modules/aiAnimate/aiAnimate.routes'));
router.use('/', require('../modules/comments/comments.routes'));

module.exports = router;
