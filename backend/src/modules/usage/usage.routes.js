const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const ApiError = require('../../utils/ApiError');
const { getCurrentUsage } = require('./usage.service');

router.get('/organizations/:orgId/usage', requireAuth, requireOrgContext, async (req, res) => {
  const usage = await getCurrentUsage(req.user.id, req.orgId);
  if (!usage) throw ApiError.notFound('No active subscription/usage data for this organization.');
  res.json(usage);
});

module.exports = router;
