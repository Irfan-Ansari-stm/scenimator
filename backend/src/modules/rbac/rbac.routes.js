const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const rbacService = require('./rbac.service');

router.use(requireAuth);

// Helper for permission check with platform admin bypass
function canReadRbac(req) {
  return req.user.isSuperAdmin || req.user.isPlatformAdmin || req.user.permissions?.includes('roles.read') || req.user.permissions?.includes('admin.access');
}

function canWriteRbac(req) {
  return req.user.isSuperAdmin || req.user.isPlatformAdmin || req.user.permissions?.includes('roles.manage') || req.user.permissions?.includes('roles.create') || req.user.permissions?.includes('roles.update');
}

const requireRbacRead = (req, res, next) => {
  if (!canReadRbac(req)) {
    return res.status(403).json({ error: { message: 'Access denied: requires roles.read or admin privileges.' } });
  }
  next();
};

const requireRbacWrite = (req, res, next) => {
  if (!canWriteRbac(req)) {
    return res.status(403).json({ error: { message: 'Access denied: requires roles.manage or admin privileges.' } });
  }
  next();
};

// =============================================================================
// OVERALL STATS
// =============================================================================
router.get('/stats', requireRbacRead, async (req, res) => {
  const [roles, permissions] = await Promise.all([
    rbacService.getRoleStats(),
    rbacService.getPermissionStats(),
  ]);
  res.status(200).json({ roles, permissions });
});

// =============================================================================
// ROLES CATALOG
// =============================================================================
router.get('/roles/stats', requireRbacRead, async (req, res) => {
  const stats = await rbacService.getRoleStats();
  res.status(200).json(stats);
});

router.get('/roles', requireRbacRead, async (req, res) => {
  const result = await rbacService.listRoles(req.query);
  res.status(200).json(result);
});

router.post(
  '/roles',
  requireRbacWrite,
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9_-]+$/, 'Slug must be lowercase alphanumeric with dashes or underscores').optional(),
      description: z.string().max(500).optional(),
      scope: z.enum(['platform', 'organization', 'workspace']).optional().default('platform'),
      orgId: z.string().uuid().optional().nullable(),
      workspaceId: z.string().uuid().optional().nullable(),
      permissionIds: z.array(z.string().uuid()).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const role = await rbacService.createRole(req.body, req.user.id);
    res.status(201).json(role);
  }
);

router.get('/roles/:id', requireRbacRead, async (req, res) => {
  const role = await rbacService.getRoleDetails(req.params.id);
  res.status(200).json(role);
});

router.patch(
  '/roles/:id',
  requireRbacWrite,
  validate({
    body: z.object({
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      scope: z.enum(['platform', 'organization', 'workspace']).optional(),
      isActive: z.boolean().optional(),
      permissionIds: z.array(z.string().uuid()).optional(),
    }),
  }),
  async (req, res) => {
    const role = await rbacService.updateRole(req.params.id, req.body, req.user.id);
    res.status(200).json(role);
  }
);

router.post(
  '/roles/:id/duplicate',
  requireRbacWrite,
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9_-]+$/).optional(),
      description: z.string().max(500).optional(),
    }),
  }),
  async (req, res) => {
    const role = await rbacService.duplicateRole(req.params.id, req.body, req.user.id);
    res.status(201).json(role);
  }
);

router.delete('/roles/:id', requireRbacWrite, async (req, res) => {
  const result = await rbacService.deleteRole(req.params.id, req.user.id);
  res.status(200).json(result);
});

router.post(
  '/roles/:id/users',
  requireRbacWrite,
  validate({
    body: z.object({
      userIds: z.array(z.string().uuid()).min(1, 'At least one userId required'),
    }),
  }),
  async (req, res) => {
    const result = await rbacService.assignUsersToRole(req.params.id, req.body.userIds, req.user.id);
    res.status(200).json(result);
  }
);

router.delete('/roles/:id/users/:userId', requireRbacWrite, async (req, res) => {
  const result = await rbacService.removeUserFromRole(req.params.id, req.params.userId, req.user.id);
  res.status(200).json(result);
});

router.get('/roles/:id/history', requireRbacRead, async (req, res) => {
  const history = await rbacService.getRoleHistory(req.params.id);
  res.status(200).json(history);
});

// =============================================================================
// PERMISSIONS REGISTRY
// =============================================================================
router.get('/permissions/stats', requireRbacRead, async (req, res) => {
  const stats = await rbacService.getPermissionStats();
  res.status(200).json(stats);
});

router.get('/permissions', requireRbacRead, async (req, res) => {
  const result = await rbacService.listPermissions(req.query);
  res.status(200).json(result);
});

router.post(
  '/permissions',
  requireRbacWrite,
  validate({
    body: z.object({
      name: z.string().min(1).max(100),
      slug: z.string().min(1).max(100).regex(/^[a-z0-9_.-]+$/, 'Slug format: module.resource.action'),
      resource: z.string().min(1).max(50),
      action: z.string().min(1).max(50),
      module: z.string().max(64).optional(),
      description: z.string().max(500).optional(),
    }),
  }),
  async (req, res) => {
    const permission = await rbacService.createPermission(req.body, req.user.id);
    res.status(201).json(permission);
  }
);

router.get('/permissions/:id', requireRbacRead, async (req, res) => {
  const permission = await rbacService.getPermissionDetails(req.params.id);
  res.status(200).json(permission);
});

router.patch(
  '/permissions/:id',
  requireRbacWrite,
  validate({
    body: z.object({
      name: z.string().min(1).max(100).optional(),
      description: z.string().max(500).optional(),
      module: z.string().max(64).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const permission = await rbacService.updatePermission(req.params.id, req.body, req.user.id);
    res.status(200).json(permission);
  }
);

router.delete('/permissions/:id', requireRbacWrite, async (req, res) => {
  const result = await rbacService.deletePermission(req.params.id, req.user.id);
  res.status(200).json(result);
});

// =============================================================================
// RBAC PERMISSION MATRIX
// =============================================================================
router.get('/matrix', requireRbacRead, async (req, res) => {
  const matrixData = await rbacService.getMatrixData(req.query);
  res.status(200).json(matrixData);
});

router.put(
  '/matrix/roles/:roleId',
  requireRbacWrite,
  validate({
    body: z.object({
      permissionIds: z.array(z.string().uuid()),
    }),
  }),
  async (req, res) => {
    const result = await rbacService.updateRolePermissions(req.params.roleId, req.body.permissionIds, req.user.id);
    res.status(200).json(result);
  }
);

router.post(
  '/matrix/bulk-update',
  requireRbacWrite,
  validate({
    body: z.object({
      updates: z.array(
        z.object({
          roleId: z.string().uuid(),
          permissionIds: z.array(z.string().uuid()),
        })
      ).min(1, 'At least one role update required'),
    }),
  }),
  async (req, res) => {
    const result = await rbacService.bulkUpdateMatrix(req.body.updates, req.user.id);
    res.status(200).json(result);
  }
);

// =============================================================================
// DASHBOARD ACCESS CONTROL
// =============================================================================
router.get('/dashboard/modules', requireRbacRead, async (req, res) => {
  const modules = await rbacService.getDashboardModulesRegistry();
  res.status(200).json(modules);
});

router.get(['/dashboard/access/:roleId', '/roles/:roleId/dashboard-access'], requireRbacRead, async (req, res) => {
  const access = await rbacService.getRoleDashboardAccess(req.params.roleId);
  res.status(200).json(access);
});

router.put(
  ['/dashboard/access/:roleId', '/roles/:roleId/dashboard-access'],
  requireRbacWrite,
  validate({
    body: z.object({
      sections: z.array(
        z.object({
          key: z.string(),
          isEnabled: z.boolean(),
          allowedPages: z.array(z.string()),
        })
      ),
    }),
  }),
  async (req, res) => {
    const result = await rbacService.updateRoleDashboardAccess(req.params.roleId, req.body.sections, req.user.id);
    res.status(200).json(result);
  }
);

module.exports = router;
