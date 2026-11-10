const { serviceQuery, withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { syncStorageUsage } = require('../usage/usage.service');

/** Browsable assets = system stock library (org_id NULL) PLUS the caller's
 *  own org's uploads, matching app.assets' RLS policy exactly. */
async function listAssets(userId, orgId, { category, search, source, limit = 30, offset = 0, isRigged, folderId, sort = 'newest' }) {
  const conditions = ["deleted_at IS NULL", "moderation_status = 'approved'", "virus_scan_status <> 'infected'"];
  const values = [];

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (source && source !== 'all') {
    values.push(source);
    conditions.push(`source = $${values.length}`);
  }
  if (folderId) {
    values.push(folderId);
    conditions.push(`folder_id = $${values.length}`);
  }
  if (isRigged !== undefined) {
    values.push(Boolean(isRigged));
    conditions.push(`is_rigged = $${values.length}`);
  }
  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length} OR EXISTS (SELECT 1 FROM unnest(tags) t WHERE t ILIKE $${values.length}))`);
  }

  let orderClause = 'ORDER BY is_featured DESC, created_at DESC';
  if (sort === 'usage' || sort === 'popular') orderClause = 'ORDER BY usage_count DESC, created_at DESC';
  if (sort === 'name') orderClause = 'ORDER BY name ASC';
  if (sort === 'size') orderClause = 'ORDER BY file_size_bytes DESC';

  values.push(limit, offset);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.assets WHERE ${conditions.join(' AND ')}
       ${orderClause} LIMIT $${values.length - 1} OFFSET $${values.length}`,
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

async function createUploadAsset(userId, orgId, { category, name, tags, storageKey, mimeType, fileSizeBytes, width, height, durationMs, folderId, previewUrl, thumbnailUrl }) {
  const asset = await withTransaction({ userId, orgId }, async (client) => {
    // Quota check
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
         (org_id, uploaded_by, source, category, name, tags, storage_key, mime_type, file_size_bytes, width, height, duration_ms, folder_id, preview_url, thumbnail_url, virus_scan_status, moderation_status, is_published)
       VALUES ($1, $2, 'upload', $3, $4, COALESCE($5::text[], '{}'::text[]), $6, $7, $8, $9, $10, $11, $12, $13, $14, 'clean', 'approved', true)
       RETURNING *`,
      [orgId, userId, category, name, tags, storageKey, mimeType, fileSizeBytes, width || null, height || null, durationMs || null, folderId || null, previewUrl || null, thumbnailUrl || null]
    );
    await syncStorageUsage(client, orgId);
    return rows[0];
  });
  return asset;
}

async function updateAsset(userId, orgId, id, { name, tags, description, category, subcategory, folderId, isFeatured }) {
  const fields = ['updated_at = now()'];
  const values = [];

  if (name !== undefined) { values.push(name); fields.push(`name = $${values.length}`); }
  if (tags !== undefined) { values.push(tags); fields.push(`tags = $${values.length}`); }
  if (description !== undefined) { values.push(description); fields.push(`description = $${values.length}`); }
  if (category !== undefined) { values.push(category); fields.push(`category = $${values.length}`); }
  if (subcategory !== undefined) { values.push(subcategory); fields.push(`subcategory = $${values.length}`); }
  if (folderId !== undefined) { values.push(folderId || null); fields.push(`folder_id = $${values.length}`); }
  if (isFeatured !== undefined) { values.push(Boolean(isFeatured)); fields.push(`is_featured = $${values.length}`); }

  values.push(id);
  const { rows } = await serviceQuery(
    `UPDATE app.assets SET ${fields.join(', ')} WHERE id = $${values.length} AND deleted_at IS NULL RETURNING *`,
    values
  );
  if (rows.length === 0) throw ApiError.notFound('Asset not found.');
  return rows[0];
}

async function deleteAsset(userId, orgId, id) {
  await withTransaction({ userId, orgId }, async (client) => {
    const { rowCount } = await client.query(
      `UPDATE app.assets SET deleted_at = now() WHERE id = $1 AND (org_id = $2 OR org_id IS NULL) AND deleted_at IS NULL`,
      [id, orgId]
    );
    if (rowCount === 0) throw ApiError.notFound('Asset not found or not permitted to delete.');
    await syncStorageUsage(client, orgId);
  });
}

async function listMyUploads(userId, orgId, { limit = 30, offset = 0 }) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.assets WHERE org_id = $1 AND source = 'upload' AND deleted_at IS NULL
       ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [orgId, limit, offset]
    )
  );
  return rows;
}

/** Dynamic Statistics for Asset Dashboard */
async function getAssetStats(userId, orgId) {
  const [countsRes, storageRes, recentRes, popularRes, catBreakdownRes] = await Promise.all([
    serviceQuery(`
      SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE category IN ('photo', 'image', 'illustration') OR (mime_type LIKE 'image/%' AND mime_type <> 'image/svg+xml'))::int AS images,
        count(*) FILTER (WHERE category = 'video' OR mime_type LIKE 'video/%')::int AS videos,
        count(*) FILTER (WHERE category = 'audio' OR mime_type LIKE 'audio/%')::int AS audio,
        count(*) FILTER (WHERE file_format = 'svg' OR mime_type = 'image/svg+xml')::int AS svgs,
        count(*) FILTER (WHERE category IN ('character', 'character_parts'))::int AS characters,
        count(*) FILTER (WHERE category IN ('background', 'scenery', 'environment'))::int AS backgrounds,
        count(*) FILTER (WHERE category IN ('prop', 'vehicle'))::int AS props,
        count(*) FILTER (WHERE category = 'animation' OR provider = 'lottie')::int AS lottie
      FROM app.assets
      WHERE deleted_at IS NULL AND moderation_status = 'approved'
    `),
    serviceQuery(`
      SELECT COALESCE(SUM(file_size_bytes), 0)::bigint AS storage_bytes
      FROM app.assets
      WHERE deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT id, name, category, subcategory, mime_type, file_size_bytes, thumbnail_url, preview_url, is_rigged, created_at
      FROM app.assets
      WHERE deleted_at IS NULL AND moderation_status = 'approved'
      ORDER BY created_at DESC
      LIMIT 6
    `),
    serviceQuery(`
      SELECT id, name, category, subcategory, mime_type, file_size_bytes, thumbnail_url, preview_url, is_rigged, usage_count
      FROM app.assets
      WHERE deleted_at IS NULL AND moderation_status = 'approved'
      ORDER BY usage_count DESC, created_at DESC
      LIMIT 6
    `),
    serviceQuery(`
      SELECT category, count(*)::int AS count, COALESCE(SUM(file_size_bytes), 0)::bigint AS storage_bytes
      FROM app.assets
      WHERE deleted_at IS NULL AND moderation_status = 'approved'
      GROUP BY category
      ORDER BY count DESC
    `)
  ]);

  const metrics = countsRes.rows[0] || {};
  const storageBytes = Number(storageRes.rows[0]?.storage_bytes || 0);
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return {
    total: metrics.total || 0,
    totalAssets: metrics.total || 0,
    images: metrics.images || 0,
    videos: metrics.videos || 0,
    audio: metrics.audio || 0,
    svgs: metrics.svgs || 0,
    characters: metrics.characters || 0,
    backgrounds: metrics.backgrounds || 0,
    props: metrics.props || 0,
    lottie: metrics.lottie || 0,
    storageBytes,
    storageUsedFormatted: formatBytes(storageBytes),
    recentUploads: recentRes.rows,
    mostUsed: popularRes.rows,
    categoriesBreakdown: catBreakdownRes.rows
  };
}

/** Duplicate an existing asset */
async function duplicateAsset(userId, orgId, id) {
  const { rows: source } = await serviceQuery(`SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`, [id]);
  if (!source.length) throw ApiError.notFound('Asset not found.');
  const src = source[0];

  const newName = `Copy of ${src.name}`;
  const { rows } = await serviceQuery(
    `INSERT INTO app.assets (
      org_id, uploaded_by, source, category, subcategory, asset_type, name, description,
      tags, search_keywords, width, height, duration_ms, file_format, mime_type, file_size_bytes,
      provider, license, author_name, author_url, is_featured, is_animation_ready, is_rigged,
      rig_definition, layer_hierarchy, animation_metadata, svg_data,
      storage_key, thumbnail_url, preview_url, download_url,
      moderation_status, virus_scan_status, is_published, folder_id, usage_count
    ) VALUES (
      $1, $2, 'upload', $3, $4, $5, $6, $7,
      $8, $9, $10, $11, $12, $13, $14, $15,
      $16, $17, $18, $19, $20, $21, $22,
      $23, $24, $25, $26,
      $27, $28, $29, $30,
      'approved', 'clean', true, $31, 0
    ) RETURNING *`,
    [
      orgId, userId, src.category, src.subcategory, src.asset_type, newName, src.description,
      src.tags || [], src.search_keywords || [], src.width, src.height, src.duration_ms, src.file_format, src.mime_type, src.file_size_bytes,
      src.provider, src.license, src.author_name, src.author_url, src.is_featured, src.is_animation_ready, src.is_rigged,
      JSON.stringify(src.rig_definition || []), JSON.stringify(src.layer_hierarchy || []), JSON.stringify(src.animation_metadata || {}), src.svg_data,
      `user://${orgId}/${newName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}.svg`, src.thumbnail_url, src.preview_url, src.download_url,
      src.folder_id
    ]
  );
  return rows[0];
}

/** Bulk operations: delete, tag, categorize, move_folder */
async function bulkActions(userId, orgId, { action, assetIds, data }) {
  if (!Array.isArray(assetIds) || !assetIds.length) {
    throw ApiError.badRequest('assetIds array is required.');
  }

  if (action === 'delete') {
    const { rowCount } = await serviceQuery(
      `UPDATE app.assets SET deleted_at = now() WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [assetIds]
    );
    return { success: true, count: rowCount, message: `${rowCount} assets deleted.` };
  }

  if (action === 'tag') {
    const tags = Array.isArray(data?.tags) ? data.tags : [];
    const { rowCount } = await serviceQuery(
      `UPDATE app.assets SET tags = (
        SELECT array_agg(DISTINCT elem)
        FROM unnest(array_cat(tags, $2::text[])) AS elem
      ) WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [assetIds, tags]
    );
    return { success: true, count: rowCount, message: `Tags added to ${rowCount} assets.` };
  }

  if (action === 'categorize') {
    if (!data?.category) throw ApiError.badRequest('Category is required.');
    const { rowCount } = await serviceQuery(
      `UPDATE app.assets SET category = $2, subcategory = $3, updated_at = now() WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [assetIds, data.category, data.subcategory || null]
    );
    return { success: true, count: rowCount, message: `${rowCount} assets updated to category ${data.category}.` };
  }

  if (action === 'move_folder') {
    const folderId = data?.folderId || null;
    const { rowCount } = await serviceQuery(
      `UPDATE app.assets SET folder_id = $2, updated_at = now() WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
      [assetIds, folderId]
    );
    return { success: true, count: rowCount, message: `${rowCount} assets moved.` };
  }

  throw ApiError.badRequest(`Unknown bulk action: ${action}`);
}

/** Toggle Favorite */
async function toggleFavorite(userId, assetId) {
  const { rows: existing } = await serviceQuery(
    `SELECT id FROM app.asset_favorites WHERE user_id = $1 AND asset_id = $2`,
    [userId, assetId]
  );
  if (existing.length > 0) {
    await serviceQuery(`DELETE FROM app.asset_favorites WHERE user_id = $1 AND asset_id = $2`, [userId, assetId]);
    return { isFavorited: false };
  } else {
    await serviceQuery(`INSERT INTO app.asset_favorites (user_id, asset_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, assetId]);
    return { isFavorited: true };
  }
}

/** List user favorites */
async function listFavorites(userId) {
  const { rows } = await serviceQuery(
    `SELECT a.*, true AS is_favorited
     FROM app.asset_favorites f
     JOIN app.assets a ON a.id = f.asset_id
     WHERE f.user_id = $1 AND a.deleted_at IS NULL
     ORDER BY f.created_at DESC`,
    [userId]
  );
  return rows;
}

/** Folders */
async function listFolders(orgId) {
  const { rows } = await serviceQuery(
    `SELECT f.*, count(a.id)::int AS asset_count
     FROM app.asset_folders f
     LEFT JOIN app.assets a ON a.folder_id = f.id AND a.deleted_at IS NULL
     WHERE f.org_id = $1 OR f.org_id IS NULL
     GROUP BY f.id
     ORDER BY f.name ASC`,
    [orgId]
  );
  return rows;
}

async function createFolder(orgId, userId, { name, color, parentId }) {
  if (!name || !name.trim()) throw ApiError.badRequest('Folder name is required.');
  const { rows } = await serviceQuery(
    `INSERT INTO app.asset_folders (org_id, user_id, name, color, parent_id)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [orgId, userId, name.trim(), color || '#3B82F6', parentId || null]
  );
  return rows[0];
}

async function deleteFolder(orgId, folderId) {
  // Clear asset folder references first
  await serviceQuery(`UPDATE app.assets SET folder_id = NULL WHERE folder_id = $1`, [folderId]);
  const { rowCount } = await serviceQuery(`DELETE FROM app.asset_folders WHERE id = $1 AND (org_id = $2 OR org_id IS NULL)`, [folderId, orgId]);
  if (!rowCount) throw ApiError.notFound('Folder not found.');
  return { success: true };
}

/** Update Rig Definition */
async function updateRig(userId, orgId, id, { rigDefinition, layerHierarchy, animationMetadata, isRigged }) {
  const { rows } = await serviceQuery(
    `UPDATE app.assets SET
       rig_definition = COALESCE($2::jsonb, rig_definition),
       layer_hierarchy = COALESCE($3::jsonb, layer_hierarchy),
       animation_metadata = COALESCE($4::jsonb, animation_metadata),
       is_rigged = COALESCE($5, is_rigged),
       updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING *`,
    [
      id,
      rigDefinition ? JSON.stringify(rigDefinition) : null,
      layerHierarchy ? JSON.stringify(layerHierarchy) : null,
      animationMetadata ? JSON.stringify(animationMetadata) : null,
      isRigged !== undefined ? Boolean(isRigged) : null
    ]
  );
  if (!rows.length) throw ApiError.notFound('Character asset not found.');
  return rows[0];
}

/** Helper to find default active scene if not supplied */
async function resolveDefaultScene(orgId) {
  const res = await serviceQuery(
    `SELECT s.id, s.project_id FROM app.scenes s
     JOIN app.projects p ON p.id = s.project_id
     WHERE (p.org_id = $1 OR p.org_id IS NULL) AND p.is_archived = false
     ORDER BY p.updated_at DESC, s.position ASC LIMIT 1`,
    [orgId]
  );
  return res.rows[0] || null;
}

/** Apply Background Asset to a Scene */
async function applyToScene(userId, orgId, assetId, { projectId, sceneId, mode = 'fill', opacity = 1 }) {
  const { rows: assetRows } = await serviceQuery(`SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`, [assetId]);
  if (!assetRows.length) throw ApiError.notFound('Asset not found.');
  const asset = assetRows[0];

  let targetSceneId = sceneId;
  let targetProjectId = projectId;
  if (!targetSceneId) {
    const def = await resolveDefaultScene(orgId);
    if (def) {
      targetSceneId = def.id;
      targetProjectId = targetProjectId || def.project_id;
    }
  }

  const config = {
    mode,
    opacity,
    assetId: asset.id,
    assetName: asset.name,
    src: asset.preview_url || asset.thumbnail_url,
    svgData: asset.svg_data || null,
    width: asset.width,
    height: asset.height
  };

  const { rows: sceneRows } = await serviceQuery(
    `UPDATE app.scenes
     SET background_asset_id = $2,
         background_config = $3::jsonb,
         updated_at = now()
     WHERE id = $1 RETURNING *`,
    [targetSceneId, asset.id, JSON.stringify(config)]
  );
  if (!sceneRows.length) throw ApiError.notFound('Scene not found.');

  // Increment usage & log usage
  await serviceQuery(`UPDATE app.assets SET usage_count = usage_count + 1 WHERE id = $1`, [asset.id]);
  await serviceQuery(
    `INSERT INTO app.asset_usages (asset_id, project_id, scene_id, used_by, usage_type)
     VALUES ($1, $2, $3, $4, 'scene_background')`,
    [asset.id, targetProjectId, targetSceneId, userId]
  );

  return { success: true, scene: sceneRows[0], asset };
}

/** Insert Prop / Object into Studio Canvas */
async function insertToCanvas(userId, orgId, assetId, { projectId, sceneId, positionX = 150, positionY = 150, scaleX = 1, scaleY = 1, rotation = 0 }) {
  const { rows: assetRows } = await serviceQuery(`SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`, [assetId]);
  if (!assetRows.length) throw ApiError.notFound('Asset not found.');
  const asset = assetRows[0];

  let targetSceneId = sceneId;
  let targetProjectId = projectId;
  if (!targetSceneId) {
    const def = await resolveDefaultScene(orgId);
    if (def) {
      targetSceneId = def.id;
      targetProjectId = targetProjectId || def.project_id;
    }
  }

  const objWidth = asset.width || 300;
  const objHeight = asset.height || 300;

  const properties = {
    assetId: asset.id,
    src: asset.preview_url || asset.thumbnail_url,
    svgData: asset.svg_data || null,
    category: asset.category,
    license: asset.license,
    authorName: asset.author_name,
    isRigged: Boolean(asset.is_rigged),
    rigDefinition: asset.rig_definition || []
  };

  const { rows: objRows } = await serviceQuery(
    `INSERT INTO app.objects (
      scene_id, asset_id, object_type, name, position_x, position_y, width, height,
      scale_x, scale_y, rotation_deg, opacity, properties
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8,
      $9, $10, $11, 1, $12::jsonb
    ) RETURNING *`,
    [
      targetSceneId,
      asset.id,
      asset.category === 'character' ? 'character_part' : 'image',
      asset.name,
      positionX,
      positionY,
      objWidth,
      objHeight,
      scaleX,
      scaleY,
      rotation,
      JSON.stringify(properties)
    ]
  );

  await serviceQuery(`UPDATE app.assets SET usage_count = usage_count + 1 WHERE id = $1`, [asset.id]);
  await serviceQuery(
    `INSERT INTO app.asset_usages (asset_id, project_id, scene_id, object_id, used_by, usage_type)
     VALUES ($1, $2, $3, $4, $5, 'canvas_object')`,
    [asset.id, targetProjectId, targetSceneId, objRows[0]?.id, userId]
  );

  return { success: true, object: objRows[0], asset };
}

/** Add Audio Track to Project Timeline */
async function addToTimeline(userId, orgId, assetId, { projectId, sceneId, startTimeMs = 0, durationMs, volume = 1 }) {
  const { rows: assetRows } = await serviceQuery(`SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`, [assetId]);
  if (!assetRows.length) throw ApiError.notFound('Audio asset not found.');
  const asset = assetRows[0];

  let targetSceneId = sceneId;
  let targetProjectId = projectId;
  if (!targetSceneId) {
    const def = await resolveDefaultScene(orgId);
    if (def) {
      targetSceneId = def.id;
      targetProjectId = targetProjectId || def.project_id;
    }
  }

  const dur = durationMs || asset.duration_ms || 3000;
  const properties = {
    assetId: asset.id,
    name: asset.name,
    src: asset.preview_url || asset.download_url,
    durationMs: dur,
    startTimeMs,
    volume,
    tags: asset.tags || []
  };

  const { rows: objRows } = await serviceQuery(
    `INSERT INTO app.objects (
      scene_id, asset_id, object_type, name, position_x, position_y, width, height, properties
    ) VALUES (
      $1, $2, 'audio', $3, 0, 0, 100, 100, $4::jsonb
    ) RETURNING *`,
    [targetSceneId, asset.id, asset.name, JSON.stringify(properties)]
  );

  await serviceQuery(`UPDATE app.assets SET usage_count = usage_count + 1 WHERE id = $1`, [asset.id]);
  await serviceQuery(
    `INSERT INTO app.asset_usages (asset_id, project_id, scene_id, object_id, used_by, usage_type)
     VALUES ($1, $2, $3, $4, $5, 'audio_track')`,
    [asset.id, targetProjectId, targetSceneId, objRows[0]?.id, userId]
  );

  return { success: true, audioObject: objRows[0], asset };
}

module.exports = {
  listAssets,
  getAsset,
  createUploadAsset,
  updateAsset,
  deleteAsset,
  listMyUploads,
  getAssetStats,
  duplicateAsset,
  bulkActions,
  toggleFavorite,
  listFavorites,
  listFolders,
  createFolder,
  deleteFolder,
  updateRig,
  applyToScene,
  insertToCanvas,
  addToTimeline
};
