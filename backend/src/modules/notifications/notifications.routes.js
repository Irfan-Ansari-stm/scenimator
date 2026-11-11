const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const { verifyAccessToken } = require('../../utils/jwt');

const notificationsService = require('./notifications.service');
const preferencesService = require('./preferences.service');
const announcementsService = require('./announcements.service');
const logsService = require('./logs.service');
const { registerClient } = require('./realtime.service');
const { dispatchAppEvent } = require('./events.service');

// =============================================================================
// REAL-TIME NOTIFICATION STREAM (SSE)
// Supports token via Authorization header or query parameter ?token=
// =============================================================================
router.get(['/notifications/stream', '/stream'], async (req, res) => {
  let user = null;
  const headerToken = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;
  const queryToken = req.query.token;
  const token = headerToken || queryToken;

  if (token) {
    try {
      const payload = verifyAccessToken(token);
      user = { id: payload.sub, email: payload.email };
    } catch {}
  } else if (req.user) {
    user = req.user;
  }

  if (!user) {
    return res.status(401).json({ error: 'Authentication required for notification stream' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  registerClient(user.id, res);
});

// =============================================================================
// 1. NOTIFICATION CENTER STATIC SUB-ROUTES (Must precede :id)
// =============================================================================

// Get unread notification count
router.get(['/notifications/unread-count', '/unread-count'], requireAuth, async (req, res) => {
  const result = await notificationsService.getUnreadCount(req.user.id);
  res.status(200).json(result);
});

// Notification center KPI summary stats
router.get(['/notifications/stats'], requireAuth, async (req, res) => {
  const stats = await notificationsService.getNotificationStats(req.user.id);
  res.status(200).json(stats);
});

// Mark all as read
router.patch(['/notifications/read-all', '/read-all'], requireAuth, async (req, res) => {
  const result = await notificationsService.markAllAsRead(req.user.id);
  res.status(200).json(result);
});

// Bulk delete notifications
router.post(
  ['/notifications/bulk-delete', '/bulk-delete'],
  requireAuth,
  validate({ body: z.object({ ids: z.array(z.string().uuid()) }) }),
  async (req, res) => {
    const result = await notificationsService.bulkDeleteNotifications(req.body.ids, req.user.id);
    res.status(200).json(result);
  }
);

// Trigger a test application notification event
router.post(
  ['/notifications/test-event'],
  requireAuth,
  validate({
    body: z.object({
      category: z.enum(['security', 'render', 'ai', 'billing', 'projects', 'organization', 'assets']).optional().default('render'),
      title: z.string().min(1).max(255),
      description: z.string().optional(),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional().default('normal'),
      actionUrl: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const event = await dispatchAppEvent({
      eventType: `app.${req.body.category}.test_alert`,
      userId: req.user.id,
      actorId: req.user.id,
      title: req.body.title,
      description: req.body.description || `Test notification triggered from dashboard console.`,
      category: req.body.category,
      priority: req.body.priority,
      actionUrl: req.body.actionUrl || '/notifications/center',
      payload: { test: true, timestamp: new Date().toISOString() },
    });
    res.status(201).json({ success: true, event });
  }
);

// =============================================================================
// 2. ALERT PREFERENCES ENDPOINTS (Must precede :id)
// =============================================================================

// Get full alert preferences
router.get(['/notifications/preferences', '/preferences'], requireAuth, async (req, res) => {
  const prefs = await preferencesService.getUserPreferences(req.user.id);
  res.status(200).json(prefs);
});

// Update alert preferences
router.put(['/notifications/preferences', '/preferences'], requireAuth, async (req, res) => {
  const updated = await preferencesService.updateUserPreferences(req.user.id, req.body);
  res.status(200).json(updated);
});

// Reset alert preferences to defaults
router.post(['/notifications/preferences/reset', '/preferences/reset'], requireAuth, async (req, res) => {
  const reset = await preferencesService.resetUserPreferences(req.user.id);
  res.status(200).json(reset);
});

// Legacy backwards compatibility for /api/notification-preferences
router.get('/notification-preferences', requireAuth, async (req, res) => {
  const prefs = await preferencesService.getUserPreferences(req.user.id);
  const legacy = prefs.categories.map((c) => ({
    notificationType: c.categoryId,
    isEnabled: c.inApp || c.email,
  }));
  res.status(200).json(legacy);
});

router.patch('/notification-preferences/:type', requireAuth, async (req, res) => {
  const type = req.params.type;
  const isEnabled = Boolean(req.body.isEnabled);
  await preferencesService.updateUserPreferences(req.user.id, {
    categories: [{ categoryId: type, inApp: isEnabled, email: isEnabled }],
  });
  res.status(200).json({ notificationType: type, isEnabled });
});

// =============================================================================
// 3. SYSTEM ANNOUNCEMENTS ENDPOINTS (Must precede :id)
// =============================================================================

// Announcement KPI stats
router.get(['/announcements/stats', '/notifications/announcements/stats'], requireAuth, async (req, res) => {
  const stats = await announcementsService.getAnnouncementStats(req.user);
  res.status(200).json(stats);
});

// List announcements
router.get(['/announcements', '/notifications/announcements'], requireAuth, async (req, res) => {
  const result = await announcementsService.listAnnouncements(req.user, req.query);
  res.status(200).json(result);
});

// Create announcement (Admin)
router.post(
  ['/announcements', '/notifications/announcements'],
  requireAuth,
  requirePermission('announcements.create'),
  validate({
    body: z.object({
      title: z.string().min(1).max(255),
      description: z.string().optional(),
      content: z.string().min(1),
      category: z.enum(['general', 'maintenance', 'product_update', 'new_feature', 'security_advisory', 'service_disruption', 'policy_update']),
      priority: z.enum(['low', 'normal', 'high', 'urgent']).optional().default('normal'),
      targetAudience: z.enum(['all_users', 'all_admins', 'org_admins', 'specific_orgs', 'specific_users']).optional().default('all_users'),
      targetOrgIds: z.array(z.string().uuid()).optional().default([]),
      targetUserIds: z.array(z.string().uuid()).optional().default([]),
      status: z.enum(['draft', 'scheduled', 'published', 'archived']).optional().default('draft'),
      isPinned: z.boolean().optional().default(false),
      scheduledAt: z.string().optional().nullable(),
      expiresAt: z.string().optional().nullable(),
    }),
  }),
  async (req, res) => {
    const created = await announcementsService.createAnnouncement(req.user, req.body);
    res.status(201).json(created);
  }
);

// Get single announcement
router.get(['/announcements/:id', '/notifications/announcements/:id'], requireAuth, async (req, res) => {
  const announcement = await announcementsService.getAnnouncementById(req.params.id, req.user);
  res.status(200).json(announcement);
});

// Update announcement (Admin)
router.put(
  ['/announcements/:id', '/notifications/announcements/:id'],
  requireAuth,
  requirePermission('announcements.edit'),
  async (req, res) => {
    const updated = await announcementsService.updateAnnouncement(req.params.id, req.user, req.body);
    res.status(200).json(updated);
  }
);

// Publish announcement
router.post(
  ['/announcements/:id/publish', '/notifications/announcements/:id/publish'],
  requireAuth,
  requirePermission('announcements.publish'),
  async (req, res) => {
    const published = await announcementsService.publishAnnouncement(req.params.id, req.user);
    res.status(200).json(published);
  }
);

// Schedule announcement
router.post(
  ['/announcements/:id/schedule', '/notifications/announcements/:id/schedule'],
  requireAuth,
  requirePermission('announcements.publish'),
  validate({ body: z.object({ scheduledAt: z.string() }) }),
  async (req, res) => {
    const scheduled = await announcementsService.scheduleAnnouncement(req.params.id, req.body.scheduledAt, req.user);
    res.status(200).json(scheduled);
  }
);

// Archive announcement
router.post(
  ['/announcements/:id/archive', '/notifications/announcements/:id/archive'],
  requireAuth,
  requirePermission('announcements.archive'),
  async (req, res) => {
    const archived = await announcementsService.archiveAnnouncement(req.params.id, req.user);
    res.status(200).json(archived);
  }
);

// Delete announcement
router.delete(
  ['/announcements/:id', '/notifications/announcements/:id'],
  requireAuth,
  requirePermission('announcements.archive'),
  async (req, res) => {
    const deleted = await announcementsService.deleteAnnouncement(req.params.id, req.user);
    res.status(200).json(deleted);
  }
);

// Mark announcement read
router.patch(
  ['/announcements/:id/read', '/notifications/announcements/:id/read'],
  requireAuth,
  async (req, res) => {
    const result = await announcementsService.markAnnouncementRead(req.params.id, req.user.id);
    res.status(200).json(result);
  }
);

// =============================================================================
// 4. EMAIL & WEBHOOK LOGS ENDPOINTS (Must precede :id)
// =============================================================================

// Email delivery logs stats
router.get(
  ['/notifications/email-logs/stats', '/email-logs/stats'],
  requireAuth,
  async (req, res) => {
    const stats = await logsService.getEmailDeliveryStats(req.user);
    res.status(200).json(stats);
  }
);

// List email delivery logs
router.get(
  ['/notifications/email-logs', '/email-logs'],
  requireAuth,
  async (req, res) => {
    const result = await logsService.listEmailLogs(req.user, req.query);
    res.status(200).json(result);
  }
);

// Retry email delivery
router.post(
  ['/notifications/email-logs/:id/retry', '/email-logs/:id/retry'],
  requireAuth,
  requirePermission('email.logs.retry'),
  async (req, res) => {
    const retried = await logsService.retryEmailDelivery(req.params.id, req.user);
    res.status(200).json(retried);
  }
);

// Get single email delivery log
router.get(
  ['/notifications/email-logs/:id', '/email-logs/:id'],
  requireAuth,
  async (req, res) => {
    const log = await logsService.getEmailLogDetails(req.params.id);
    res.status(200).json(log);
  }
);

// Webhook delivery logs stats
router.get(
  ['/notifications/webhook-logs/stats', '/webhook-logs/stats'],
  requireAuth,
  async (req, res) => {
    const orgId = req.query.orgId || req.user?.orgId;
    const stats = await logsService.getWebhookDeliveryStats(orgId);
    res.status(200).json(stats);
  }
);

// List webhook delivery logs
router.get(
  ['/notifications/webhook-logs', '/webhook-logs'],
  requireAuth,
  async (req, res) => {
    const orgId = req.query.orgId || req.user?.orgId;
    const result = await logsService.listWebhookLogs(orgId, req.query);
    res.status(200).json(result);
  }
);

// Retry webhook delivery
router.post(
  ['/notifications/webhook-logs/:id/retry', '/webhook-logs/:id/retry'],
  requireAuth,
  requirePermission('webhook.logs.retry'),
  async (req, res) => {
    const retried = await logsService.retryWebhookDelivery(req.params.id, req.user);
    res.status(200).json(retried);
  }
);

// Get single webhook delivery log
router.get(
  ['/notifications/webhook-logs/:id', '/webhook-logs/:id'],
  requireAuth,
  requirePermission('webhook.logs.view'),
  async (req, res) => {
    const log = await logsService.getWebhookLogDetails(req.params.id);
    res.status(200).json(log);
  }
);

// =============================================================================
// 5. NOTIFICATION CENTER FEED & PARAMETERIZED :id ROUTES
// =============================================================================

// List notifications
router.get(['/notifications'], requireAuth, async (req, res) => {
  const result = await notificationsService.listNotifications(req.user.id, req.query);
  if (req.query.simple === 'true') {
    return res.status(200).json(result.notifications);
  }
  res.status(200).json(result);
});

// Mark single as read
router.patch(['/notifications/:id/read'], requireAuth, async (req, res) => {
  const notif = await notificationsService.markAsRead(req.params.id, req.user.id);
  res.status(200).json(notif);
});

// Mark single as unread
router.patch(['/notifications/:id/unread'], requireAuth, async (req, res) => {
  const notif = await notificationsService.markAsUnread(req.params.id, req.user.id);
  res.status(200).json(notif);
});

// Get single notification
router.get(['/notifications/:id'], requireAuth, async (req, res) => {
  const notif = await notificationsService.getNotificationById(req.params.id, req.user.id);
  res.status(200).json(notif);
});

// Delete single notification
router.delete(['/notifications/:id'], requireAuth, async (req, res) => {
  const result = await notificationsService.deleteNotification(req.params.id, req.user.id);
  res.status(200).json(result);
});

module.exports = router;
