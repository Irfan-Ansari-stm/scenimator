const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const svc = require('./roles.service');

router.use(requireAuth);

router.get('/', requirePermission('roles.read'), async (req, res) => {
  const roles = await svc.listRoles();
  res.status(200).json(roles);
});

router.post(
  '/',
  requirePermission('roles.create'),
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9_-]+$/, 'Slug must be lowercase alphanumeric with dashes or underscores'),
      description: z.string().max(500).optional(),
      permissionIds: z.array(z.string().uuid()).optional(),
    }),
  }),
  async (req, res) => {
    const role = await svc.createRole(req.body, req.user.id);
    res.status(201).json(role);
  }
);

router.get('/:id', requirePermission('roles.read'), async (req, res) => {
  const role = await svc.getRole(req.params.id);
  res.status(200).json(role);
});

router.patch(
  '/:id',
  requirePermission('roles.update'),
  validate({
    body: z.object({
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const role = await svc.updateRole(req.params.id, req.body, req.user.id);
    res.status(200).json(role);
  }
);

router.delete('/:id', requirePermission('roles.delete'), async (req, res) => {
  await svc.deleteRole(req.params.id, req.user.id);
  res.status(204).send();
});

router.get('/:id/permissions', requirePermission('roles.read'), async (req, res) => {
  const permissions = await svc.getRolePermissions(req.params.id);
  res.status(200).json(permissions);
});

router.put(
  '/:id/permissions',
  requirePermission('roles.permissions'),
  validate({
    body: z.object({
      permissionIds: z.array(z.string().uuid()),
    }),
  }),
  async (req, res) => {
    const role = await svc.setRolePermissions(req.params.id, req.body.permissionIds, req.user.id);
    res.status(200).json(role);
  }
);

module.exports = router;

