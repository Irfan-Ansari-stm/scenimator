const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class UnsplashAssetProvider extends BaseAssetProvider {
  constructor() {
    super('unsplash', 'Unsplash Photography', ['photo', 'image', 'background']);
  }

  getApiKey() {
    return process.env.UNSPLASH_ACCESS_KEY || null;
  }

  async search({ search = '', category, page = 1, limit = 24, orientation }) {
    const apiKey = this.getApiKey();

    if (apiKey && search.trim()) {
      try {
        const url = new URL('https://api.unsplash.com/search/photos');
        url.searchParams.set('query', search.trim());
        url.searchParams.set('page', String(page));
        url.searchParams.set('per_page', String(limit));
        if (orientation) url.searchParams.set('orientation', orientation);

        const res = await fetch(url.toString(), {
          headers: {
            Authorization: `Client-ID ${apiKey}`,
            'Accept-Version': 'v1',
          },
          signal: AbortSignal.timeout(5000),
        });

        if (res.ok) {
          const data = await res.json();
          const items = (data.results || []).map((p) => ({
            id: `unsplash-${p.id}`,
            provider: 'unsplash',
            providerAssetId: p.id,
            name: p.alt_description || p.description || 'Unsplash Photography',
            category: 'photo',
            assetType: 'photo',
            thumbnailUrl: p.urls?.small || p.urls?.thumb,
            previewUrl: p.urls?.regular || p.urls?.full,
            downloadUrl: p.links?.download || p.urls?.full,
            width: p.width,
            height: p.height,
            mimeType: 'image/jpeg',
            tags: (p.tags || []).map((t) => t.title).filter(Boolean),
            authorName: p.user?.name || 'Unsplash Creator',
            authorUrl: p.user?.links?.html || 'https://unsplash.com',
            license: 'Unsplash License (Free Commercial Use)',
            attribution: `Photo by ${p.user?.name || 'Creator'} on Unsplash`,
            isFeatured: false,
            usageCount: p.likes || 0,
          }));

          return {
            items,
            total: data.total || items.length,
            page,
            limit,
            pages: data.total_pages || 1,
            provider: this.key,
          };
        }
      } catch (err) {
        // Fall back gracefully to internal curated photography library
      }
    }

    // Fallback: Query internal curated Unsplash database assets
    const conditions = ["deleted_at IS NULL", "provider = 'unsplash'"];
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
      provider: 'unsplash',
      providerAssetId: row.id,
      name: row.name,
      category: 'photo',
      assetType: 'photo',
      thumbnailUrl: row.thumbnail_url,
      previewUrl: row.preview_url,
      downloadUrl: row.download_url || row.preview_url,
      width: row.width,
      height: row.height,
      mimeType: row.mime_type,
      tags: row.tags || [],
      authorName: row.author_name || 'Unsplash Creator',
      authorUrl: row.author_url || 'https://unsplash.com',
      license: row.license || 'Unsplash License',
      attribution: row.attribution || `Photo from Unsplash`,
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

module.exports = UnsplashAssetProvider;

