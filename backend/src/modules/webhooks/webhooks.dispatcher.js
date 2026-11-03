const crypto = require('crypto');
const { serviceQuery } = require('../../db/context');
const { assertResolvesPublic } = require('../../utils/ssrf');
const logger = require('../../config/logger');

const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [0, 1000, 3000];
const REQUEST_TIMEOUT_MS = 5000;
// Dev/test escape hatch ONLY: lets a local receiver be targeted. Must stay
// false in production or the SSRF guard is bypassed.
const ALLOW_PRIVATE = process.env.WEBHOOK_ALLOW_PRIVATE_TARGETS === 'true';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Signature scheme (documented for webhook consumers):
 *   X-AnimatePro-Signature: sha256=<hex HMAC-SHA256(body)>
 * The HMAC key is hex(SHA-256(signingSecret)). The database only ever stores
 * SHA-256(signingSecret) (never the raw secret), so that digest is what the
 * server can sign with; a consumer who holds the raw secret derives the same
 * key with sha256(secret).hexdigest() and verifies the signature.
 */
function sign(bodyString, secretHashBuffer) {
  const key = Buffer.from(secretHashBuffer).toString('hex');
  return 'sha256=' + crypto.createHmac('sha256', key).update(bodyString).digest('hex');
}

async function attemptDelivery(delivery, hook) {
  const body = JSON.stringify(delivery.payload);
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await sleep(BACKOFF_MS[attempt - 1]);
    let status = null;
    try {
      if (!ALLOW_PRIVATE) await assertResolvesPublic(hook.url);
      const res = await fetch(hook.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'AnimatePro-Webhooks/1.0',
          'X-AnimatePro-Event': delivery.event_type,
          'X-AnimatePro-Delivery': delivery.id,
          'X-AnimatePro-Signature': sign(body, hook.signing_secret_hash),
        },
        body,
        redirect: 'manual', // never follow redirects: a 30x to an internal host is an SSRF bypass
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      status = res.status;
    } catch (err) {
      logger.warn('Webhook delivery attempt failed', { deliveryId: delivery.id, attempt, error: err.message });
    }

    const ok = status !== null && status >= 200 && status < 300;
    await serviceQuery(
      `UPDATE app.webhook_deliveries
       SET attempt_count = $1, response_status = $2, delivered_at = CASE WHEN $3 THEN now() ELSE NULL END
       WHERE id = $4`,
      [attempt, status, ok, delivery.id]
    );
    if (ok) return;
    // 4xx (except 408/429) means the receiver rejected it; retrying won't help.
    if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) return;
  }
}

/** Records a delivery row for every active webhook subscribed to eventType
 *  (an empty event_types array means "all events"), then delivers in the
 *  background so the API response that triggered the event is never delayed.
 *  Best-effort: dispatch problems never fail the originating request. */
async function enqueueWebhookEvent(orgId, eventType, data) {
  try {
    const { rows: hooks } = await serviceQuery(
      `SELECT id, url, signing_secret_hash FROM app.webhooks
       WHERE org_id = $1 AND is_active = true AND (cardinality(event_types) = 0 OR $2 = ANY(event_types))`,
      [orgId, eventType]
    );
    for (const hook of hooks) {
      const envelope = { id: crypto.randomUUID(), type: eventType, createdAt: new Date().toISOString(), data };
      const { rows } = await serviceQuery(
        `INSERT INTO app.webhook_deliveries (webhook_id, event_type, payload) VALUES ($1, $2, $3) RETURNING *`,
        [hook.id, eventType, JSON.stringify(envelope)]
      );
      setImmediate(() => {
        attemptDelivery(rows[0], hook).catch((err) => logger.error('Webhook delivery crashed', { error: err.message }));
      });
    }
  } catch (err) {
    logger.warn('Failed to enqueue webhook event', { orgId, eventType, error: err.message });
  }
}

module.exports = { enqueueWebhookEvent, sign };
