const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class PixabayAssetProvider extends BaseAssetProvider {
  constructor() {
    super('pixabay', 'Pixabay Creative Commons', [
      'illustration', 'vector', 'icon', 'photo', 'audio'
    ]);
  }

  getApiKey() {
    return process.env.PIXABAY_API_KEY || null;
  }

  async search({ search = '', category, page = 1, limit = 24, orientation }) {
    const apiKey = this.getApiKey();

    if (apiKey && search.trim()) {
      try {
        const url = new URL('https://pixabay.com/api/');
        url.searchParams.set('key', apiKey);
        url.searchParams.set('q', search.trim());
        url.searchParams.set('page', String(page));
        url.searchParams.set('per_page', String(limit));

        if (category === 'vector') url.searchParams.set('image_type', 'vector');
        else if (category === 'illustration') url.searchParams.set('image_type', 'illustration');
        else if (category === 'photo') url.searchParams.set('image_type', 'photo');
        else url.searchParams.set('image_type', 'all');

        const res = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
        if (res.ok) {
          const data = await res.json();
          const items = (data.hits || []).map((h) => ({
            id: `pixabay-${h.id}`,
            provider: 'pixabay',
            providerAssetId: String(h.id),
            name: (h.tags || 'Creative Artwork').split(',')[0].trim(),
            category: h.type === 'vector/svg' ? 'vector' : h.type === 'illustration' ? 'illustration' : 'photo',
            assetType: h.type || 'illustration',
            thumbnailUrl: h.previewURL || h.webformatURL,
            previewUrl: h.webformatURL || h.largeImageURL,
            downloadUrl: h.largeImageURL || h.webformatURL,
            width: h.imageWidth,
            height: h.imageHeight,
            mimeType: h.type === 'vector/svg' ? 'image/svg+xml' : 'image/jpeg',
            tags: (h.tags || '').split(',').map((t) => t.trim()),
            authorName: h.user || 'Pixabay Artist',
            authorUrl: `https://pixabay.com/users/${h.user}-${h.user_id}/`,
            license: 'Pixabay License (Free for Commercial Use)',
            attribution: `Image by ${h.user} from Pixabay`,
            isFeatured: false,
            usageCount: h.likes || 0,
          }));

          return {
            items,
            total: data.totalHits || items.length,
            page,
            limit,
            pages: Math.ceil((data.totalHits || items.length) / limit) || 1,
            provider: this.key,
          };
        }
      } catch (err) {
        // Fall back gracefully to internal curated Pixabay library
      }
    }

    // Fallback: Query internal curated Pixabay database assets
    const conditions = ["deleted_at IS NULL", "provider = 'pixabay'"];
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
      provider: 'pixabay',
      providerAssetId: row.id,
      name: row.name,
      category: row.category,
      assetType: row.category,
      thumbnailUrl: row.thumbnail_url,
      previewUrl: row.preview_url,
      downloadUrl: row.download_url || row.preview_url,
      width: row.width,
      height: row.height,
      mimeType: row.mime_type,
      tags: row.tags || [],
      authorName: row.author_name || 'Pixabay Artist',
      authorUrl: row.author_url || 'https://pixabay.com',
      license: row.license || 'Pixabay License',
      attribution: row.attribution || 'Media from Pixabay',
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

module.exports = PixabayAssetProvider;

