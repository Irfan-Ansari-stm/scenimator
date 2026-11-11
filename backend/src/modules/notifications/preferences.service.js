/**
 * Preference Engine for AnimatePro Notifications
 * Manages user-level notification settings, channel toggles, quiet-hour rules,
 * and category-level preferences with guaranteed delivery for security-critical events.
 */
const { serviceQuery, withTransaction } = require('../../db/context');
const logger = require('../../config/logger');

// Enterprise Preference Categories defined in requirements
const PREFERENCE_CATEGORIES = [
  { id: 'security', label: 'Account & Security', defaultInApp: true, defaultEmail: true, defaultPush: true, defaultWebhook: true, isCritical: true },
  { id: 'projects', label: 'Projects & Studio', defaultInApp: true, defaultEmail: true, defaultPush: false, defaultWebhook: true, isCritical: false },
  { id: 'ai', label: 'AI Generation & Creative Suite', defaultInApp: true, defaultEmail: true, defaultPush: false, defaultWebhook: true, isCritical: false },
  { id: 'render', label: 'Rendering & Export', defaultInApp: true, defaultEmail: true, defaultPush: true, defaultWebhook: true, isCritical: false },
  { id: 'billing', label: 'Billing & Subscription', defaultInApp: true, defaultEmail: true, defaultPush: false, defaultWebhook: true, isCritical: true },
  { id: 'organization', label: 'Organization & Workspace', defaultInApp: true, defaultEmail: true, defaultPush: false, defaultWebhook: true, isCritical: false },
  { id: 'platform', label: 'Platform & Maintenance', defaultInApp: true, defaultEmail: false, defaultPush: false, defaultWebhook: false, isCritical: false },
];

const DEFAULT_SETTINGS = {
  inAppEnabled: true,
  emailEnabled: true,
  pushEnabled: false,
  webhookEnabled: true,
  notificationSound: true,
  emailFrequency: 'instant',
  digestFrequency: 'daily',
  quietHoursEnabled: false,
  quietHoursStart: '22:00',
  quietHoursEnd: '08:00',
  quietHoursTimezone: 'UTC',
};

/**
 * Get comprehensive notification preferences for a user
 */
async function getUserPreferences(userId) {
  // 1. Fetch user general settings
  const { rows: settingsRows } = await serviceQuery(
    `SELECT * FROM app.user_notification_settings WHERE user_id = $1`,
    [userId]
  );

  let settings = DEFAULT_SETTINGS;
  if (settingsRows.length > 0) {
    const s = settingsRows[0];
    settings = {
      inAppEnabled: s.in_app_enabled,
      emailEnabled: s.email_enabled,
      pushEnabled: s.push_enabled,
      webhookEnabled: s.webhook_enabled,
      notificationSound: s.notification_sound,
      emailFrequency: s.email_frequency,
      digestFrequency: s.digest_frequency,
      quietHoursEnabled: s.quiet_hours_enabled,
      quietHoursStart: s.quiet_hours_start,
      quietHoursEnd: s.quiet_hours_end,
      quietHoursTimezone: s.quiet_hours_timezone,
    };
  }

  // 2. Fetch category preferences
  const { rows: catRows } = await serviceQuery(
    `SELECT * FROM app.notification_preferences WHERE user_id = $1`,
    [userId]
  );
  const catMap = new Map(catRows.map((r) => [r.notification_type, r]));

  const categories = PREFERENCE_CATEGORIES.map((cat) => {
    const existing = catMap.get(cat.id);
    return {
      categoryId: cat.id,
      label: cat.label,
      isCritical: cat.isCritical,
      inApp: existing ? (existing.in_app !== undefined ? existing.in_app : existing.is_enabled) : cat.defaultInApp,
      email: existing ? (existing.email !== undefined ? existing.email : existing.is_enabled) : cat.defaultEmail,
      push: existing ? (existing.push !== undefined ? existing.push : false) : cat.defaultPush,
      webhook: existing ? (existing.webhook !== undefined ? existing.webhook : true) : cat.defaultWebhook,
      priorityThreshold: existing?.priority_threshold || 'low',
    };
  });

  return { settings, categories };
}

/**
 * Update user general notification settings and category toggles
 */
async function updateUserPreferences(userId, updateData) {
  const { settings, categories } = updateData;

  await withTransaction({ service: true }, async (client) => {
    // 1. Update general settings if provided
    if (settings) {
      await client.query(
        `INSERT INTO app.user_notification_settings (
          user_id, in_app_enabled, email_enabled, push_enabled, webhook_enabled,
          notification_sound, email_frequency, digest_frequency,
          quiet_hours_enabled, quiet_hours_start, quiet_hours_end, quiet_hours_timezone, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
        ON CONFLICT (user_id) DO UPDATE SET
          in_app_enabled = EXCLUDED.in_app_enabled,
          email_enabled = EXCLUDED.email_enabled,
          push_enabled = EXCLUDED.push_enabled,
          webhook_enabled = EXCLUDED.webhook_enabled,
          notification_sound = EXCLUDED.notification_sound,
          email_frequency = EXCLUDED.email_frequency,
          digest_frequency = EXCLUDED.digest_frequency,
          quiet_hours_enabled = EXCLUDED.quiet_hours_enabled,
          quiet_hours_start = EXCLUDED.quiet_hours_start,
          quiet_hours_end = EXCLUDED.quiet_hours_end,
          quiet_hours_timezone = EXCLUDED.quiet_hours_timezone,
          updated_at = now()`,
        [
          userId,
          settings.inAppEnabled ?? DEFAULT_SETTINGS.inAppEnabled,
          settings.emailEnabled ?? DEFAULT_SETTINGS.emailEnabled,
          settings.pushEnabled ?? DEFAULT_SETTINGS.pushEnabled,
          settings.webhookEnabled ?? DEFAULT_SETTINGS.webhookEnabled,
          settings.notificationSound ?? DEFAULT_SETTINGS.notificationSound,
          settings.emailFrequency ?? DEFAULT_SETTINGS.emailFrequency,
          settings.digestFrequency ?? DEFAULT_SETTINGS.digestFrequency,
          settings.quietHoursEnabled ?? DEFAULT_SETTINGS.quietHoursEnabled,
          settings.quietHoursStart ?? DEFAULT_SETTINGS.quietHoursStart,
          settings.quietHoursEnd ?? DEFAULT_SETTINGS.quietHoursEnd,
          settings.quietHoursTimezone ?? DEFAULT_SETTINGS.quietHoursTimezone,
        ]
      );
    }

    // 2. Update category rows
    if (Array.isArray(categories)) {
      for (const cat of categories) {
        await client.query(
          `INSERT INTO app.notification_preferences (
            user_id, notification_type, is_enabled, in_app, email, push, webhook, priority_threshold, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
          ON CONFLICT (user_id, notification_type) DO UPDATE SET
            is_enabled = EXCLUDED.is_enabled,
            in_app = EXCLUDED.in_app,
            email = EXCLUDED.email,
            push = EXCLUDED.push,
            webhook = EXCLUDED.webhook,
            priority_threshold = EXCLUDED.priority_threshold,
            updated_at = now()`,
          [
            userId,
            cat.categoryId,
            cat.inApp || cat.email,
            Boolean(cat.inApp),
            Boolean(cat.email),
            Boolean(cat.push),
            Boolean(cat.webhook),
            cat.priorityThreshold || 'low',
          ]
        );
      }
    }
  });

  return getUserPreferences(userId);
}

/**
 * Reset user notification preferences to enterprise defaults
 */
async function resetUserPreferences(userId) {
  await withTransaction({ service: true }, async (client) => {
    await client.query(`DELETE FROM app.user_notification_settings WHERE user_id = $1`, [userId]);
    await client.query(`DELETE FROM app.notification_preferences WHERE user_id = $1`, [userId]);

    // Insert defaults
    await client.query(
      `INSERT INTO app.user_notification_settings (user_id) VALUES ($1) ON CONFLICT DO NOTHING`,
      [userId]
    );
  });

  return getUserPreferences(userId);
}

/**
 * Check whether quiet hours are currently active for a user
 */
function isQuietHoursActive(settings) {
  if (!settings || !settings.quietHoursEnabled) return false;
  try {
    const tz = settings.quietHoursTimezone || 'UTC';
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const currentTimeStr = formatter.format(now); // "HH:MM"
    const start = settings.quietHoursStart;
    const end = settings.quietHoursEnd;

    if (start <= end) {
      return currentTimeStr >= start && currentTimeStr < end;
    } else {
      // Overnight (e.g. 22:00 to 08:00)
      return currentTimeStr >= start || currentTimeStr < end;
    }
  } catch (err) {
    logger.warn(`Quiet hours calculation error: ${err.message}`);
    return false;
  }
}

/**
 * Determine delivery channels for a notification event
 * Critical security notifications bypass ordinary user suppressions.
 */
async function resolveAllowedChannels(userId, category, priority) {
  const isSecurityCritical = category === 'security' || priority === 'urgent';

  const userPrefs = await getUserPreferences(userId);
  const { settings, categories } = userPrefs;
  const catPref = categories.find((c) => c.categoryId === category);

  // If security critical, in-app and email are guaranteed
  if (isSecurityCritical) {
    return {
      inApp: true,
      email: true,
      push: settings.pushEnabled,
      webhook: settings.webhookEnabled,
      isSuppressed: false,
    };
  }

  // Check quiet hours
  const inQuietHours = isQuietHoursActive(settings);
  if (inQuietHours && priority !== 'high' && priority !== 'urgent') {
    // Non-urgent notifications suppressed or queued during quiet hours
    return {
      inApp: true, // Still recorded for later review
      email: false,
      push: false,
      webhook: false,
      isSuppressed: true,
      suppressionReason: 'quiet_hours',
    };
  }

  const inAppAllowed = settings.inAppEnabled && (catPref ? catPref.inApp : true);
  const emailAllowed = settings.emailEnabled && (catPref ? catPref.email : true);
  const pushAllowed = settings.pushEnabled && (catPref ? catPref.push : false);
  const webhookAllowed = settings.webhookEnabled && (catPref ? catPref.webhook : true);

  return {
    inApp: inAppAllowed,
    email: emailAllowed,
    push: pushAllowed,
    webhook: webhookAllowed,
    isSuppressed: !inAppAllowed && !emailAllowed && !pushAllowed && !webhookAllowed,
  };
}

module.exports = {
  getUserPreferences,
  updateUserPreferences,
  resetUserPreferences,
  resolveAllowedChannels,
  PREFERENCE_CATEGORIES,
  DEFAULT_SETTINGS,
};
