/**
 * System Announcements Service for AnimatePro
 * Manages enterprise-wide and tenant-scoped announcements, scheduling,
 * audience targeting, read tracking, and delivery metrics.
 */
const { serviceQuery, withTransaction } = require('../../db/context');
const { broadcast } = require('./realtime.service');
const ApiError = require('../../utils/ApiError');
const logger = require('../../config/logger');

/**
 * List announcements based on caller authorization and filters
 */
async function listAnnouncements(user, query = {}) {
  const {
    category,
    status,
    priority,
    isArchived,
    search,
    limit = 50,
    offset = 0,
  } = query;

  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));
  const isAdmin = isSuperAdmin || user?.roles?.includes('admin') || user?.roles?.includes('org_admin');

  const conditions = ['deleted_at IS NULL'];
  const values = [];

  // Unauthorized users only see published, non-expired announcements targeted to them
  if (!isAdmin) {
    conditions.push(`status = 'published'`);
    conditions.push(`(published_at IS NULL OR published_at <= now())`);
    conditions.push(`(expires_at IS NULL OR expires_at > now())`);

    // Audience targeting check
    values.push(user.id);
    const userParamIdx = values.length;
    conditions.push(`(
      target_audience = 'all_users' 
      OR ($${userParamIdx} = ANY(target_user_ids))
      OR ($${userParamIdx} IN (SELECT user_id FROM app.organization_members WHERE org_id = ANY(target_org_ids)))
    )`);
  } else {
    // Admin filtering
    if (status) {
      values.push(status);
      conditions.push(`status = $${values.length}`);
    } else if (isArchived === 'true') {
      conditions.push(`status = 'archived'`);
    } else if (isArchived === 'false') {
      conditions.push(`status != 'archived'`);
    }
  }

  if (category) {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }

  if (priority) {
    values.push(priority);
    conditions.push(`priority = $${values.length}`);
  }

  if (search) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(title ILIKE $${values.length} OR description ILIKE $${values.length} OR content ILIKE $${values.length})`);
  }

  // Include user read status
  values.push(user.id);
  const userIdIdx = values.length;

  const countQuery = `SELECT count(*) FROM app.system_announcements WHERE ${conditions.join(' AND ')}`;
  const { rows: countRows } = await serviceQuery(countQuery, values.slice(0, -1));
  const total = parseInt(countRows[0]?.count || '0', 10);

  values.push(limit);
  const limitIdx = values.length;
  values.push(offset);
  const offsetIdx = values.length;

  const selectQuery = `
    SELECT a.*,
           (r.read_at IS NOT NULL) AS is_read,
           r.read_at AS user_read_at,
           (SELECT count(*) FROM app.announcement_reads WHERE announcement_id = a.id)::int AS read_count
    FROM app.system_announcements a
    LEFT JOIN app.announcement_reads r ON r.announcement_id = a.id AND r.user_id = $${userIdIdx}
    WHERE ${conditions.join(' AND ')}
    ORDER BY a.is_pinned DESC, COALESCE(a.published_at, a.created_at) DESC
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;

  const { rows } = await serviceQuery(selectQuery, values);

  return { announcements: rows, total, limit: Number(limit), offset: Number(offset) };
}

/**
 * Get announcement by ID with read and delivery stats
 */
async function getAnnouncementById(id, user) {
  const isSuperAdmin = Boolean(user?.isSuperAdmin || user?.roles?.includes('super_admin'));
  const isAdmin = isSuperAdmin || user?.roles?.includes('admin') || user?.roles?.includes('org_admin');

  const { rows } = await serviceQuery(
    `SELECT a.*,
            (r.read_at IS NOT NULL) AS is_read,
            r.read_at AS user_read_at,
            (SELECT count(*) FROM app.announcement_reads WHERE announcement_id = a.id)::int AS read_count
     FROM app.system_announcements a
     LEFT JOIN app.announcement_reads r ON r.announcement_id = a.id AND r.user_id = $1
     WHERE a.id = $2 AND a.deleted_at IS NULL`,
    [user.id, id]
  );

  if (rows.length === 0) throw ApiError.notFound('Announcement not found');
  const ann = rows[0];

  if (!isAdmin && ann.status !== 'published') {
    throw ApiError.forbidden('You do not have access to unpublished announcements.');
  }

  return ann;
}

/**
 * Create announcement (Admin only)
 */
async function createAnnouncement(user, data) {
  const {
    title,
    description,
    content,
    category,
    priority = 'normal',
    targetAudience = 'all_users',
    targetOrgIds = [],
    targetUserIds = [],
    status = 'draft',
    isPinned = false,
    scheduledAt = null,
    expiresAt = null,
  } = data;

  const publishedAt = status === 'published' ? new Date().toISOString() : null;

  const { rows } = await serviceQuery(
    `INSERT INTO app.system_announcements (
      title, description, content, category, priority, target_audience,
      target_org_ids, target_user_ids, status, is_pinned, author_id, author_name,
      published_at, scheduled_at, expires_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now(), now())
    RETURNING *`,
    [
      title,
      description || null,
      content,
      category,
      priority,
      targetAudience,
      targetOrgIds,
      targetUserIds,
      status,
      Boolean(isPinned),
      user.id,
      user.displayName || user.email,
      publishedAt,
      scheduledAt || null,
      expiresAt || null,
    ]
  );

  const announcement = rows[0];

  if (status === 'published') {
    broadcast('announcement', announcement);
  }

  return announcement;
}

/**
 * Update announcement
 */
async function updateAnnouncement(id, user, data) {
  const existing = await getAnnouncementById(id, user);

  const {
    title = existing.title,
    description = existing.description,
    content = existing.content,
    category = existing.category,
    priority = existing.priority,
    targetAudience = existing.target_audience,
    targetOrgIds = existing.target_org_ids,
    targetUserIds = existing.target_user_ids,
    status = existing.status,
    isPinned = existing.is_pinned,
    scheduledAt = existing.scheduled_at,
    expiresAt = existing.expires_at,
  } = data;

  let publishedAt = existing.published_at;
  if (status === 'published' && !publishedAt) {
    publishedAt = new Date().toISOString();
  }

  const { rows } = await serviceQuery(
    `UPDATE app.system_announcements SET
      title = $1, description = $2, content = $3, category = $4, priority = $5,
      target_audience = $6, target_org_ids = $7, target_user_ids = $8,
      status = $9, is_pinned = $10, published_at = $11, scheduled_at = $12, expires_at = $13,
      updated_at = now()
     WHERE id = $14 AND deleted_at IS NULL
     RETURNING *`,
    [
      title,
      description,
      content,
      category,
      priority,
      targetAudience,
      targetOrgIds,
      targetUserIds,
      status,
      Boolean(isPinned),
      publishedAt,
      scheduledAt,
      expiresAt,
      id,
    ]
  );

  return rows[0];
}

/**
 * Publish announcement
 */
async function publishAnnouncement(id, user) {
  const { rows } = await serviceQuery(
    `UPDATE app.system_announcements
     SET status = 'published', published_at = now(), updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING *`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Announcement not found');
  const ann = rows[0];
  broadcast('announcement', ann);
  return ann;
}

/**
 * Schedule announcement
 */
async function scheduleAnnouncement(id, scheduledAt, user) {
  const { rows } = await serviceQuery(
    `UPDATE app.system_announcements
     SET status = 'scheduled', scheduled_at = $1, updated_at = now()
     WHERE id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [scheduledAt, id]
  );
  if (rows.length === 0) throw ApiError.notFound('Announcement not found');
  return rows[0];
}

/**
 * Archive announcement
 */
async function archiveAnnouncement(id, user) {
  const { rows } = await serviceQuery(
    `UPDATE app.system_announcements
     SET status = 'archived', updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING *`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Announcement not found');
  return rows[0];
}

/**
 * Delete announcement (Soft delete)
 */
async function deleteAnnouncement(id, user) {
  const { rows } = await serviceQuery(
    `UPDATE app.system_announcements
     SET deleted_at = now(), updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING *`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Announcement not found');
  return { success: true, id };
}

/**
 * Mark announcement as read by user
 */
async function markAnnouncementRead(id, userId) {
  await serviceQuery(
    `INSERT INTO app.announcement_reads (announcement_id, user_id, read_at)
     VALUES ($1, $2, now())
     ON CONFLICT (announcement_id, user_id) DO UPDATE SET read_at = now()`,
    [id, userId]
  );
  return { success: true, id, readAt: new Date().toISOString() };
}

/**
 * Get announcements summary metrics
 */
async function getAnnouncementStats(user) {
  const { rows } = await serviceQuery(`
    SELECT
      count(*) FILTER (WHERE deleted_at IS NULL)::int AS total,
      count(*) FILTER (WHERE status = 'published' AND deleted_at IS NULL)::int AS published,
      count(*) FILTER (WHERE status = 'draft' AND deleted_at IS NULL)::int AS draft,
      count(*) FILTER (WHERE status = 'scheduled' AND deleted_at IS NULL)::int AS scheduled,
      count(*) FILTER (WHERE status = 'archived' AND deleted_at IS NULL)::int AS archived,
      count(*) FILTER (WHERE is_pinned = true AND deleted_at IS NULL)::int AS pinned
    FROM app.system_announcements
  `);

  const { rows: readRows } = await serviceQuery(`
    SELECT count(*)::int AS total_reads FROM app.announcement_reads
  `);

  return {
    ...rows[0],
    totalReads: readRows[0]?.total_reads || 0,
  };
}

module.exports = {
  listAnnouncements,
  getAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  publishAnnouncement,
  scheduleAnnouncement,
  archiveAnnouncement,
  deleteAnnouncement,
  markAnnouncementRead,
  getAnnouncementStats,
};
