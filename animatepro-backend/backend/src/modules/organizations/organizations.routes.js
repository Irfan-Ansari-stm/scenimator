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

router.post(
  '/',
  validate({ body: z.object({ name: z.string().min(1).max(120), dataResidency: z.enum(['us', 'eu', 'uk']).optional() }) }),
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
      logoUrl: z.string().url().optional(),
      dataResidency: z.enum(['us', 'eu', 'uk']).optional(),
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

// --------------------------------------------------------------- members --
router.get('/:orgId/members', requireOrgContext, async (req, res) => {
  res.json(await svc.listMembers(req.orgId, req.user.id));
});

router.post(
  '/:orgId/members',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ email: z.string().email(), role: z.enum(['viewer', 'editor', 'admin', 'owner']).optional() }) }),
  async (req, res) => {
    res.status(201).json(await svc.inviteMember(req.orgId, req.user.id, req.body));
  }
);

router.patch(
  '/:orgId/members/:memberId',
  requireOrgContext,
  requireRole('admin'),
  validate({ body: z.object({ role: z.enum(['viewer', 'editor', 'admin', 'owner']) }) }),
  async (req, res) => {
    res.json(await svc.updateMemberRole(req.orgId, req.user.id, req.params.memberId, req.body.role));
  }
);

router.delete('/:orgId/members/:memberId', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.removeMember(req.orgId, req.user.id, req.params.memberId);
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
      provider: z.enum(['saml', 'oidc', 'okta', 'azure_ad', 'google_workspace']),
      domain: z.string().min(3),
      metadata: z.record(z.string(), z.any()).optional(),
      isEnforced: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    res.status(201).json(await svc.createSsoConnection(req.orgId, req.user.id, req.body));
  }
);

router.patch('/:orgId/sso/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.updateSsoConnection(req.orgId, req.user.id, req.params.id, req.body));
});

router.delete('/:orgId/sso/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.deleteSsoConnection(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
});

// ----------------------------------------------------------------- SCIM ---
router.get('/:orgId/scim-tokens', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.json(await svc.listScimTokens(req.orgId, req.user.id));
});
router.post('/:orgId/scim-tokens', requireOrgContext, requireRole('admin'), async (req, res) => {
  res.status(201).json(await svc.createScimToken(req.orgId, req.user.id));
});
router.delete('/:orgId/scim-tokens/:id', requireOrgContext, requireRole('admin'), async (req, res) => {
  await svc.revokeScimToken(req.orgId, req.user.id, req.params.id);
  res.status(204).send();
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
