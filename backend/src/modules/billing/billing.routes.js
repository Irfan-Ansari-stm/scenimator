const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext, requireRole } = require('../../middleware/orgContext');
const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const billingService = require('./billing.service');

// Helper to resolve orgId from param, header, query, or user's active membership
async function resolveOrgId(req) {
  if (req.params.orgId) return req.params.orgId;
  if (req.headers['x-org-id']) return req.headers['x-org-id'];
  if (req.query.orgId) return req.query.orgId;
  if (req.user?.id) {
    const { rows } = await serviceQuery(
      `SELECT org_id FROM app.organization_members WHERE user_id = $1 ORDER BY joined_at ASC LIMIT 1`,
      [req.user.id]
    );
    if (rows.length > 0) return rows[0].org_id;
  }
  const { rows } = await serviceQuery(`SELECT id FROM app.organizations ORDER BY created_at ASC LIMIT 1`);
  return rows[0]?.id || null;
}

// Permission helpers
function canManageBilling(req) {
  return (
    req.user?.isSuperAdmin ||
    req.user?.isPlatformAdmin ||
    req.user?.permissions?.includes('billing.plans.manage') ||
    req.user?.permissions?.includes('billing.subscriptions.manage') ||
    req.user?.permissions?.includes('admin.access')
  );
}

// =============================================================================
// 1. PLANS & PRICING
// =============================================================================

// Public plan catalog (can be viewed by unauthenticated visitors or dashboard)
router.get('/plans', async (req, res, next) => {
  try {
    const plans = await billingService.listPlans(req.query);
    res.json(plans);
  } catch (err) {
    next(err);
  }
});

// Plan metrics and stats
router.get('/plans/stats', requireAuth, async (req, res, next) => {
  try {
    const stats = await billingService.getPlanStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

// Plan details by ID or Key
router.get('/plans/:id', async (req, res, next) => {
  try {
    const plan = await billingService.getPlanDetails(req.params.id);
    res.json(plan);
  } catch (err) {
    next(err);
  }
});

// Create new plan (admin only)
router.post(
  '/plans',
  requireAuth,
  validate({
    body: z.object({
      key: z.string().min(2),
      displayName: z.string().min(2),
      monthlyPriceCents: z.number().int().min(0).nullable().optional(),
      annualPriceCents: z.number().int().min(0).nullable().optional(),
      currency: z.string().default('usd').optional(),
      description: z.string().optional(),
      trialDays: z.number().int().min(0).optional(),
      aiGenerationLimit: z.number().int().nullable().optional(),
      exportMinutesLimit: z.number().int().nullable().optional(),
      storageLimitMb: z.number().int().nullable().optional(),
      renderQuotaMinutes: z.number().int().nullable().optional(),
      maxResolution: z.string().optional(),
      seatLimit: z.number().int().nullable().optional(),
      workspaceLimit: z.number().int().nullable().optional(),
      supportLevel: z.string().optional(),
      features: z.array(z.string()).optional(),
      isPublic: z.boolean().optional(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const plan = await billingService.createPlan(req.body, req.user.id);
      res.status(201).json(plan);
    } catch (err) {
      next(err);
    }
  }
);

// Update plan
router.patch(
  '/plans/:id',
  requireAuth,
  async (req, res, next) => {
    try {
      const updated = await billingService.updatePlan(req.params.id, req.body, req.user.id);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

// Duplicate plan
router.post(
  '/plans/:id/duplicate',
  requireAuth,
  async (req, res, next) => {
    try {
      const duplicated = await billingService.duplicatePlan(req.params.id, req.body || {}, req.user.id);
      res.status(201).json(duplicated);
    } catch (err) {
      next(err);
    }
  }
);

// Delete plan
router.delete(
  '/plans/:id',
  requireAuth,
  async (req, res, next) => {
    try {
      const result = await billingService.deletePlan(req.params.id, req.user.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 2. SUBSCRIPTION MANAGEMENT
// =============================================================================

// Get current active subscription for current org
router.get('/subscription', requireAuth, async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    if (!orgId) throw ApiError.badRequest('No organization found.');

    const { rows } = await serviceQuery(
      `SELECT s.*, p.key AS plan_key, p.display_name AS plan_name, p.monthly_price_cents,
              p.annual_price_cents, p.currency, p.ai_generation_limit, p.export_minutes_limit,
              p.storage_limit_mb, p.render_quota_minutes, p.max_resolution, p.seat_limit,
              p.workspace_limit, p.support_level, p.features
       FROM app.subscriptions s
       JOIN app.plans p ON p.id = s.plan_id
       WHERE s.org_id = $1
       ORDER BY s.created_at DESC LIMIT 1`,
      [orgId]
    );

    if (rows.length === 0) {
      // Auto-provision starter if none exists
      const starterPlan = await serviceQuery(`SELECT id FROM app.plans WHERE key = 'starter' LIMIT 1`);
      if (starterPlan.rows.length > 0) {
        await serviceQuery(
          `INSERT INTO app.subscriptions (org_id, plan_id, status, current_period_start, current_period_end)
           VALUES ($1, $2, 'active', now(), now() + interval '30 days')
           ON CONFLICT DO NOTHING`,
          [orgId, starterPlan.rows[0].id]
        );
        const refetch = await serviceQuery(
          `SELECT s.*, p.key AS plan_key, p.display_name AS plan_name, p.monthly_price_cents,
                  p.annual_price_cents, p.currency, p.ai_generation_limit, p.export_minutes_limit,
                  p.storage_limit_mb, p.render_quota_minutes, p.max_resolution, p.seat_limit,
                  p.workspace_limit, p.support_level, p.features
           FROM app.subscriptions s
           JOIN app.plans p ON p.id = s.plan_id
           WHERE s.org_id = $1 LIMIT 1`,
          [orgId]
        );
        return res.json(refetch.rows[0] || null);
      }
      return res.status(404).json({ error: 'No subscription found.' });
    }

    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Subscribe / Change plan
router.post(
  '/subscribe',
  requireAuth,
  validate({
    body: z.object({
      planKey: z.string(),
      billingInterval: z.enum(['month', 'year']).optional().default('month'),
      promoCode: z.string().optional().nullable(),
      orgId: z.string().uuid().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const orgId = req.body.orgId || await resolveOrgId(req);
      if (!orgId) throw ApiError.badRequest('Organization context is required.');

      const result = await billingService.subscribeToPlan(
        orgId,
        req.body.planKey,
        {
          billingInterval: req.body.billingInterval,
          promoCode: req.body.promoCode,
        },
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Cancel subscription
router.post(
  '/subscription/cancel',
  requireAuth,
  async (req, res, next) => {
    try {
      const orgId = req.body?.orgId || await resolveOrgId(req);
      const sub = await serviceQuery(`SELECT id FROM app.subscriptions WHERE org_id = $1 LIMIT 1`, [orgId]);
      if (sub.rows.length === 0) throw ApiError.notFound('Subscription not found.');

      const result = await billingService.cancelSubscription(
        sub.rows[0].id,
        req.body?.immediately === true,
        req.body?.reason || 'User canceled via dashboard',
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Resume subscription
router.post(
  '/subscription/resume',
  requireAuth,
  async (req, res, next) => {
    try {
      const orgId = req.body?.orgId || await resolveOrgId(req);
      const sub = await serviceQuery(`SELECT id FROM app.subscriptions WHERE org_id = $1 LIMIT 1`, [orgId]);
      if (sub.rows.length === 0) throw ApiError.notFound('Subscription not found.');

      const result = await billingService.resumeSubscription(sub.rows[0].id, req.user.id);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 3. INVOICES & RECEIPTS
// =============================================================================

router.get('/invoices/stats', requireAuth, async (req, res, next) => {
  try {
    const orgId = req.user?.isSuperAdmin ? null : await resolveOrgId(req);
    const stats = await billingService.getInvoiceStats(orgId);
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

router.get('/invoices', requireAuth, async (req, res, next) => {
  try {
    const orgId = req.user?.isSuperAdmin && req.query.allOrgs === 'true'
      ? null
      : await resolveOrgId(req);

    const result = await billingService.listInvoices({
      ...req.query,
      orgId: orgId || req.query.orgId,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/invoices/:id', requireAuth, async (req, res, next) => {
  try {
    const invoice = await billingService.getInvoiceDetails(req.params.id);
    res.json(invoice);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/invoices',
  requireAuth,
  validate({
    body: z.object({
      orgId: z.string().uuid().optional(),
      customerName: z.string().optional(),
      customerEmail: z.string().email().optional(),
      lineItems: z.array(
        z.object({
          description: z.string(),
          quantity: z.number().positive(),
          unitPriceCents: z.number().int().min(0),
        })
      ),
      taxCents: z.number().int().min(0).optional(),
      discountCents: z.number().int().min(0).optional(),
      currency: z.string().optional(),
      dueDateDays: z.number().int().positive().optional(),
      notes: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const orgId = req.body.orgId || await resolveOrgId(req);
      const invoice = await billingService.generateInvoice(orgId, req.body, req.user.id);
      res.status(201).json(invoice);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/invoices/:id/refund',
  requireAuth,
  validate({
    body: z.object({
      amountCents: z.number().int().positive().optional(),
      reason: z.string().min(3),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await billingService.processRefund(
        req.params.id,
        req.body.amountCents || null,
        req.body.reason,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 4. USAGE & QUOTA METERING
// =============================================================================

router.get('/usage/stats', requireAuth, async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    const stats = await billingService.getBillingUsageStats(orgId);
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

router.get('/usage/history', requireAuth, async (req, res, next) => {
  try {
    const orgId = await resolveOrgId(req);
    const history = await billingService.getUsageHistory({
      ...req.query,
      orgId,
    });
    res.json(history);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/usage/adjust',
  requireAuth,
  validate({
    body: z.object({
      orgId: z.string().uuid().optional(),
      metricType: z.enum(['ai_credits', 'render_minutes', 'storage_mb']),
      adjustmentDelta: z.number(),
      reason: z.string().min(3),
    }),
  }),
  async (req, res, next) => {
    try {
      const orgId = req.body.orgId || await resolveOrgId(req);
      const result = await billingService.adjustQuotaOrCredits(
        orgId,
        req.body.metricType,
        req.body.adjustmentDelta,
        req.body.reason,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 5. PAYMENT GATEWAYS & STRIPE
// =============================================================================

router.get('/gateways/config', requireAuth, async (req, res, next) => {
  try {
    const config = await billingService.getPaymentGatewayConfig();
    res.json(config);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/gateways/:key',
  requireAuth,
  async (req, res, next) => {
    try {
      const updated = await billingService.updatePaymentGateway(
        req.params.key,
        req.body,
        req.user.id
      );
      res.json(updated);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/gateways/:key/test',
  requireAuth,
  async (req, res, next) => {
    try {
      const testResult = await billingService.testGatewayConnection(req.params.key);
      res.json(testResult);
    } catch (err) {
      next(err);
    }
  }
);

// Webhook endpoint (unauthenticated, signature-verified in production)
router.post('/webhooks/stripe', async (req, res, next) => {
  try {
    const signature = req.headers['stripe-signature'];
    const result = await billingService.handleStripeWebhook(req.body, signature);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// =============================================================================
// 6. ENTERPRISE LICENSING
// =============================================================================

router.get('/licenses/stats', requireAuth, async (req, res, next) => {
  try {
    const stats = await billingService.getLicenseStats();
    res.json(stats);
  } catch (err) {
    next(err);
  }
});

router.get('/licenses', requireAuth, async (req, res, next) => {
  try {
    const result = await billingService.listLicenses(req.query);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/licenses/:id', requireAuth, async (req, res, next) => {
  try {
    const license = await billingService.getLicenseDetails(req.params.id);
    res.json(license);
  } catch (err) {
    next(err);
  }
});

router.post(
  '/licenses',
  requireAuth,
  validate({
    body: z.object({
      name: z.string().min(2),
      contractNumber: z.string().optional(),
      orgId: z.string().uuid(),
      totalSeats: z.number().int().positive(),
      startsAt: z.string().optional(),
      expiresAt: z.string().optional(),
      annualValueCents: z.number().int().min(0).optional(),
      dedicatedSupport: z.boolean().optional(),
      customSla: z.boolean().optional(),
      notes: z.string().optional(),
      features: z.array(z.string()).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const license = await billingService.createLicense(req.body, req.user.id);
      res.status(201).json(license);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/licenses/:id/seats',
  requireAuth,
  validate({
    body: z.object({
      userId: z.string().uuid(),
      seatRole: z.enum(['admin', 'editor', 'viewer']).optional().default('editor'),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await billingService.assignLicenseSeat(
        req.params.id,
        req.body.userId,
        req.body.seatRole,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/licenses/:id/seats/:userId',
  requireAuth,
  async (req, res, next) => {
    try {
      const result = await billingService.revokeLicenseSeat(
        req.params.id,
        req.params.userId,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/licenses/:id/renew',
  requireAuth,
  validate({
    body: z.object({
      extensionMonths: z.number().int().positive().optional().default(12),
      addedSeats: z.number().int().optional().default(0),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await billingService.renewLicense(
        req.params.id,
        req.body.extensionMonths,
        req.body.addedSeats,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/licenses/:id/revoke',
  requireAuth,
  validate({
    body: z.object({
      reason: z.string().min(3),
    }),
  }),
  async (req, res, next) => {
    try {
      const result = await billingService.revokeLicense(
        req.params.id,
        req.body.reason,
        req.user.id
      );
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

// =============================================================================
// 7. LEGACY / BACKWARD-COMPATIBLE ENDPOINTS
// =============================================================================

router.get('/organizations/:orgId/subscription', requireAuth, requireOrgContext, async (req, res, next) => {
  try {
    const { rows } = await serviceQuery(
      `SELECT s.*, p.key AS plan_key, p.display_name AS plan_name, p.monthly_price_cents,
              p.ai_generation_limit, p.export_minutes_limit, p.storage_limit_mb, p.seat_limit
       FROM app.subscriptions s JOIN app.plans p ON p.id = s.plan_id WHERE s.org_id = $1`,
      [req.orgId]
    );
    if (rows.length === 0) throw ApiError.notFound('No subscription found for this organization.');
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/organizations/:orgId/subscription',
  requireAuth,
  requireOrgContext,
  requireRole('owner'),
  validate({ body: z.object({ planKey: z.string() }) }),
  async (req, res, next) => {
    try {
      const result = await billingService.subscribeToPlan(req.orgId, req.body.planKey, {}, req.user.id);
      res.json(result.subscription);
    } catch (err) {
      next(err);
    }
  }
);

router.get('/organizations/:orgId/invoices', requireAuth, requireOrgContext, async (req, res, next) => {
  try {
    const { rows } = await serviceQuery(
      `SELECT * FROM app.invoices WHERE org_id = $1 ORDER BY issued_at DESC LIMIT 100`,
      [req.orgId]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
