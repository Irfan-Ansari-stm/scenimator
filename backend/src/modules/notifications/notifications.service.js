/**
 * Enterprise Notification Center Service for AnimatePro
 * Powers real-time notification feeds, multi-dimensional filters, bulk operations,
 * read/unread tracking, and status metrics.
 */
const { serviceQuery, withTransaction } = require('../../db/context');
const { sendToUser } = require('./realtime.service');
const { resolveAllowedChannels } = require('./preferences.service');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

const NOTIF_TYPES = [
  'export_finished', 'render_finished', 'ai_generation_ready',
  'comment_mention', 'product_updates', 'weekly_usage_summary',
  'security_alert', 'billing_invoice', 'project_shared', 'asset_upload'
];

const DEFAULTS = {
  export_finished: true,
  render_finished: true,
  ai_generation_ready: true,
  comment_mention: true,
  product_updates: false,
  weekly_usage_summary: false,
  security_alert: true,
  billing_invoice: true,
  project_shared: true,
  asset_upload: true,
};

/**
 * List user notifications with multi-filtering, search, sorting and pagination
 */
async function listNotifications(userId, query = {}) {
  const {
    unreadOnly,
    readStatus, // 'all' | 'unread' | 'read'
    category,
    priority,
    search,
    startDate,
    endDate,
    sortBy = 'created_at',
    sortOrder = 'desc',
    limit = 50,
    offset = 0,
  } = query;

  const conditions = ['user_id = $1', 'deleted_at IS NULL'];
  const values = [userId];

  // Read status filter
  if (unreadOnly === 'true' || readStatus === 'unread') {
    conditions.push('read_at IS NULL');
  } else if (readStatus === 'read') {
    conditions.push('read_at IS NOT NULL');
  }

  // Category filter
  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }

  // Priority filter
  if (priority && priority !== 'all') {
    values.push(priority);
    conditions.push(`priority = $${values.length}`);
  }

  // Search filter
  if (search) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(title ILIKE $${values.length} OR description ILIKE $${values.length} OR notification_type ILIKE $${values.length})`);
  }

  // Date range filters
  if (startDate) {
    values.push(startDate);
    conditions.push(`created_at >= $${values.length}`);
  }
  if (endDate) {
    values.push(endDate);
    conditions.push(`created_at <= $${values.length}`);
  }

  // Count total matching
  const countSql = `SELECT count(*) FROM app.notifications WHERE ${conditions.join(' AND ')}`;
  const { rows: countRows } = await serviceQuery(countSql, values);
  const total = parseInt(countRows[0]?.count || '0', 10);

  // Sorting
  const orderDir = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  const sortCol = sortBy === 'priority' ? 'priority' : 'created_at';

  values.push(limit);
  const limitIdx = values.length;
  values.push(offset);
  const offsetIdx = values.length;

  const dataSql = `
    SELECT id, user_id, notification_type, title, description, category,
           priority, action_url, resource_type, resource_id, delivery_status,
           payload, read_at, created_at
    FROM app.notifications
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${sortCol} ${orderDir}
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  const { rows } = await serviceQuery(dataSql, values);

  return { notifications: rows, total, limit: Number(limit), offset: Number(offset) };
}

/**
 * Get single notification detail
 */
async function getNotificationById(id, userId) {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.notifications WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [id, userId]
  );
  if (rows.length === 0) throw ApiError.notFound('Notification not found');
  return rows[0];
}

/**
 * Get user unread notification count
 */
async function getUnreadCount(userId) {
  const { rows } = await serviceQuery(
    `SELECT count(*)::int AS count FROM app.notifications
     WHERE user_id = $1 AND read_at IS NULL AND deleted_at IS NULL`,
    [userId]
  );
  return { unreadCount: rows[0]?.count || 0 };
}

/**
 * Mark a single notification as read
 */
async function markAsRead(id, userId) {
  const { rows } = await serviceQuery(
    `UPDATE app.notifications
     SET read_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [id, userId]
  );
  if (rows.length === 0) throw ApiError.notFound('Notification not found.');
  return rows[0];
}

/**
 * Mark a single notification as unread
 */
async function markAsUnread(id, userId) {
  const { rows } = await serviceQuery(
    `UPDATE app.notifications
     SET read_at = NULL
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [id, userId]
  );
  if (rows.length === 0) throw ApiError.notFound('Notification not found.');
  return rows[0];
}

/**
 * Mark all notifications as read for a user
 */
async function markAllAsRead(userId) {
  const { rows } = await serviceQuery(
    `UPDATE app.notifications
     SET read_at = now()
     WHERE user_id = $1 AND read_at IS NULL AND deleted_at IS NULL
     RETURNING id`,
    [userId]
  );
  return { updatedCount: rows.length };
}

/**
 * Delete a notification (soft delete)
 */
async function deleteNotification(id, userId) {
  const { rows } = await serviceQuery(
    `UPDATE app.notifications
     SET deleted_at = now()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );
  if (rows.length === 0) throw ApiError.notFound('Notification not found.');
  return { success: true, id };
}

/**
 * Bulk delete notifications
 */
async function bulkDeleteNotifications(ids, userId) {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw ApiError.badRequest('Notification IDs array is required');
  }

  const { rows } = await serviceQuery(
    `UPDATE app.notifications
     SET deleted_at = now()
     WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [ids, userId]
  );
  return { deletedCount: rows.length };
}

/**
 * Get notification KPI statistics for dashboard overview
 */
async function getNotificationStats(userId) {
  const { rows } = await serviceQuery(`
    SELECT
      count(*)::int AS total,
      count(*) FILTER (WHERE read_at IS NULL)::int AS unread,
      count(*) FILTER (WHERE read_at IS NOT NULL)::int AS read,
      count(*) FILTER (WHERE priority IN ('high', 'urgent'))::int AS high_priority,
      count(*) FILTER (WHERE category = 'security')::int AS security_alerts,
      count(*) FILTER (WHERE category IN ('render', 'ai'))::int AS studio_alerts,
      count(*) FILTER (WHERE category = 'billing')::int AS billing_alerts
    FROM app.notifications
    WHERE user_id = $1 AND deleted_at IS NULL
  `, [userId]);

  return rows[0];
}

/**
 * Legacy compatible notifyUser helper that also dispatches to real-time SSE
 */
async function notifyUser(userId, type, payload = {}) {
  try {
    const category = payload.category || (type.includes('render') || type.includes('export') ? 'render' : type.includes('ai') ? 'ai' : type.includes('billing') ? 'billing' : type.includes('security') ? 'security' : 'general');
    const priority = payload.priority || 'normal';

    const channels = await resolveAllowedChannels(userId, category, priority);
    if (!channels.inApp) return null;

    const title = payload.title || type.replace(/_/g, ' ');
    const description = payload.description || (payload.projectId ? `Project: ${payload.projectId}` : null);
    const actionUrl = payload.actionUrl || (payload.projectId ? `/editor/${payload.projectId}` : null);

    const { rows } = await serviceQuery(
      `INSERT INTO app.notifications (
        user_id, notification_type, title, description, category, priority, action_url, payload, delivery_status, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'delivered', now())
      RETURNING *`,
      [
        userId,
        type,
        title,
        description,
        category,
        priority,
        actionUrl,
        JSON.stringify(payload),
      ]
    );

    const notification = rows[0];
    sendToUser(userId, 'notification', notification);

    return notification;
  } catch (err) {
    logger.warn('Failed to create notification', { userId, type, error: err.message });
    return null;
  }
}

module.exports = {
  listNotifications,
  getNotificationById,
  getUnreadCount,
  markAsRead,
  markAsUnread,
  markAllAsRead,
  deleteNotification,
  bulkDeleteNotifications,
  getNotificationStats,
  notifyUser,
  NOTIF_TYPES,
  DEFAULTS,
};
