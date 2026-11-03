const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext, requireRole } = require('../../middleware/orgContext');
const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

// Public plan catalog — no auth required (needed to render a public pricing page).
router.get('/plans', async (req, res) => {
  const { rows } = await serviceQuery(`SELECT * FROM app.plans WHERE is_active = true ORDER BY monthly_price_cents NULLS LAST`);
  res.json(rows);
});

router.use('/organizations/:orgId/subscription', requireAuth, requireOrgContext);
router.use('/organizations/:orgId/invoices', requireAuth, requireOrgContext);

router.get('/organizations/:orgId/subscription', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(
      `SELECT s.*, p.key AS plan_key, p.display_name AS plan_name, p.monthly_price_cents,
              p.ai_generation_limit, p.export_minutes_limit, p.storage_limit_mb, p.seat_limit
       FROM app.subscriptions s JOIN app.plans p ON p.id = s.plan_id WHERE s.org_id = $1`,
      [req.orgId]
    )
  );
  if (rows.length === 0) throw ApiError.notFound('No subscription found for this organization.');
  res.json(rows[0]);
});

router.patch(
  '/organizations/:orgId/subscription',
  requireRole('owner'),
  validate({ body: z.object({ planKey: z.enum(['starter', 'pro', 'studio', 'enterprise']) }) }),
  async (req, res) => {
    if (req.body.planKey === 'enterprise') {
      throw ApiError.forbidden('Enterprise plans are provisioned by our sales team. Please contact sales.');
    }
    const result = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      const plan = await client.query(`SELECT id, monthly_price_cents, currency, seat_limit FROM app.plans WHERE key = $1 AND is_active = true`, [req.body.planKey]);
      if (plan.rows.length === 0) throw ApiError.badRequest('Unknown plan.');
      const p = plan.rows[0];

      // Refuse a downgrade that would leave the org over the new plan's seat cap.
      if (p.seat_limit !== null) {
        const members = await client.query(`SELECT count(*)::int AS c FROM app.organization_members WHERE org_id = $1`, [req.orgId]);
        if (members.rows[0].c > p.seat_limit) {
          throw ApiError.conflict(`This plan allows ${p.seat_limit} seat(s) but the organization has ${members.rows[0].c} members. Remove members first.`);
        }
      }

      const { rows } = await client.query(
        `UPDATE app.subscriptions SET plan_id = $1, status = 'active' WHERE org_id = $2 RETURNING *`,
        [p.id, req.orgId]
      );
      if (rows.length === 0) throw ApiError.notFound('No subscription found for this organization.');

      // NOTE: payment processing is stubbed in this reference backend -- the
      // plan changes immediately and a 'paid' invoice is recorded. In
      // production, the payment provider's webhook (invoice.paid) would
      // create/settle this row instead.
      if (p.monthly_price_cents && p.monthly_price_cents > 0) {
        await client.query(
          `INSERT INTO app.invoices (org_id, subscription_id, amount_due_cents, currency, status, period_start, period_end, paid_at)
           VALUES ($1, $2, $3, $4, 'paid', $5, $6, now())`,
          [req.orgId, rows[0].id, p.monthly_price_cents, p.currency, rows[0].current_period_start, rows[0].current_period_end]
        );
      }
      return rows[0];
    });
    await logAction({ orgId: req.orgId, actorUserId: req.user.id, action: 'subscription.plan_changed', targetType: 'subscription', targetId: result.id, metadata: { newPlan: req.body.planKey } });
    res.json(result);
  }
);

router.get('/organizations/:orgId/invoices', async (req, res) => {
  const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, (client) =>
    client.query(`SELECT * FROM app.invoices WHERE org_id = $1 ORDER BY issued_at DESC LIMIT 100`, [req.orgId])
  );
  res.json(rows);
});

module.exports = router;
