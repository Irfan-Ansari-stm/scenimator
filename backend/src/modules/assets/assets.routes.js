const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const requireAdmin = require('../../middleware/requireAdmin');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const upload = require('./upload.middleware');
const svc = require('./assets.service');
const providerManager = require('./providers');
const { serviceQuery, withTransaction } = require('../../db/context');

// =============================================================================
// 1. PUBLIC / BROWSABLE ENDPOINTS (Optional Authentication)
// =============================================================================

// Helper for unified search & browse
async function handleAssetSearch(req, res) {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 24, maxLimit: 100 });
  const page = req.query.page ? parseInt(req.query.page, 10) : Math.floor(offset / limit) + 1;
  const {
    search,
    provider,
    category,
    subcategory,
    assetType,
    asset_type,
    isAnimationReady,
    animationReady,
    isRigged,
    rigged,
    license,
    sort,
    orientation,
  } = req.query;

  const result = await providerManager.search({
    search,
    provider: provider || 'all',
    category: category || 'all',
    subcategory: subcategory || 'all',
    assetType: assetType || asset_type || 'all',
    isAnimationReady:
      isAnimationReady !== undefined
        ? isAnimationReady === 'true' || isAnimationReady === true
        : animationReady !== undefined
        ? animationReady === 'true' || animationReady === true
        : undefined,
    isRigged:
      isRigged !== undefined
        ? isRigged === 'true' || isRigged === true
        : rigged !== undefined
        ? rigged === 'true' || rigged === true
        : undefined,
    license,
    sort,
    orientation,
    page,
    limit,
  });

  if (req.query.format === 'array') {
    return res.status(200).json(result.items);
  }

  res.status(200).json(result);
}

// GET /api/assets - Browsable 2D Animation and Creative Assets
router.get('/', optionalAuth, async (req, res, next) => {
  // If caller specifically requested uploaded files with auth context, forward to legacy service
  if (req.query.source === 'upload' && req.user && req.orgId) {
    const { limit, offset } = parsePagination(req.query);
    const rows = await svc.listAssets(req.user.id, req.orgId, {
      category: req.query.category,
      search: req.query.search,
      source: 'upload',
      limit,
      offset,
    });
    return res.json(rows);
  }
  return handleAssetSearch(req, res);
});

// GET /api/assets/search - Creative Asset Search
router.get('/search', optionalAuth, handleAssetSearch);

// GET /api/assets/categories - All active asset categories with counts
router.get('/categories', optionalAuth, async (req, res) => {
  const categories = await providerManager.getCategories();
  res.status(200).json(categories);
});

// GET /api/assets/providers - Connected creative asset providers & capabilities
router.get('/providers', optionalAuth, async (req, res) => {
  const providers = await providerManager.listProviders();
  res.status(200).json(providers);
});

// GET /api/assets/featured - High-quality featured creative & animation assets
router.get('/featured', optionalAuth, async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 12, 50);
  const featured = await providerManager.getFeatured(limit);
  res.status(200).json(featured);
});

// GET /api/assets/stats - Dynamic Real Database Statistics
router.get('/stats', optionalAuth, async (req, res) => {
  const stats = await svc.getAssetStats(req.user?.id, req.orgId);
  res.status(200).json(stats);
});

// GET /api/assets/characters - Dedicated Characters & Rigged Avatars Submenu
router.get('/characters', optionalAuth, async (req, res) => {
  req.query.category = 'character';
  return handleAssetSearch(req, res);
});

// GET /api/assets/backgrounds - Dedicated Backgrounds & Scenery Submenu
router.get('/backgrounds', optionalAuth, async (req, res) => {
  req.query.category = 'background';
  return handleAssetSearch(req, res);
});

// GET /api/assets/props - Dedicated Props & Objects Submenu
router.get('/props', optionalAuth, async (req, res) => {
  req.query.category = 'prop';
  return handleAssetSearch(req, res);
});

// GET /api/assets/audio - Dedicated Sound FX & Audio Clips Submenu
router.get('/audio', optionalAuth, async (req, res) => {
  req.query.category = 'audio';
  return handleAssetSearch(req, res);
});

// GET /api/assets/favorites - User favorites list
router.get('/favorites', requireAuth, async (req, res) => {
  const favorites = await svc.listFavorites(req.user.id);
  res.status(200).json(favorites);
});

// GET /api/assets/folders - Folders list
router.get('/folders', optionalAuth, async (req, res) => {
  const folders = await svc.listFolders(req.orgId);
  res.status(200).json(folders);
});

// POST /api/assets/folders - Create folder
router.post('/folders', requireAuth, requireOrgContext, async (req, res) => {
  const folder = await svc.createFolder(req.orgId, req.user.id, req.body);
  res.status(201).json(folder);
});

// DELETE /api/assets/folders/:folderId - Delete folder
router.delete('/folders/:folderId', requireAuth, requireOrgContext, async (req, res) => {
  await svc.deleteFolder(req.orgId, req.params.folderId);
  res.status(200).json({ success: true });
});

// POST /api/assets/bulk-actions - Bulk deletion, tagging, categorization, move to folder
router.post('/bulk-actions', requireAuth, requireOrgContext, async (req, res) => {
  const result = await svc.bulkActions(req.user.id, req.orgId, req.body);
  res.status(200).json(result);
});

// GET /api/assets/:id/preview - Return SVG markup or preview data
router.get('/:id/preview', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT id, name, category, svg_data, thumbnail_url, preview_url, width, height FROM app.assets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Asset not found.');
  const a = rows[0];

  if (a.svg_data && req.headers['accept']?.includes('image/svg+xml')) {
    res.setHeader('Content-Type', 'image/svg+xml');
    return res.send(a.svg_data);
  }

  res.status(200).json({
    id: a.id,
    name: a.name,
    category: a.category,
    svgData: a.svg_data,
    previewUrl: a.preview_url || a.thumbnail_url,
    thumbnailUrl: a.thumbnail_url || a.preview_url,
    width: a.width,
    height: a.height,
  });
});

// POST /api/assets/:id/use - Increment usage count and generate editor canvas payload
router.post('/:id/use', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `UPDATE app.assets SET usage_count = usage_count + 1 WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Asset not found.');
  const a = rows[0];

  const tracks =
    a.animation_metadata && Array.isArray(a.animation_metadata.tracks)
      ? a.animation_metadata.tracks
      : [];

  const payload = {
    id: a.id,
    assetId: a.id,
    name: a.name,
    category: a.category,
    subcategory: a.subcategory,
    assetType: a.asset_type || a.category,
    width: a.width || 400,
    height: a.height || 400,
    isRigged: Boolean(a.is_rigged),
    rigDefinition: a.rig_definition || [],
    layerHierarchy: a.layer_hierarchy || [],
    animationMetadata: a.animation_metadata || {},
    svgData: a.svg_data,
    previewUrl: a.preview_url || a.thumbnail_url,
    thumbnailUrl: a.thumbnail_url || a.preview_url,
    downloadUrl: a.download_url || a.preview_url,
    tracks,
    properties: {
      src: a.preview_url || a.thumbnail_url,
      svgData: a.svg_data,
      authorName: a.author_name,
      license: a.license,
      isRigged: Boolean(a.is_rigged),
      category: a.category,
    },
  };

  res.status(200).json(payload);
});

// GET /api/assets/:id - Asset details (accessible with optionalAuth)
router.get('/:id', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Asset not found.');
  const r = rows[0];
  res.status(200).json({
    id: r.id,
    name: r.name,
    description: r.description,
    category: r.category,
    subcategory: r.subcategory,
    assetType: r.asset_type,
    fileFormat: r.file_format,
    thumbnailUrl: r.thumbnail_url || r.preview_url,
    previewUrl: r.preview_url || r.thumbnail_url,
    downloadUrl: r.download_url || r.preview_url,
    svgData: r.svg_data,
    width: r.width,
    height: r.height,
    durationMs: r.duration_ms,
    mimeType: r.mime_type,
    tags: r.tags || [],
    searchKeywords: r.search_keywords || [],
    isRigged: Boolean(r.is_rigged),
    rigDefinition: r.rig_definition || [],
    layerHierarchy: r.layer_hierarchy || [],
    animationMetadata: r.animation_metadata || {},
    isAnimationReady: Boolean(r.is_animation_ready),
    isFeatured: Boolean(r.is_featured),
    authorName: r.author_name,
    authorUrl: r.author_url,
    license: r.license,
    attribution: r.attribution,
    usageCount: r.usage_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  });
});

// =============================================================================
// 2. AUTHENTICATED ORGANIZATION ENDPOINTS
// =============================================================================
router.use(requireAuth, requireOrgContext);

// GET /api/assets/my-assets & /my-uploads
router.get('/my-assets', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listMyUploads(req.user.id, req.orgId, { limit, offset }));
});

router.get('/my-uploads', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listMyUploads(req.user.id, req.orgId, { limit, offset }));
});

// POST /api/assets/import - Import external or studio asset into user workspace
router.post('/import', async (req, res) => {
  const asset = await providerManager.importAsset(req.user.id, req.orgId, req.body);
  res.status(201).json({
    success: true,
    asset,
    message: `Asset "${asset.name}" imported to workspace.`,
  });
});

// POST /api/assets - Create/save a custom vector or animation asset
router.post(
  '/',
  validate({
    body: z.object({
      name: z.string().min(1).max(200),
      category: z.string().min(1).max(50),
      subcategory: z.string().optional(),
      assetType: z.string().optional(),
      description: z.string().optional(),
      svgData: z.string().optional(),
      tags: z.array(z.string()).optional(),
      width: z.number().int().positive().optional(),
      height: z.number().int().positive().optional(),
      isRigged: z.boolean().optional(),
      rigDefinition: z.array(z.any()).optional(),
      layerHierarchy: z.array(z.any()).optional(),
      animationMetadata: z.record(z.any()).optional(),
    }),
  }),
  async (req, res) => {
    const b = req.body;
    const thumbUri = b.svgData
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(b.svgData.trim())}`
      : null;

    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      return client.query(
        `INSERT INTO app.assets (
          org_id, uploaded_by, source, category, subcategory, asset_type, name, description,
          tags, width, height, file_format, mime_type, file_size_bytes, provider,
          is_rigged, rig_definition, layer_hierarchy, animation_metadata, svg_data,
          storage_key, thumbnail_url, preview_url, download_url,
          moderation_status, virus_scan_status, is_published
        ) VALUES (
          $1, $2, 'upload', $3, $4, $5, $6, $7,
          COALESCE($8::text[], '{}'::text[]), $9, $10, 'svg', 'image/svg+xml', $11, 'studio',
          $12, $13, $14, $15, $16,
          $17, $18, $19, $20,
          'approved', 'clean', true
        ) RETURNING *`,
        [
          req.orgId,
          req.user.id,
          b.category,
          b.subcategory || null,
          b.assetType || '2d_vector',
          b.name,
          b.description || null,
          b.tags || [],
          b.width || 400,
          b.height || 400,
          b.svgData ? Buffer.byteLength(b.svgData, 'utf8') : 50000,
          Boolean(b.isRigged && b.category === 'character'),
          b.isRigged && b.category === 'character' && b.rigDefinition?.length
            ? JSON.stringify(b.rigDefinition)
            : null,
          JSON.stringify(b.layerHierarchy || []),
          JSON.stringify(b.animationMetadata || {}),
          b.svgData || null,
          `user://${req.orgId}/${b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
          thumbUri,
          thumbUri,
          thumbUri,
        ]
      );
    });

    res.status(201).json(rows[0]);
  }
);

// PUT /api/assets/:id - Full asset update
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  const fields = ['updated_at = now()'];
  const values = [id, req.orgId];

  if (b.name) {
    values.push(b.name);
    fields.push(`name = $${values.length}`);
  }
  if (b.description !== undefined) {
    values.push(b.description);
    fields.push(`description = $${values.length}`);
  }
  if (b.category) {
    values.push(b.category);
    fields.push(`category = $${values.length}`);
  }
  if (b.subcategory !== undefined) {
    values.push(b.subcategory);
    fields.push(`subcategory = $${values.length}`);
  }
  if (b.tags) {
    values.push(b.tags);
    fields.push(`tags = $${values.length}`);
  }
  if (b.svgData) {
    values.push(b.svgData);
    fields.push(`svg_data = $${values.length}`);
    const thumbUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(b.svgData.trim())}`;
    values.push(thumbUri);
    fields.push(`thumbnail_url = $${values.length}`);
    values.push(thumbUri);
    fields.push(`preview_url = $${values.length}`);
  }

  const { rows } = await serviceQuery(
    `UPDATE app.assets SET ${fields.join(', ')} WHERE id = $1 AND (org_id = $2 OR org_id IS NULL) RETURNING *`,
    values
  );
  if (!rows.length) throw ApiError.notFound('Asset not found or unauthorized.');
  res.status(200).json(rows[0]);
});

// POST /api/assets/upload - Accepts multipart/form-data: file + category + name (+ optional tags[])
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No file was uploaded (expected multipart field "file").');
  const parsed = z
    .object({
      category: z.string().min(1).max(50),
      name: z.string().min(1).max(200),
      tags: z.string().optional(),
    })
    .parse(req.body);

  const asset = await svc.createUploadAsset(req.user.id, req.orgId, {
    category: parsed.category,
    name: parsed.name,
    tags: parsed.tags ? parsed.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    storageKey: req.file.path.replace(/\\/g, '/'),
    mimeType: req.file.mimetype,
    fileSizeBytes: req.file.size,
  });
  res.status(201).json(asset);
});

// PATCH /api/assets/:id - Edit asset metadata
router.patch(
  '/:id',
  validate({
    body: z.object({
      name: z.string().min(1).max(200).optional(),
      tags: z.array(z.string()).optional(),
      description: z.string().optional(),
      isFeatured: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    res.json(await svc.updateAsset(req.user.id, req.orgId, req.params.id, req.body));
  }
);

// DELETE /api/assets/:id - Soft delete asset
router.delete('/:id', async (req, res) => {
  await svc.deleteAsset(req.user.id, req.orgId, req.params.id);
  res.status(204).send();
});

// POST /api/assets/:id/duplicate - Duplicate asset
router.post('/:id/duplicate', async (req, res) => {
  const duplicated = await svc.duplicateAsset(req.user.id, req.orgId, req.params.id);
  res.status(201).json(duplicated);
});

// POST /api/assets/:id/favorite - Toggle favorite
router.post('/:id/favorite', async (req, res) => {
  const result = await svc.toggleFavorite(req.user.id, req.params.id);
  res.status(200).json(result);
});

// DELETE /api/assets/:id/favorite - Remove favorite
router.delete('/:id/favorite', async (req, res) => {
  await svc.toggleFavorite(req.user.id, req.params.id);
  res.status(200).json({ isFavorited: false });
});

// PUT /api/assets/:id/rig - Update Character Rig & Bone Hierarchy
router.put('/:id/rig', async (req, res) => {
  const updated = await svc.updateRig(req.user.id, req.orgId, req.params.id, req.body);
  res.status(200).json(updated);
});

// POST /api/assets/:id/apply-to-scene - Animation Studio Scene background integration
router.post('/:id/apply-to-scene', async (req, res) => {
  const result = await svc.applyToScene(req.user.id, req.orgId, req.params.id, req.body);
  res.status(200).json(result);
});

// POST /api/assets/:id/insert-to-canvas - Studio Canvas prop/object insertion
router.post('/:id/insert-to-canvas', async (req, res) => {
  const result = await svc.insertToCanvas(req.user.id, req.orgId, req.params.id, req.body);
  res.status(200).json(result);
});

// POST /api/assets/:id/add-to-timeline - Audio & Voice Tracks timeline integration
router.post('/:id/add-to-timeline', async (req, res) => {
  const result = await svc.addToTimeline(req.user.id, req.orgId, req.params.id, req.body);
  res.status(200).json(result);
});

// =============================================================================
// 3. SUPER ADMIN ASSET MANAGEMENT ENDPOINTS
// =============================================================================

// GET /api/assets/admin/all - List all assets with admin metadata
router.get('/admin/all', requireAdmin, async (req, res) => {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 50, maxLimit: 200 });
  const { search, category, provider } = req.query;

  const conditions = ['deleted_at IS NULL'];
  const values = [];

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length})`);
  }
  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }
  if (provider && provider !== 'all') {
    values.push(provider);
    conditions.push(`provider = $${values.length}`);
  }

  values.push(limit, offset);

  const [rowsRes, countRes] = await Promise.all([
    serviceQuery(
      `SELECT * FROM app.assets WHERE ${conditions.join(' AND ')} ORDER BY is_featured DESC, usage_count DESC, created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    ),
    serviceQuery(
      `SELECT count(*)::int AS total FROM app.assets WHERE ${conditions.join(' AND ')}`,
      values.slice(0, values.length - 2)
    ),
  ]);

  res.json({
    data: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
    limit,
    offset,
  });
});

// PATCH /api/assets/admin/:id - Super Admin update asset status, featured, license
router.patch('/admin/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  const fields = ['updated_at = now()'];
  const values = [id];

  if (b.is_featured !== undefined) {
    values.push(Boolean(b.is_featured));
    fields.push(`is_featured = $${values.length}`);
  }
  if (b.isFeatured !== undefined) {
    values.push(Boolean(b.isFeatured));
    fields.push(`is_featured = $${values.length}`);
  }
  if (b.is_published !== undefined) {
    values.push(Boolean(b.is_published));
    fields.push(`is_published = $${values.length}`);
  }
  if (b.is_animation_ready !== undefined) {
    values.push(Boolean(b.is_animation_ready));
    fields.push(`is_animation_ready = $${values.length}`);
  }
  if (b.name) {
    values.push(b.name);
    fields.push(`name = $${values.length}`);
  }
  if (b.category) {
    values.push(b.category);
    fields.push(`category = $${values.length}`);
  }
  if (b.subcategory) {
    values.push(b.subcategory);
    fields.push(`subcategory = $${values.length}`);
  }
  if (b.license) {
    values.push(b.license);
    fields.push(`license = $${values.length}`);
  }

  const { rows } = await serviceQuery(
    `UPDATE app.assets SET ${fields.join(', ')} WHERE id = $1 RETURNING *`,
    values
  );
  if (!rows.length) throw ApiError.notFound('Asset not found.');
  res.json(rows[0]);
});

// POST /api/assets/admin/upload-svg - Super Admin upload SVG asset into Studio library
router.post('/admin/upload-svg', requireAdmin, async (req, res) => {
  const b = req.body;
  if (!b.name || !b.svgData || !b.category) {
    throw ApiError.badRequest('Missing required fields: name, category, svgData.');
  }

  const thumbUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(b.svgData.trim())}`;
  const { rows } = await serviceQuery(
    `INSERT INTO app.assets (
      name, description, category, subcategory, asset_type, tags, search_keywords,
      width, height, file_format, mime_type, file_size_bytes, provider, license, author_name,
      is_featured, is_animation_ready, is_rigged, rig_definition, layer_hierarchy, animation_metadata,
      svg_data, storage_key, thumbnail_url, preview_url, download_url,
      moderation_status, virus_scan_status, is_published, is_public_template_asset
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7,
      $8, $9, 'svg', 'image/svg+xml', $10, 'studio', $11, 'AnimatePro Studio',
      $12, $13, $14, $15, $16, $17,
      $18, $19, $20, $21, $22,
      'approved', 'clean', true, true
    ) RETURNING *`,
    [
      b.name,
      b.description || null,
      b.category,
      b.subcategory || null,
      b.assetType || '2d_vector',
      b.tags || [],
      b.searchKeywords || [],
      b.width || 400,
      b.height || 400,
      Buffer.byteLength(b.svgData, 'utf8'),
      b.license || 'AnimatePro Creative Commons',
      Boolean(b.isFeatured),
      Boolean(b.isAnimationReady),
      Boolean(b.isRigged && b.category === 'character'),
      b.isRigged && b.category === 'character' && b.rigDefinition?.length
        ? JSON.stringify(b.rigDefinition)
        : null,
      JSON.stringify(b.layerHierarchy || []),
      JSON.stringify(b.animationMetadata || {}),
      b.svgData,
      `studio://assets/${b.category}/${b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
      thumbUri,
      thumbUri,
      thumbUri,
    ]
  );

  res.status(201).json(rows[0]);
});

// GET /api/assets/admin/providers
router.get('/admin/providers', requireAdmin, async (req, res) => {
  const providers = await providerManager.listProviders();
  res.json(providers);
});

// PATCH /api/assets/admin/providers/:key
router.patch(
  '/admin/providers/:key',
  requireAdmin,
  validate({
    body: z.object({
      isEnabled: z.boolean().optional(),
      apiKey: z.string().optional(),
      name: z.string().optional(),
      description: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const updated = await providerManager.updateProvider(req.params.key, req.body);
    res.json(updated);
  }
);

module.exports = router;
