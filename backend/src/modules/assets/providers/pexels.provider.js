const BaseAssetProvider = require('./base.provider');
const { serviceQuery } = require('../../../db/context');

class PexelsAssetProvider extends BaseAssetProvider {
  constructor() {
    super('pexels', 'Pexels Media', ['photo', 'video', 'background']);
  }

  getApiKey() {
    return process.env.PEXELS_API_KEY || null;
  }

  async search({ search = '', category, page = 1, limit = 24, orientation }) {
    const apiKey = this.getApiKey();

    if (apiKey && search.trim()) {
      try {
        const isVideo = category === 'video';
        const endpoint = isVideo ? 'https://api.pexels.com/videos/search' : 'https://api.pexels.com/v1/search';
        const url = new URL(endpoint);
        url.searchParams.set('query', search.trim());
        url.searchParams.set('page', String(page));
        url.searchParams.set('per_page', String(limit));
        if (orientation) url.searchParams.set('orientation', orientation);

        const res = await fetch(url.toString(), {
          headers: { Authorization: apiKey },
          signal: AbortSignal.timeout(5000),
        });

        if (res.ok) {
          const data = await res.json();
          const items = isVideo
            ? (data.videos || []).map((v) => ({
                id: `pexels-video-${v.id}`,
                provider: 'pexels',
                providerAssetId: String(v.id),
                name: `Video Loop #${v.id}`,
                category: 'video',
                assetType: 'video',
                thumbnailUrl: v.image,
                previewUrl: v.video_files?.[0]?.link || v.url,
                downloadUrl: v.video_files?.[0]?.link,
                width: v.width,
                height: v.height,
                durationMs: (v.duration || 5) * 1000,
                mimeType: 'video/mp4',
                tags: ['video', 'loop', 'motion'],
                authorName: v.user?.name || 'Pexels Videographer',
                authorUrl: v.user?.url || 'https://pexels.com',
                license: 'Pexels License (Free to Use)',
                attribution: `Video by ${v.user?.name || 'Videographer'} on Pexels`,
                isFeatured: false,
                usageCount: 0,
              }))
            : (data.photos || []).map((p) => ({
                id: `pexels-${p.id}`,
                provider: 'pexels',
                providerAssetId: String(p.id),
                name: p.alt || `Photo #${p.id}`,
                category: 'photo',
                assetType: 'photo',
                thumbnailUrl: p.src?.medium || p.src?.tiny,
                previewUrl: p.src?.large2x || p.src?.original,
                downloadUrl: p.src?.original,
                width: p.width,
                height: p.height,
                mimeType: 'image/jpeg',
                tags: ['photo', 'pexels', 'stock'],
                authorName: p.photographer || 'Pexels Photographer',
                authorUrl: p.photographer_url || 'https://pexels.com',
                license: 'Pexels License (Free to Use)',
                attribution: `Photo by ${p.photographer} on Pexels`,
                isFeatured: false,
                usageCount: 0,
              }));

          return {
            items,
            total: data.total_results || items.length,
            page,
            limit,
            pages: Math.ceil((data.total_results || items.length) / limit) || 1,
            provider: this.key,
          };
        }
      } catch (err) {
        // Fall back gracefully
      }
    }

    // Fallback: Query internal curated Pexels database assets
    const conditions = ["deleted_at IS NULL", "provider = 'pexels'"];
    const values = [];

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
      provider: 'pexels',
      providerAssetId: row.id,
      name: row.name,
      category: row.category,
      assetType: row.category,
      thumbnailUrl: row.thumbnail_url,
      previewUrl: row.preview_url,
      downloadUrl: row.download_url || row.preview_url,
      width: row.width,
      height: row.height,
      durationMs: row.duration_ms,
      mimeType: row.mime_type,
      tags: row.tags || [],
      authorName: row.author_name || 'Pexels Creator',
      authorUrl: row.author_url || 'https://pexels.com',
      license: row.license || 'Pexels License',
      attribution: row.attribution || 'Media from Pexels',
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

module.exports = PexelsAssetProvider;

