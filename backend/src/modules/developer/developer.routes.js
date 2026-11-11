const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const developerService = require('./developer.service');
const { serviceQuery } = require('../../db/context');

// Helper to resolve effective organization ID
async function resolveOrgId(req) {
  if (req.query.orgId) return req.query.orgId;
  if (req.body?.orgId) return req.body.orgId;
  if (req.user?.orgId) return req.user.orgId;

  // Fallback to first organization user belongs to or first organization in database
  if (req.user?.id) {
    const { rows: memRows } = await serviceQuery(
      `SELECT org_id FROM app.organization_members WHERE user_id = $1 LIMIT 1`,
      [req.user.id]
    );
    if (memRows.length > 0) return memRows[0].org_id;
  }

  const { rows } = await serviceQuery(`SELECT id FROM app.organizations ORDER BY created_at ASC LIMIT 1`);
  return rows[0]?.id || '00000000-0000-0000-0000-000000000000';
}

function resolveActorUserId(req) {
  if (req.user?.id && req.user.id !== '00000000-0000-0000-0000-000000000000') {
    return req.user.id;
  }
  return null;
}

// -----------------------------------------------------------------------------
// PUBLIC OPENAPI SPECIFICATION (No authentication needed for spec view)
// -----------------------------------------------------------------------------
router.get(['/openapi.json', '/openapi'], (req, res) => {
  const spec = developerService.generateOpenApiSpec();
  res.status(200).json(spec);
});

// Require Auth for all developer management routes
router.use(requireAuth);

// =============================================================================
// 1. API KEYS & CREDENTIALS
// =============================================================================

router.get('/keys/stats', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const stats = await developerService.getApiKeyStats(orgId);
  res.status(200).json(stats);
});

router.get('/keys/scopes', (req, res) => {
  res.status(200).json(developerService.SUPPORTED_SCOPES);
});

router.get('/keys', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const result = await developerService.listApiKeys(orgId, req.query);
  res.status(200).json(result);
});

router.post(
  '/keys',
  validate({
    body: z.object({
      name: z.string().min(1).max(128),
      environment: z.enum(['live', 'test']).optional().default('live'),
      workspaceId: z.string().uuid().optional().nullable(),
      scopes: z.array(z.string()).min(1, 'At least one permission scope is required'),
      expiresInDays: z.number().int().min(1).max(1000).optional().default(365),
      rateLimitRpm: z.number().int().min(10).max(5000).optional().default(120),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const result = await developerService.createApiKey(orgId, req.body, actorId);
    res.status(201).json(result);
  }
);

router.get('/keys/:keyId', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const details = await developerService.getApiKeyDetails(orgId, req.params.keyId);
  res.status(200).json(details);
});

router.patch(
  '/keys/:keyId',
  validate({
    body: z.object({
      name: z.string().min(1).max(128).optional(),
      scopes: z.array(z.string()).optional(),
      rateLimitRpm: z.number().int().min(10).max(5000).optional(),
      workspaceId: z.string().uuid().optional().nullable(),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const updated = await developerService.updateApiKey(orgId, req.params.keyId, req.body, actorId);
    res.status(200).json(updated);
  }
);

router.post('/keys/:keyId/rotate', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const rotated = await developerService.rotateApiKey(orgId, req.params.keyId, actorId);
  res.status(200).json(rotated);
});

router.post(
  '/keys/:keyId/revoke',
  validate({
    body: z.object({
      reason: z.string().max(255).optional(),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const revoked = await developerService.revokeApiKey(orgId, req.params.keyId, req.body?.reason, actorId);
    res.status(200).json(revoked);
  }
);

router.delete('/keys/:keyId', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const result = await developerService.deleteApiKey(orgId, req.params.keyId, actorId);
  res.status(200).json(result);
});

// =============================================================================
// 2. WEBHOOKS & DISPATCHER
// =============================================================================

router.get('/webhooks/stats', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const stats = await developerService.getWebhookStats(orgId);
  res.status(200).json(stats);
});

router.get('/webhooks/events', (req, res) => {
  res.status(200).json(developerService.SUPPORTED_EVENTS);
});

router.get('/webhooks', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const webhooks = await developerService.listWebhooks(orgId);
  res.status(200).json(webhooks);
});

router.post(
  '/webhooks',
  validate({
    body: z.object({
      url: z.string().url('A valid URL is required'),
      description: z.string().max(255).optional(),
      workspaceId: z.string().uuid().optional().nullable(),
      eventTypes: z.array(z.string()).min(1, 'Select at least one event type'),
      retryLimit: z.number().int().min(1).max(10).optional().default(5),
      timeoutSeconds: z.number().int().min(3).max(60).optional().default(15),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const created = await developerService.createWebhook(orgId, req.body, actorId);
    res.status(201).json(created);
  }
);

router.get('/webhooks/deliveries', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const result = await developerService.listWebhookDeliveries(orgId, 'all', req.query);
  res.status(200).json(result);
});

router.post('/webhooks/deliveries/:deliveryId/retry', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const retried = await developerService.retryWebhookDelivery(orgId, req.params.deliveryId, actorId);
  res.status(200).json(retried);
});

router.get('/webhooks/:webhookId', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const details = await developerService.getWebhookDetails(orgId, req.params.webhookId);
  res.status(200).json(details);
});

router.patch(
  '/webhooks/:webhookId',
  validate({
    body: z.object({
      url: z.string().url().optional(),
      description: z.string().max(255).optional(),
      eventTypes: z.array(z.string()).optional(),
      isActive: z.boolean().optional(),
      retryLimit: z.number().int().min(1).max(10).optional(),
      timeoutSeconds: z.number().int().min(3).max(60).optional(),
      workspaceId: z.string().uuid().optional().nullable(),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const updated = await developerService.updateWebhook(orgId, req.params.webhookId, req.body, actorId);
    res.status(200).json(updated);
  }
);

router.post('/webhooks/:webhookId/rotate-secret', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const rotated = await developerService.rotateWebhookSecret(orgId, req.params.webhookId, actorId);
  res.status(200).json(rotated);
});

router.post(
  '/webhooks/:webhookId/test',
  validate({
    body: z.object({
      eventType: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const orgId = await resolveOrgId(req);
    const actorId = resolveActorUserId(req);
    const result = await developerService.testWebhookEndpoint(
      orgId,
      req.params.webhookId,
      req.body?.eventType || 'project.created',
      actorId
    );
    res.status(200).json(result);
  }
);

router.delete('/webhooks/:webhookId', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const result = await developerService.deleteWebhook(orgId, req.params.webhookId, actorId);
  res.status(200).json(result);
});

router.get('/webhooks/:webhookId/deliveries', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const result = await developerService.listWebhookDeliveries(orgId, req.params.webhookId, req.query);
  res.status(200).json(result);
});

// =============================================================================
// 3. API EXPLORER
// =============================================================================

router.post(
  '/explorer/execute',
  validate({
    body: z.object({
      endpoint: z.string().min(1),
      method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).default('GET'),
      headers: z.record(z.string()).optional(),
      body: z.any().optional(),
    }),
  }),
  async (req, res) => {
    const result = await developerService.executeApiExplorerRequest(req.user, req.body);
    res.status(200).json(result);
  }
);

// =============================================================================
// 4. RATE LIMITS & QUOTAS
// =============================================================================

router.get('/rate-limits/stats', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const stats = await developerService.getRateLimitStats(orgId);
  res.status(200).json(stats);
});

router.get('/rate-limits/policies', async (req, res) => {
  const policies = await developerService.listRateLimitPolicies();
  res.status(200).json(policies);
});

router.patch(
  '/rate-limits/policies/:policyId',
  validate({
    body: z.object({
      requestsPerMinute: z.number().int().min(1).max(50000).optional(),
      requestsPerHour: z.number().int().min(10).max(500000).optional(),
      requestsPerDay: z.number().int().min(100).max(5000000).optional(),
      monthlyQuota: z.number().int().min(1000).max(50000000).optional(),
      burstLimit: z.number().int().min(1).max(1000).optional(),
      isActive: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const actorId = resolveActorUserId(req);
    const updated = await developerService.updateRateLimitPolicy(req.params.policyId, req.body, actorId);
    res.status(200).json(updated);
  }
);

router.get('/rate-limits/usage', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const timeRange = req.query.timeRange || '7d';
  const usage = await developerService.getOrgRateLimitUsage(orgId, timeRange);
  res.status(200).json(usage);
});

module.exports = router;
