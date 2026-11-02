const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class LottieAssetProvider extends BaseAssetProvider {
  constructor() {
    super('lottie', 'Lottie & Open Vectors', ['animation', 'vector', 'icon', 'shape']);
  }

  async search({ search = '', category, page = 1, limit = 24 }) {
    const conditions = ["deleted_at IS NULL", "(provider = 'lottie' OR category = 'animation')"];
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
      provider: 'lottie',
      providerAssetId: row.id,
      name: row.name,
      category: 'animation',
      assetType: 'animation',
      thumbnailUrl: row.thumbnail_url,
      previewUrl: row.preview_url,
      downloadUrl: row.download_url || row.preview_url,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      mimeType: row.mime_type,
      tags: row.tags || [],
      authorName: row.author_name || 'Open Lottie Community',
      authorUrl: row.author_url || 'https://lottiefiles.com',
      license: row.license || 'MIT / Creative Commons',
      attribution: row.attribution || 'Animation by Lottie Community',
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

module.exports = LottieAssetProvider;

