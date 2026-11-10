const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext, requireRole } = require('../../middleware/orgContext');
const svc = require('./organizations.service');

router.use(requireAuth);

// ------------------------------------------------------------------ orgs --
router.get('/', async (req, res) => {
  res.json(await svc.listMyOrganizations(req.user.id));
});

router.get('/stats', async (req, res) => {
  const orgId = req.query.orgId || req.headers['x-org-id'];
  if (!orgId) {
    const myOrgs = await svc.listMyOrganizations(req.user.id);
    if (myOrgs.length === 0) return res.json({ metrics: {}, recentActivity: [] });
    return res.json(await svc.getOrganizationStats(myOrgs[0].id, req.user.id));
  }
  res.json(await svc.getOrganizationStats(orgId, req.user.id));
});

router.get('/:orgId/stats', requireOrgContext, async (req, res) => {
  res.json(await svc.getOrganizationStats(req.orgId, req.user.id));
});

router.post(
  '/',
  validate({ 
    body: z.object({ 
      name: z.string().min(1).max(120), 
      dataResidency: z.enum(['us', 'eu', 'uk']).optional(),
      description: z.string().max(500).optional()
    }) 
  }),
  async (req, res) => {
    res.status(201).json(await svc.createOrganization(req.user.id, req.body));
  }
);

router.get('/:orgId', requireOrgContext, async (req, res) => {
  res.json(await svc.getOrganization(req.orgId, req.user.id));
});

router.patch(
  '/:orgId',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      logoUrl: z.string().url().optional().or(z.literal('')),
      dataResidency: z.enum(['us', 'eu', 'uk']).optional(),
      description: z.string().max(500).optional(),
      status: z.enum(['active', 'suspended', 'archived']).optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateOrganization(req.orgId, req.user.id, req.body));
  }
);

router.delete('/:orgId', requireOrgContext, requireRole('owner'), async (req, res) => {
  await svc.deleteOrganization(req.orgId, req.user.id);
  res.status(204).send();
});

// ------------------------------------------------------------- workspaces --
router.get('/:orgId/workspaces', requireOrgContext, async (req, res) => {
  res.json(await svc.listWorkspaces(req.orgId, req.user.id));
});

router.post(
  '/:orgId/workspaces',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
      brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createWorkspace(req.orgId, req.user.id, req.body));
  }
);

router.patch(
  '/:orgId/workspaces/:wsId',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(500).optional(),
      brandColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      status: z.enum(['active', 'archived']).optional(),
      ownerId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateWorkspace(req.orgId, req.user.id, req.params.wsId, req.body));
  }
);

router.delete('/:orgId/workspaces/:wsId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteWorkspace(req.orgId, req.user.id, req.params.wsId);
  res.status(204).send();
});

router.get('/:orgId/workspaces/:wsId/members', requireOrgContext, async (req, res) => {
  res.json(await svc.listWorkspaceMembers(req.params.wsId, req.orgId));
});

router.post(
  '/:orgId/workspaces/:wsId/transfer-ownership',
  requireOrgContext,
  requireRole('owner'),
  validate({ body: z.object({ newOwnerId: z.string().uuid() }) }),
  async (req, res) => {
    res.json(await svc.transferWorkspaceOwnership(req.params.wsId, req.orgId, req.user.id, req.body.newOwnerId));
  }
);

// --------------------------------------------------------------- members --
router.get('/:orgId/members', requireOrgContext, async (req, res) => {
  res.json(await svc.listMembers(req.orgId, req.user.id));
});

router.post(
  '/:orgId/members',
  requireOrgContext,
  requireRole('admin'),
  validate({ 
    body: z.object({ 
      email: z.string().email(), 
      role: z.enum(['viewer', 'contributor', 'editor', 'manager', 'admin', 'owner']).optional(),
      workspaceId: z.string().uuid().optional()
    }) 
  }),
  async (req, res) => {
    res.status(201).json(await svc.inviteMember(req.orgId, req.user.id, req.body));
  }
);

router.get('/:orgId/invitations', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listInvitations(req.orgId, req.user.id));
});

router.delete('/:orgId/invitations/:invId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.revokeInvitation(req.orgId, req.user.id, req.params.invId);
  res.status(204).send();
});

router.patch(
  '/:orgId/members/:memberId',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ role: z.enum(['viewer', 'contributor', 'editor', 'manager', 'admin', 'owner']) }) }),
  async (req, res) => {
    res.json(await svc.updateMemberRole(req.orgId, req.user.id, req.params.memberId, req.body.role));
  }
);

router.delete('/:orgId/members/:memberId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.removeMember(req.orgId, req.user.id, req.params.memberId);
  res.status(204).send();
});

// -------------------------------------------------- departments & teams ---
router.get('/:orgId/departments', requireOrgContext, async (req, res) => {
  res.json(await svc.listDepartments(req.orgId, req.user.id));
});

router.post(
  '/:orgId/departments',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
      managerId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createDepartment(req.orgId, req.user.id, req.body));
  }
);

router.patch(
  '/:orgId/departments/:deptId',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(500).optional(),
      managerId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateDepartment(req.orgId, req.user.id, req.params.deptId, req.body));
  }
);

router.delete('/:orgId/departments/:deptId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteDepartment(req.orgId, req.user.id, req.params.deptId);
  res.status(204).send();
});

router.get('/:orgId/teams', requireOrgContext, async (req, res) => {
  res.json(await svc.listTeams(req.orgId, req.user.id, req.query.departmentId));
});

router.post(
  '/:orgId/teams',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120),
      description: z.string().max(500).optional(),
      departmentId: z.string().uuid().optional(),
      leaderId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createTeam(req.orgId, req.user.id, req.body));
  }
);

router.patch(
  '/:orgId/teams/:teamId',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      description: z.string().max(500).optional(),
      departmentId: z.string().uuid().optional(),
      leaderId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateTeam(req.orgId, req.user.id, req.params.teamId, req.body));
  }
);

router.delete('/:orgId/teams/:teamId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteTeam(req.orgId, req.user.id, req.params.teamId);
  res.status(204).send();
});

router.get('/:orgId/teams/:teamId/members', requireOrgContext, async (req, res) => {
  res.json(await svc.listTeamMembers(req.params.teamId, req.orgId));
});

router.post(
  '/:orgId/teams/:teamId/members',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ memberUserId: z.string().uuid(), role: z.enum(['lead', 'member']).optional() }) }),
  async (req, res) => {
    res.status(201).json(await svc.addTeamMember(req.params.teamId, req.orgId, req.user.id, req.body));
  }
);

router.delete('/:orgId/teams/:teamId/members/:memberUserId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.removeTeamMember(req.params.teamId, req.orgId, req.user.id, req.params.memberUserId);
  res.status(204).send();
});

// ------------------------------------------------------------------ SSO ---
router.get('/:orgId/sso', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listSsoConnections(req.orgId, req.user.id));
});

router.post(
  '/:orgId/sso',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      name: z.string().min(1).max(120).optional(),
      provider: z.enum(['saml', 'oidc', 'okta', 'azure_ad', 'google_workspace']),
      domain: z.string().min(3),
      isEnforced: z.boolean().optional(),
      idpEntityId: z.string().optional(),
      idpSsoUrl: z.string().url().optional(),
      idpSloUrl: z.string().url().optional(),
      x509Cert: z.string().optional(),
      nameIdFormat: z.string().optional(),
      clientId: z.string().optional(),
      issuerUrl: z.string().optional(),
      authEndpoint: z.string().optional(),
      tokenEndpoint: z.string().optional(),
      userinfoEndpoint: z.string().optional(),
      defaultRole: z.string().optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createSsoConnection(req.orgId, req.user.id, req.body));
  }
);

router.patch('/:orgId/sso/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.updateSsoConnection(req.orgId, req.user.id, req.params.id, req.body));
});

router.post('/:orgId/sso/:id/test', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.testSsoConnection(req.orgId, req.user.id, req.params.id));
});

router.post(
  '/:orgId/sso/:id/rotate-certificate',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ newCert: z.string().min(20) }) }),
  async (req, res) => {
    res.json(await svc.rotateSsoCertificate(req.orgId, req.user.id, req.params.id, req.body.newCert));
  }
);

router.get('/:orgId/sso-events', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listSsoEvents(req.orgId, req.user.id));
});

router.delete('/:orgId/sso/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteSsoConnection(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
});

// ----------------------------------------------------------------- SCIM ---
router.get('/:orgId/scim', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.getScimConfig(req.orgId, req.user.id));
});

router.patch(
  '/:orgId/scim',
  requireOrgContext,
  requireRole('admin'),
  validate({
    body: z.object({
      isEnabled: z.boolean().optional(),
      syncFrequency: z.string().optional(),
      defaultRole: z.string().optional(),
      status: z.string().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateScimConfig(req.orgId, req.user.id, req.body));
  }
);

router.get('/:orgId/scim-tokens', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listScimTokens(req.orgId, req.user.id));
});

router.post('/:orgId/scim-tokens', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.status(201).json(await svc.createScimToken(req.orgId, req.user.id));
});

router.post('/:orgId/scim/token', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.status(201).json(await svc.createScimToken(req.orgId, req.user.id));
});

router.delete('/:orgId/scim-tokens/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.revokeScimToken(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
});

router.get('/:orgId/scim-logs', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listScimLogs(req.orgId, req.user.id));
});

// ---------------------------------------------------- Multi-Tenant Isolation
router.get('/:orgId/security/isolation', requireOrgContext, async (req, res) => {
  res.json(await svc.getTenantIsolationReport(req.orgId, req.user.id));
});

router.get('/:orgId/isolation', requireOrgContext, async (req, res) => {
  res.json(await svc.getTenantIsolationReport(req.orgId, req.user.id));
});

router.post('/:orgId/security/test-isolation', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.testTenantIsolation(req.orgId, req.user.id));
});

router.post('/:orgId/isolation/test', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.testTenantIsolation(req.orgId, req.user.id));
});

// -------------------------------------------------------------- API keys --
router.get('/:orgId/api-keys', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listApiKeys(req.orgId, req.user.id));
});

router.post(
  '/:orgId/api-keys',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ name: z.string().min(1).max(120), scopes: z.array(z.string()).optional() }) }),
  async (req, res) => {
    res.status(201).json(await svc.createApiKey(req.orgId, req.user.id, req.body));
  }
);

router.delete('/:orgId/api-keys/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.revokeApiKey(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
});

// -------------------------------------------------------------- webhooks --
router.get('/:orgId/webhooks', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listWebhooks(req.orgId, req.user.id));
});

router.post(
  '/:orgId/webhooks',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ url: z.string().url().startsWith('https://'), eventTypes: z.array(z.string()).optional() }) }),
  async (req, res) => {
    res.status(201).json(await svc.createWebhook(req.orgId, req.user.id, req.body));
  }
);

router.patch('/:orgId/webhooks/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.updateWebhook(req.orgId, req.user.id, req.params.id, req.body));
});

router.delete('/:orgId/webhooks/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteWebhook(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
});

router.get('/:orgId/webhooks/:id/deliveries', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listWebhookDeliveries(req.orgId, req.user.id, req.params.id));
});

module.exports = router;
