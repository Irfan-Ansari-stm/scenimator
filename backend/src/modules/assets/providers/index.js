const { serviceQuery, withTransaction } = require('../../../db/context');
const StudioAssetProvider = require('./studio.provider');
const UnsplashAssetProvider = require('./unsplash.provider');
const PixabayAssetProvider = require('./pixabay.provider');
const PexelsAssetProvider = require('./pexels.provider');
const LottieAssetProvider = require('./lottie.provider');
const AudioAssetProvider = require('./audio.provider');
const ApiError = require('../../../utils/ApiError');

class AssetProviderManager {
  constructor() {
    this.providers = new Map();
    this.register(new StudioAssetProvider());
    this.register(new UnsplashAssetProvider());
    this.register(new PixabayAssetProvider());
    this.register(new PexelsAssetProvider());
    this.register(new LottieAssetProvider());
    this.register(new AudioAssetProvider());
  }

  register(provider) {
    this.providers.set(provider.key, provider);
  }

  get(key) {
    return this.providers.get(key);
  }

  getProvider(key) {
    return this.providers.get(key);
  }

  async listProviders() {
    const { rows } = await serviceQuery(`
      SELECT key, name, description, is_enabled, supported_types, attribution_text, website_url, updated_at,
             CASE WHEN api_key IS NOT NULL AND btrim(api_key) <> '' THEN true ELSE false END AS has_api_key
      FROM app.asset_providers
      ORDER BY key ASC
    `);

    // In case any provider isn't yet in DB, augment with code registry
    const dbKeys = new Set(rows.map((r) => r.key));
    const all = [...rows];

    for (const [key, p] of this.providers.entries()) {
      if (!dbKeys.has(key)) {
        all.push({
          key,
          name: p.name,
          is_enabled: true,
          supported_types: p.supportedTypes,
          has_api_key: false,
        });
      }
    }

    return all;
  }

  async updateProvider(key, { isEnabled, apiKey, name, description }) {
    const fields = ['updated_at = now()'];
    const values = [key];

    if (isEnabled !== undefined) {
      values.push(isEnabled);
      fields.push(`is_enabled = $${values.length}`);
    }
    if (apiKey !== undefined) {
      values.push(apiKey);
      fields.push(`api_key = $${values.length}`);
    }
    if (name) {
      values.push(name);
      fields.push(`name = $${values.length}`);
    }
    if (description) {
      values.push(description);
      fields.push(`description = $${values.length}`);
    }

    const { rows } = await serviceQuery(
      `UPDATE app.asset_providers SET ${fields.join(', ')} WHERE key = $1 RETURNING key, name, is_enabled, supported_types, updated_at`,
      values
    );

    if (rows.length === 0) throw ApiError.notFound(`Provider "${key}" not found.`);
    return rows[0];
  }

  async search({
    search = '',
    provider = 'all',
    category = 'all',
    subcategory = 'all',
    assetType = 'all',
    isAnimationReady,
    isRigged,
    license,
    sort = 'featured',
    page = 1,
    limit = 24,
    orientation,
  }) {
    // If a specific external or internal provider is explicitly requested (and not all or studio)
    if (provider && provider !== 'all' && provider !== 'studio' && this.providers.has(provider)) {
      return this.providers.get(provider).search({ search, category, page, limit, orientation });
    }

    // Unified Search across all approved creative assets in PostgreSQL
    const conditions = [
      "deleted_at IS NULL",
      "moderation_status = 'approved'",
      "virus_scan_status <> 'infected'",
      "is_published = true",
    ];
    const values = [];

    if (category && category !== 'all') {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }

    if (subcategory && subcategory !== 'all') {
      values.push(subcategory);
      conditions.push(`subcategory = $${values.length}`);
    }

    if (assetType && assetType !== 'all') {
      values.push(assetType);
      conditions.push(`(asset_type = $${values.length} OR category = $${values.length})`);
    }

    if (provider && provider !== 'all') {
      values.push(provider);
      conditions.push(`provider = $${values.length}`);
    }

    if (isAnimationReady !== undefined) {
      values.push(Boolean(isAnimationReady));
      conditions.push(`is_animation_ready = $${values.length}`);
    }

    if (isRigged !== undefined) {
      values.push(Boolean(isRigged));
      conditions.push(`is_rigged = $${values.length}`);
    }

    if (license) {
      values.push(`%${license.trim()}%`);
      conditions.push(`license ILIKE $${values.length}`);
    }

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      conditions.push(
        `((name ILIKE $${values.length}) OR (description ILIKE $${values.length}) OR EXISTS (SELECT 1 FROM unnest(tags) tag WHERE tag ILIKE $${values.length}) OR EXISTS (SELECT 1 FROM unnest(search_keywords) kw WHERE kw ILIKE $${values.length}))`
      );
    }

    let orderBy = 'is_featured DESC, usage_count DESC, created_at DESC';
    if (sort === 'popular' || sort === 'usage') {
      orderBy = 'usage_count DESC, is_featured DESC, created_at DESC';
    } else if (sort === 'newest') {
      orderBy = 'created_at DESC';
    } else if (sort === 'name') {
      orderBy = 'name ASC';
    }

    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const query = `
      SELECT id, org_id, source, provider, category, subcategory, asset_type, name, description,
             tags, search_keywords, storage_key, thumbnail_url, preview_url, download_url,
             mime_type, file_format, file_size_bytes, width, height, duration_ms,
             is_rigged, rig_definition, layer_hierarchy, animation_metadata, svg_data,
             supported_transformations, compatibility_info, author_name, author_url,
             license, attribution, is_featured, is_animation_ready, is_published,
             usage_count, created_at, updated_at
      FROM app.assets
      WHERE ${conditions.join(' AND ')}
      ORDER BY ${orderBy}
      LIMIT $${values.length - 1} OFFSET $${values.length}
    `;

    const countQuery = `
      SELECT count(*)::int AS total
      FROM app.assets
      WHERE ${conditions.join(' AND ')}
    `;

    const [rowsRes, countRes] = await Promise.all([
      serviceQuery(query, values),
      serviceQuery(countQuery, values.slice(0, values.length - 2)),
    ]);

    const total = countRes.rows[0]?.total || 0;
    const items = rowsRes.rows.map((row) => ({
      id: row.id,
      provider: row.provider || 'studio',
      providerAssetId: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      subcategory: row.subcategory,
      assetType: row.asset_type || row.category,
      fileFormat: row.file_format || 'svg',
      thumbnailUrl: row.thumbnail_url || row.preview_url,
      previewUrl: row.preview_url || row.thumbnail_url,
      downloadUrl: row.download_url || row.preview_url || row.thumbnail_url,
      svgData: row.svg_data,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      mimeType: row.mime_type,
      tags: row.tags || [],
      searchKeywords: row.search_keywords || [],
      isRigged: Boolean(row.is_rigged),
      rigDefinition: row.rig_definition || [],
      layerHierarchy: row.layer_hierarchy || [],
      animationMetadata: row.animation_metadata || {},
      isAnimationReady: Boolean(row.is_animation_ready),
      supportedTransformations: row.supported_transformations || ['position', 'scale', 'rotation', 'opacity'],
      compatibilityInfo: row.compatibility_info || { editable: true, animatable: true },
      authorName: row.author_name || 'AnimatePro Studio',
      authorUrl: row.author_url || null,
      license: row.license || 'AnimatePro Creative Commons',
      attribution: row.attribution || null,
      isFeatured: Boolean(row.is_featured),
      isPublished: Boolean(row.is_published),
      usageCount: row.usage_count || 0,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
      provider: provider || 'all',
    };
  }

  async getFeatured(limit = 12) {
    const { rows } = await serviceQuery(
      `SELECT * FROM app.assets
       WHERE deleted_at IS NULL AND is_featured = true AND moderation_status = 'approved'
       ORDER BY usage_count DESC, created_at DESC
       LIMIT $1`,
      [limit]
    );

    return rows.map((row) => ({
      id: row.id,
      provider: row.provider || 'studio',
      providerAssetId: row.id,
      name: row.name,
      category: row.category,
      assetType: row.category,
      thumbnailUrl: row.thumbnail_url || row.preview_url,
      previewUrl: row.preview_url || row.thumbnail_url,
      downloadUrl: row.preview_url || row.thumbnail_url,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      mimeType: row.mime_type,
      tags: row.tags || [],
      isRigged: row.is_rigged,
      rigDefinition: row.rig_definition,
      authorName: row.author_name,
      license: row.license,
      attribution: row.attribution,
      isFeatured: true,
      usageCount: row.usage_count,
    }));
  }

  async getCategories() {
    const { rows } = await serviceQuery(`
      SELECT category, count(*)::int AS count
      FROM app.assets
      WHERE deleted_at IS NULL AND moderation_status = 'approved'
      GROUP BY category
      ORDER BY count DESC, category ASC
    `);
    return rows;
  }

  async importAsset(userId, orgId, assetData) {
    if (!assetData || !assetData.previewUrl) {
      throw ApiError.badRequest('Missing required asset metadata (previewUrl is required).');
    }

    return withTransaction({ userId, orgId }, async (client) => {
      const { rows } = await client.query(
        `INSERT INTO app.assets (
          org_id, uploaded_by, source, provider, provider_asset_id, category, name, tags,
          storage_key, thumbnail_url, preview_url, download_url, mime_type, file_size_bytes,
          width, height, duration_ms, author_name, author_url, license, attribution,
          moderation_status, virus_scan_status, is_featured
        ) VALUES (
          $1, $2, 'provider', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, 'approved', 'clean', false
        )
        RETURNING *`,
        [
          orgId,
          userId,
          assetData.provider || 'studio',
          assetData.providerAssetId || null,
          assetData.category || 'image',
          assetData.name || 'Imported Creative Asset',
          assetData.tags || [],
          assetData.previewUrl, // storage_key for external URL reference
          assetData.thumbnailUrl || assetData.previewUrl,
          assetData.previewUrl,
          assetData.downloadUrl || assetData.previewUrl,
          assetData.mimeType || 'image/jpeg',
          assetData.fileSizeBytes || 50000,
          assetData.width || 800,
          assetData.height || 600,
          assetData.durationMs || null,
          assetData.authorName || 'Creative Community',
          assetData.authorUrl || null,
          assetData.license || 'Creative Commons',
          assetData.attribution || null,
        ]
      );

      // Increment usage count on original system asset if it had one
      if (assetData.id) {
        await client.query(`UPDATE app.assets SET usage_count = usage_count + 1 WHERE id = $1`, [assetData.id]).catch(() => {});
      }

      return rows[0];
    });
  }
}

const manager = new AssetProviderManager();
module.exports = manager;

