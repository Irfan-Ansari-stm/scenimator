const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const svc = require('./permissions.service');

router.use(requireAuth);

router.get('/', requirePermission('permissions.read'), async (req, res) => {
  const result = await svc.listPermissions({
    resource: req.query.resource,
    search: req.query.search,
  });
  res.status(200).json(result);
});

router.post(
  '/',
  requirePermission('permissions.assign'),
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9_.-]+$/, 'Slug format: resource.action'),
      resource: z.string().min(1).max(50),
      action: z.string().min(1).max(50),
      description: z.string().max(500).optional(),
    }),
  }),
  async (req, res) => {
    const permission = await svc.createPermission(req.body, req.user.id);
    res.status(201).json(permission);
  }
);

router.get('/:id', requirePermission('permissions.read'), async (req, res) => {
  const permission = await svc.getPermission(req.params.id);
  res.status(200).json(permission);
});

router.patch(
  '/:id',
  requirePermission('permissions.assign'),
  validate({
    body: z.object({
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
    }),
  }),
  async (req, res) => {
    const permission = await svc.updatePermission(req.params.id, req.body, req.user.id);
    res.status(200).json(permission);
  }
);

router.delete('/:id', requirePermission('permissions.assign'), async (req, res) => {
  await svc.deletePermission(req.params.id, req.user.id);
  res.status(204).send();
});

module.exports = router;

