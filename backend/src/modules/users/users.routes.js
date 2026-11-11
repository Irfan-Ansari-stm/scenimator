const router = require('express').Router();
const { z } = require('zod');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const { validate } = require('../../middleware/validate');
const svc = require('./users.service');

// All endpoints in this router require authentication
router.use(requireAuth);

// ---------------------------------------------------------------------------
// 1. STATS AGGREGATORS
// ---------------------------------------------------------------------------

router.get('/stats', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getUserStats());
});

router.get('/sessions/stats', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getSessionStats());
});

router.get('/invitations/stats', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getInvitationStats());
});

router.get('/suspended/stats', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getSuspendedStats());
});

router.get('/security/stats', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getSecurityStats());
});

// ---------------------------------------------------------------------------
// 2. ACTIVE USER SESSIONS
// ---------------------------------------------------------------------------

router.get('/sessions', requirePermission('users.read'), async (req, res) => {
  const { search, status, page, limit } = req.query;
  res.json(await svc.listSessions({
    search,
    status,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 25,
  }));
});

router.post('/sessions/:id/revoke', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.revokeSession(req.params.id, req.user.id));
});

router.post('/sessions/bulk-revoke', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.bulkRevokeSessions(req.body.sessionIds, req.user.id));
});

// ---------------------------------------------------------------------------
// 3. INVITATIONS & ONBOARDING
// ---------------------------------------------------------------------------

router.get('/invitations', requirePermission('users.read'), async (req, res) => {
  const { search, status, orgId, page, limit } = req.query;
  res.json(await svc.listInvitations({
    search,
    status,
    orgId,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 25,
  }));
});

router.post(
  '/invitations',
  requirePermission('users.create'),
  validate({
    body: z.object({
      emails: z.union([z.string().email(), z.array(z.string().email())]),
      orgId: z.string().uuid().optional(),
      workspaceId: z.string().uuid().optional(),
      departmentId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
      role: z.enum(['viewer', 'editor', 'admin', 'owner']).optional(),
      expiresDays: z.number().int().min(1).max(90).optional(),
      welcomeMessage: z.string().max(1000).optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createInvitationFull(req.body, req.user.id));
  }
);

router.post('/invitations/:id/resend', requirePermission('users.create'), async (req, res) => {
  res.json(await svc.resendInvitation(req.params.id, req.user.id));
});

router.post('/invitations/:id/revoke', requirePermission('users.delete'), async (req, res) => {
  res.json(await svc.revokeInvitation(req.params.id, req.user.id));
});

// ---------------------------------------------------------------------------
// 4. SUSPENDED ACCOUNTS
// ---------------------------------------------------------------------------

router.get('/suspended', requirePermission('users.read'), async (req, res) => {
  const { search, page, limit } = req.query;
  res.json(await svc.listSuspendedUsers({
    search,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 20,
  }));
});

// ---------------------------------------------------------------------------
// 5. PASSWORD & SECURITY RESETS
// ---------------------------------------------------------------------------

router.get('/security/resets', requirePermission('users.read'), async (req, res) => {
  const { search, status, page, limit } = req.query;
  res.json(await svc.listPasswordResetRequests({
    search,
    status,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 25,
  }));
});

router.post('/security/reset-tokens/:id/revoke', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.revokeResetToken(req.params.id, req.user.id));
});

// ---------------------------------------------------------------------------
// 6. ALL USERS DIRECTORY & CRUD
// ---------------------------------------------------------------------------

router.get('/', requirePermission('users.read'), async (req, res) => {
  const { search, role, status, verification, page, limit, sort, order } = req.query;
  res.json(await svc.listUsersDirectory({
    search,
    role,
    status,
    verification,
    page: page ? parseInt(page, 10) : 1,
    limit: limit ? parseInt(limit, 10) : 20,
    sort,
    order,
  }));
});

router.post(
  '/',
  requirePermission('users.create'),
  validate({
    body: z.object({
      email: z.string().email(),
      password: z.string().min(8),
      displayName: z.string().min(1).max(100),
      roleIds: z.array(z.string().uuid()).optional(),
      orgId: z.string().uuid().optional(),
      workspaceId: z.string().uuid().optional(),
      departmentId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createUserFull(req.body, req.user.id));
  }
);

router.post('/bulk-action', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.bulkUpdateUsers(req.body, req.user.id));
});

// ---------------------------------------------------------------------------
// 7. SPECIFIC USER PROFILE & LIFECYCLE
// ---------------------------------------------------------------------------

router.get('/:id', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getUserDetails(req.params.id));
});

router.patch(
  '/:id',
  requirePermission('users.update'),
  validate({
    body: z.object({
      displayName: z.string().min(1).max(100).optional(),
      avatarUrl: z.string().url().nullable().optional(),
      email: z.string().email().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateUserProfile(req.params.id, req.body, req.user.id));
  }
);

router.patch(
  '/:id/status',
  requirePermission('users.status'),
  validate({
    body: z.object({
      status: z.enum(['active', 'inactive', 'suspended', 'deactivated']),
      reason: z.string().max(500).optional(),
      adminNotes: z.string().max(1000).optional(),
      expiresAt: z.string().datetime().nullable().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateUserStatusFull(req.params.id, req.body.status, req.user.id, req.body));
  }
);

router.post(
  '/:id/suspend',
  requirePermission('users.status'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(500),
      adminNotes: z.string().max(1000).optional(),
      expiresAt: z.string().datetime().nullable().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateUserStatusFull(req.params.id, 'suspended', req.user.id, req.body));
  }
);

router.post(
  '/:id/restore',
  requirePermission('users.status'),
  validate({
    body: z.object({
      restorationNotes: z.string().max(1000).optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateUserStatusFull(req.params.id, 'active', req.user.id, { adminNotes: req.body?.restorationNotes }));
  }
);

router.get('/:id/suspension-history', requirePermission('users.read'), async (req, res) => {
  res.json(await svc.getUserSuspensionHistory(req.params.id));
});

router.post('/:id/password-reset', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.initiatePasswordResetFull(req.params.id, req.user.id));
});

router.post(
  '/:id/force-password-change',
  requirePermission('users.update'),
  validate({
    body: z.object({
      mustChange: z.boolean(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.forcePasswordChange(req.params.id, req.body.mustChange, req.user.id));
  }
);

router.post('/:id/reset-mfa', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.adminResetMfa(req.params.id, req.user.id));
});

router.put(
  '/:id/roles',
  requirePermission('permissions.assign'),
  validate({
    body: z.object({
      roleIds: z.array(z.string().uuid()),
    }),
  }),
  async (req, res) => {
    res.json(await svc.setUserRoles(req.params.id, req.body.roleIds, req.user.id));
  }
);

router.post(
  '/:id/assign-membership',
  requirePermission('users.update'),
  validate({
    body: z.object({
      orgId: z.string().uuid().optional(),
      workspaceId: z.string().uuid().optional(),
      teamId: z.string().uuid().optional(),
      role: z.enum(['viewer', 'editor', 'admin', 'owner']).optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.assignUserMembership(req.params.id, req.body, req.user.id));
  }
);

router.post('/:id/revoke-sessions', requirePermission('users.update'), async (req, res) => {
  res.json(await svc.revokeAllUserSessions(req.params.id, req.user.id));
});

router.delete('/:id', requirePermission('users.delete'), async (req, res) => {
  res.json(await svc.deleteUser(req.params.id, req.user.id));
});

module.exports = router;
