const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class StudioAssetProvider extends BaseAssetProvider {
  constructor() {
    super('studio', 'AnimatePro Studio Library', [
      'character', 'background', 'prop', 'shape', 'vector', 'icon', 'photo', 'video', 'audio', 'animation'
    ]);
  }

  async search({ search, category, page = 1, limit = 24, orientation }) {
    const conditions = ["deleted_at IS NULL", "moderation_status = 'approved'", "virus_scan_status <> 'infected'"];
    const values = [];

    // Filter by provider studio or system stock
    conditions.push(`(provider = 'studio' OR source = 'system')`);

    if (category && category !== 'all') {
      values.push(category);
      conditions.push(`category = $${values.length}`);
    }

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      conditions.push(`(name ILIKE $${values.length} OR EXISTS (SELECT 1 FROM unnest(tags) tag WHERE tag ILIKE $${values.length}))`);
    }

    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const query = `
      SELECT id, org_id, source, provider, category, name, tags, storage_key,
             thumbnail_url, preview_url, mime_type, file_size_bytes, width, height,
             duration_ms, is_rigged, rig_definition, author_name, author_url,
             license, attribution, is_featured, usage_count, created_at
      FROM app.assets
      WHERE ${conditions.join(' AND ')}
      ORDER BY is_featured DESC, usage_count DESC, created_at DESC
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
      authorName: row.author_name || 'AnimatePro Studio',
      authorUrl: row.author_url || null,
      license: row.license || 'AnimatePro Studio License',
      attribution: row.attribution || null,
      isFeatured: row.is_featured,
      usageCount: row.usage_count,
    }));

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
      provider: this.key,
    };
  }

  async getDetails(id) {
    const { rows } = await serviceQuery(
      `SELECT * FROM app.assets WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      id: r.id,
      provider: r.provider || 'studio',
      name: r.name,
      category: r.category,
      assetType: r.category,
      thumbnailUrl: r.thumbnail_url,
      previewUrl: r.preview_url,
      downloadUrl: r.preview_url,
      width: r.width,
      height: r.height,
      durationMs: r.duration_ms,
      mimeType: r.mime_type,
      tags: r.tags || [],
      isRigged: r.is_rigged,
      rigDefinition: r.rig_definition,
      authorName: r.author_name,
      license: r.license,
      attribution: r.attribution,
    };
  }
}

module.exports = StudioAssetProvider;

