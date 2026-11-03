const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const svc = require('./auditLogs.service');
const { parsePagination } = require('../../utils/pagination');

router.use(requireAuth, requirePermission('audit_logs.read'));

router.get('/', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listAuditLogs({
    actor: req.query.actor,
    action: req.query.action,
    targetType: req.query.targetType,
    targetId: req.query.targetId,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    search: req.query.search,
    limit,
    offset,
  });
  res.status(200).json(result);
});

router.get('/:id', async (req, res) => {
  const log = await svc.getAuditLog(req.params.id);
  res.status(200).json(log);
});

module.exports = router;

