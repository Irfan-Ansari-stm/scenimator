const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const svc = require('./users.service');
const { parsePagination } = require('../../utils/pagination');

router.use(requireAuth);

// ---- Self user operations ----
const updateMeSchema = z.object({
  displayName: z.string().min(1).max(120).optional(),
  avatarUrl: z.string().url().optional().nullable(),
});

router.get('/me', async (req, res) => {
  const user = await svc.getUser(req.user.id);
  res.status(200).json(user);
});

router.patch('/me', validate({ body: updateMeSchema }), async (req, res) => {
  const user = await svc.updateUser(req.user.id, req.body, req.user.id);
  res.status(200).json(user);
});

router.delete('/me', async (req, res) => {
  await svc.deleteUser(req.user.id, req.user.id);
  res.status(204).send();
});

// ---- Administrative User Management ----
router.get('/', requirePermission('users.read'), async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listUsers({
    search: req.query.search,
    role: req.query.role,
    status: req.query.status,
    limit,
    offset,
  });
  res.status(200).json(result);
});

router.post(
  '/',
  requirePermission('users.create'),
  validate({
    body: z.object({
      email: z.string().email(),
      password: z.string().min(8),
      displayName: z.string().min(1).max(120),
      roleIds: z.array(z.string().uuid()).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const user = await svc.createUser(req.body, req.user.id);
    res.status(201).json(user);
  }
);

router.get('/:id', requirePermission('users.read'), async (req, res) => {
  const user = await svc.getUser(req.params.id);
  res.status(200).json(user);
});

router.patch(
  '/:id',
  requirePermission('users.update'),
  validate({
    body: z.object({
      displayName: z.string().min(1).max(120).optional(),
      avatarUrl: z.string().url().optional().nullable(),
      email: z.string().email().optional(),
    }),
  }),
  async (req, res) => {
    const user = await svc.updateUser(req.params.id, req.body, req.user.id);
    res.status(200).json(user);
  }
);

router.delete('/:id', requirePermission('users.delete'), async (req, res) => {
  await svc.deleteUser(req.params.id, req.user.id);
  res.status(204).send();
});

router.patch(
  '/:id/status',
  requirePermission('users.status'),
  validate({
    body: z.object({
      isActive: z.boolean(),
    }),
  }),
  async (req, res) => {
    const user = await svc.updateUserStatus(req.params.id, req.body.isActive, req.user.id);
    res.status(200).json(user);
  }
);

router.put(
  '/:id/roles',
  requirePermission('users.roles'),
  validate({
    body: z.object({
      roleIds: z.array(z.string().uuid()),
    }),
  }),
  async (req, res) => {
    const user = await svc.setUserRoles(req.params.id, req.body.roleIds, req.user.id);
    res.status(200).json(user);
  }
);

router.get('/:id/roles', requirePermission('users.read'), async (req, res) => {
  const roles = await svc.getUserRoles(req.params.id);
  res.status(200).json(roles);
});

router.get('/:id/permissions', requirePermission('users.read'), async (req, res) => {
  const permissions = await svc.getUserPermissions(req.params.id);
  res.status(200).json(permissions);
});

module.exports = router;
