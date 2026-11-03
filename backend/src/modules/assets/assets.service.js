const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { syncStorageUsage } = require('../usage/usage.service');

/** Browsable assets = system stock library (org_id NULL) PLUS the caller's
 *  own org's uploads, matching app.assets' RLS policy exactly. */
async function listAssets(userId, orgId, { category, search, source, limit, offset }) {
  // Only approved, non-infected assets are browsable (moderation + virus scan).
  const conditions = ["deleted_at IS NULL", "moderation_status = 'approved'", "virus_scan_status <> 'infected'"];
  const values = [];

  if (category) { values.push(category); conditions.push(`category = $${values.length}`); }
  if (source) { values.push(source); conditions.push(`source = $${values.length}`); }
  if (search) { values.push(`%${search}%`); conditions.push(`name ILIKE $${values.length}`); }

  values.push(limit, offset);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.assets WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    )
  );
  return rows;
}

async function getAsset(userId, orgId, id) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL AND moderation_status = 'approved' AND virus_scan_status <> 'infected'`, [id])
  );
  if (rows.length === 0) throw ApiError.notFound('Asset not found.');
  return rows[0];
}

/** Registers an uploaded file as an org asset. The actual binary has
 *  already been written to disk (or, in production, to S3/R2) by the
 *  multer middleware before this runs; here we only persist the metadata
 *  row, mirroring the "presigned upload, then confirm" pattern described
 *  in the tech-stack document (Section 11). */
async function createUploadAsset(userId, orgId, { category, name, tags, storageKey, mimeType, fileSizeBytes, width, height, durationMs }) {
  const asset = await withTransaction({ userId, orgId }, async (client) => {
    // Lock the subscription row so concurrent uploads can't jointly exceed the cap.
    const quota = await client.query(
      `SELECT p.storage_limit_mb,
              COALESCE((SELECT SUM(file_size_bytes) FROM app.assets WHERE org_id = $1 AND source = 'upload' AND deleted_at IS NULL), 0) AS used_bytes
       FROM app.subscriptions s JOIN app.plans p ON p.id = s.plan_id WHERE s.org_id = $1 FOR UPDATE OF s`,
      [orgId]
    );
    if (quota.rows.length > 0) {
      const limitBytes = Number(quota.rows[0].storage_limit_mb) * 1048576;
      if (Number(quota.rows[0].used_bytes) + Number(fileSizeBytes) > limitBytes) {
        throw new ApiError(413, 'This upload would exceed your plan\'s storage limit. Delete files or upgrade your plan.');
      }
    }
    const { rows } = await client.query(
      `INSERT INTO app.assets
         (org_id, uploaded_by, source, category, name, tags, storage_key, mime_type, file_size_bytes, width, height, duration_ms, virus_scan_status)
       VALUES ($1, $2, 'upload', $3, $4, COALESCE($5::text[], '{}'::text[]), $6, $7, $8, $9, $10, $11, 'pending')
       RETURNING *`,
      [orgId, userId, category, name, tags, storageKey, mimeType, fileSizeBytes, width || null, height || null, durationMs || null]
    );
    await syncStorageUsage(client, orgId);
    return rows[0];
  });
  return asset;
}

async function updateAsset(userId, orgId, id, { name, tags }) {
  const fields = [];
  const values = [];
  if (name !== undefined) { values.push(name); fields.push(`name = $${values.length}`); }
  if (tags !== undefined) { values.push(tags); fields.push(`tags = $${values.length}`); }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(id, orgId);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `UPDATE app.assets SET ${fields.join(', ')} WHERE id = $${values.length - 1} AND org_id = $${values.length} RETURNING *`,
      values
    )
  );
  if (rows.length === 0) throw ApiError.notFound('Asset not found or not owned by your organization.');
  return rows[0];
}

async function deleteAsset(userId, orgId, id) {
  await withTransaction({ userId, orgId }, async (client) => {
    const { rowCount } = await client.query(`UPDATE app.assets SET deleted_at = now() WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`, [id, orgId]);
    if (rowCount === 0) throw ApiError.notFound('Asset not found or not owned by your organization.');
    await syncStorageUsage(client, orgId);
  });
}

async function listMyUploads(userId, orgId, { limit, offset }) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.assets WHERE org_id = $1 AND source = 'upload' AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [orgId, limit, offset]
    )
  );
  return rows;
}

module.exports = { listAssets, getAsset, createUploadAsset, updateAsset, deleteAsset, listMyUploads };
