const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class AudioAssetProvider extends BaseAssetProvider {
  constructor() {
    super('audio', 'AnimatePro Sound FX & Audio', ['audio', 'sound_effect', 'music']);
  }

  async search({ search = '', category, page = 1, limit = 24 }) {
    const conditions = ["deleted_at IS NULL", "category = 'audio'"];
    const values = [];

    if (search && search.trim()) {
      values.push(`%${search.trim()}%`);
      conditions.push(`(name ILIKE $${values.length} OR EXISTS (SELECT 1 FROM unnest(tags) tag WHERE tag ILIKE $${values.length}))`);
    }

    const offset = (page - 1) * limit;
    values.push(limit, offset);

    const query = `
      SELECT * FROM app.assets
      WHERE ${conditions.join(' AND ')}
      ORDER BY is_featured DESC, created_at DESC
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

    const items = rowsRes.rows.map((row) => ({
      id: row.id,
      provider: 'audio',
      providerAssetId: row.id,
      name: row.name,
      category: 'audio',
      assetType: 'audio',
      thumbnailUrl: row.thumbnail_url,
      previewUrl: row.preview_url,
      downloadUrl: row.download_url || row.preview_url,
      durationMs: row.duration_ms,
      mimeType: row.mime_type,
      tags: row.tags || [],
      authorName: row.author_name || 'AnimatePro Audio Suite',
      license: row.license || 'Creative Commons CC0',
      attribution: row.attribution || 'Royalty-Free Audio',
      isFeatured: row.is_featured,
      usageCount: row.usage_count,
    }));

    const total = countRes.rows[0]?.total || items.length;

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit) || 1,
      provider: this.key,
    };
  }
}

module.exports = AudioAssetProvider;

