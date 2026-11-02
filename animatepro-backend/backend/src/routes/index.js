const router = require('express').Router();
const { requireAuth } = require('../middleware/auth');
const { requireOrgContext } = require('../middleware/orgContext');

// ---- Routers that manage their own auth/org scoping ----
router.use('/auth', require('../modules/auth/auth.routes'));
router.use('/users', require('../modules/users/users.routes'));
router.use('/roles', require('../modules/roles/roles.routes'));
router.use('/permissions', require('../modules/permissions/permissions.routes'));
router.use('/audit-logs', require('../modules/auditLogs/auditLogs.routes'));
router.use('/organizations', require('../modules/organizations/organizations.routes'));
router.use('/assets', require('../modules/assets/assets.routes'));
router.use('/projects', require('../modules/projects/projects.routes')); // gates every /projects/* path (auth + org)
router.use('/admin', require('../modules/admin/admin.routes'));
router.use('/dashboard', require('../modules/dashboard/dashboard.routes').router);
router.use('/templates', require('../modules/templates/templates.routes'));
router.use('/text-presets', require('../modules/textPresets/textPresets.routes'));
router.use('/shapes', require('../modules/shapes/shapes.routes'));
router.use('/elements', require('../modules/elements/elements.routes'));
router.use('/effects', require('../modules/effects/effects.routes'));
router.use('/', require('../modules/billing/billing.routes'));
router.use('/', require('../modules/usage/usage.routes'));
router.use('/', require('../modules/notifications/notifications.routes'));
router.use('/', require('../modules/exportJobs/exportJobs.routes'));

// ---- Org-scoped editor resources ----
// Guards are attached by explicit path PREFIX (never router-wide at '/'),
// so they cannot leak onto unrelated routes or turn unknown URLs into
// confusing 400/401 responses instead of a clean 404.
// Paths nested under /projects/:projectId/* are already guarded by the
// projects router above.
const orgGuard = [requireAuth, requireOrgContext];
['/scenes', '/objects', '/tracks', '/keyframes', '/ai-animate', '/comments']
  .forEach((prefix) => router.use(prefix, orgGuard));

router.use('/', require('../modules/scenes/scenes.routes'));
router.use('/', require('../modules/objects/objects.routes'));
router.use('/', require('../modules/animation/animation.routes'));
router.use('/', require('../modules/effects/effects.routes'));
router.use('/', require('../modules/aiAnimate/aiAnimate.routes'));
router.use('/', require('../modules/comments/comments.routes'));

module.exports = router;
