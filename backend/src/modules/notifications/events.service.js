/**
 * Central Event-Driven Notification Processing Service for AnimatePro
 * Ingests events from User Management, Animation Studio, AI Creative Suite,
 * Render Engine, Billing, and Security, routing them through preferences to delivery channels.
 */
const { serviceQuery } = require('../../db/context');
const { resolveAllowedChannels } = require('./preferences.service');
const { deliverInApp, deliverEmail, deliverWebhook } = require('./delivery.service');
const logger = require('../../config/logger');

// Recent event deduplication cache: Set<fingerprint> with TTL
const recentEventCache = new Map();
const DEDUP_TTL_MS = 10000; // 10 seconds

function getEventFingerprint(eventType, userId, resourceId) {
  return `${eventType}:${userId || 'anon'}:${resourceId || 'none'}`;
}

/**
 * Dispatch an application event through the central notification pipeline
 */
async function dispatchAppEvent({
  eventType,
  orgId = null,
  userId = null,
  actorId = null,
  title,
  description = null,
  category = 'general',
  priority = 'normal',
  resourceType = null,
  resourceId = null,
  actionUrl = null,
  payload = {},
  metadata = {},
}) {
  try {
    // 1. Deduplication check
    const fingerprint = getEventFingerprint(eventType, userId, resourceId);
    const now = Date.now();
    if (recentEventCache.has(fingerprint)) {
      const prevTime = recentEventCache.get(fingerprint);
      if (now - prevTime < DEDUP_TTL_MS) {
        logger.info(`Duplicate event suppressed: ${fingerprint}`);
        return null;
      }
    }
    recentEventCache.set(fingerprint, now);

    // Clean old fingerprints occasionally
    if (recentEventCache.size > 2000) {
      for (const [k, v] of recentEventCache.entries()) {
        if (now - v > DEDUP_TTL_MS) recentEventCache.delete(k);
      }
    }

    // 2. Persist event into app.notification_events
    const { rows: eventRows } = await serviceQuery(
      `INSERT INTO app.notification_events (
        event_type, org_id, user_id, actor_id, title, description, category,
        priority, resource_type, resource_id, action_url, payload, metadata, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now())
      RETURNING *`,
      [
        eventType,
        orgId,
        userId,
        actorId,
        title,
        description,
        category,
        priority,
        resourceType,
        resourceId,
        actionUrl,
        JSON.stringify(payload),
        JSON.stringify(metadata),
      ]
    );

    const eventRecord = eventRows[0];

    // 3. Resolve user channels via Preference Engine (if targeted to a user)
    let channels = { inApp: true, email: true, push: false, webhook: true, isSuppressed: false };
    if (userId) {
      channels = await resolveAllowedChannels(userId, category, priority);
    }

    const deliveryPromises = [];

    // 4. In-App delivery
    if (userId && channels.inApp) {
      deliveryPromises.push(
        deliverInApp({
          userId,
          eventId: eventRecord.id,
          title,
          description,
          category,
          priority,
          actionUrl,
          resourceType,
          resourceId,
          payload,
        }).catch((err) => logger.error('In-App delivery error', { error: err.message }))
      );
    }

    // 5. Email delivery
    if (userId && channels.email) {
      deliveryPromises.push(
        deliverEmail({
          userId,
          eventId: eventRecord.id,
          templateSlug: eventType.replace(/\./g, '_'),
          title,
          description,
          category,
          variables: { ...payload, title, description, action_url: actionUrl },
        }).catch((err) => logger.error('Email delivery error', { error: err.message }))
      );
    }

    // 6. Webhook delivery to subscribed organization endpoints
    if (orgId && channels.webhook) {
      deliveryPromises.push(
        deliverWebhook({
          orgId,
          eventType,
          data: { ...payload, title, description, resourceType, resourceId },
          eventId: eventRecord.id,
        }).catch((err) => logger.error('Webhook delivery error', { error: err.message }))
      );
    }

    await Promise.allSettled(deliveryPromises);

    return eventRecord;
  } catch (err) {
    logger.error('Failed to dispatch application event', { eventType, error: err.message });
    return null;
  }
}

module.exports = {
  dispatchAppEvent,
};
