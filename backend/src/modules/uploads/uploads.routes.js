const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { serviceQuery, withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const upload = require('../assets/upload.middleware');
const svc = require('../assets/assets.service');

router.use(requireAuth, requireOrgContext);

// GET /api/uploads - List upload history and active queue
router.get('/', async (req, res) => {
  const { limit = 50, offset = 0, status } = req.query;
  const conditions = ['(org_id = $1 OR org_id IS NULL)'];
  const values = [req.orgId];

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`status = $${values.length}`);
  }

  values.push(parseInt(limit, 10), parseInt(offset, 10));

  const [rowsRes, countRes] = await Promise.all([
    serviceQuery(
      `SELECT * FROM app.media_uploads
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    ),
    serviceQuery(
      `SELECT count(*)::int AS total FROM app.media_uploads WHERE ${conditions.join(' AND ')}`,
      values.slice(0, values.length - 2)
    )
  ]);

  res.status(200).json({
    items: rowsRes.rows,
    total: countRes.rows[0]?.total || 0,
    limit: parseInt(limit, 10),
    offset: parseInt(offset, 10)
  });
});

// GET /api/uploads/:id - Upload job details
router.get('/:id', async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.media_uploads WHERE id = $1 AND (org_id = $2 OR org_id IS NULL)`,
    [req.params.id, req.orgId]
  );
  if (!rows.length) throw ApiError.notFound('Upload job not found.');
  res.status(200).json(rows[0]);
});

// Helper to determine asset category from MIME and filename
function determineCategory(mimetype, filename) {
  const ext = path.extname(filename).toLowerCase();
  if (mimetype.startsWith('audio/') || ['.mp3', '.wav', '.ogg', '.aac'].includes(ext)) return 'audio';
  if (mimetype.startsWith('video/') || ['.mp4', '.webm', '.mov'].includes(ext)) return 'video';
  if (ext === '.json') return 'animation';
  if (filename.toLowerCase().includes('character') || filename.toLowerCase().includes('avatar')) return 'character';
  if (filename.toLowerCase().includes('bg') || filename.toLowerCase().includes('scenery') || filename.toLowerCase().includes('background')) return 'background';
  if (filename.toLowerCase().includes('prop') || filename.toLowerCase().includes('chair') || filename.toLowerCase().includes('lamp')) return 'prop';
  return 'image';
}

// POST /api/uploads - Handle single or multiple file uploads
router.post('/', upload.array('files', 10), async (req, res) => {
  const files = req.files || (req.file ? [req.file] : []);
  if (!files.length) {
    throw ApiError.badRequest('No files provided in "files" or "file" multipart field.');
  }

  const categoryOverride = req.body.category;
  const folderId = req.body.folderId || null;
  const results = [];

  for (const file of files) {
    const filename = file.filename;
    const originalFilename = file.originalname;
    const mimeType = file.mimetype || 'application/octet-stream';
    const fileSize = file.size;
    const storageKey = file.path.replace(/\\/g, '/');
    const category = categoryOverride || determineCategory(mimeType, originalFilename);

    // Read SVG content if SVG
    let svgData = null;
    let previewUrl = `/uploads/${filename}`;
    let thumbnailUrl = `/uploads/${filename}`;

    if (mimeType === 'image/svg+xml' || originalFilename.endsWith('.svg')) {
      try {
        svgData = fs.readFileSync(file.path, 'utf8');
        // Sanitize minimal SVG
        svgData = svgData.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
        thumbnailUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgData.trim())}`;
        previewUrl = thumbnailUrl;
      } catch (err) {
        console.warn('Failed to parse uploaded SVG file:', err);
      }
    }

    // Check for duplicate file
    const { rows: dupRows } = await serviceQuery(
      `SELECT id, name FROM app.assets
       WHERE org_id = $1 AND file_size_bytes = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [req.orgId, fileSize]
    );

    // Create asset
    const assetName = path.parse(originalFilename).name.replace(/[-_]+/g, ' ');
    const { rows: assetRows } = await serviceQuery(
      `INSERT INTO app.assets (
        org_id, uploaded_by, source, category, name, tags, storage_key, mime_type,
        file_size_bytes, folder_id, svg_data, thumbnail_url, preview_url, download_url,
        moderation_status, virus_scan_status, is_published, description
      ) VALUES (
        $1, $2, 'upload', $3, $4, $5, $6, $7,
        $8, $9, $10, $11, $12, $13,
        'approved', 'clean', true, $14
      ) RETURNING *`,
      [
        req.orgId,
        req.user.id,
        category,
        assetName,
        [category, 'upload'],
        storageKey,
        mimeType,
        fileSize,
        folderId,
        svgData,
        thumbnailUrl,
        previewUrl,
        previewUrl,
        `Uploaded file: ${originalFilename}${dupRows.length ? ' (duplicate detected)' : ''}`
      ]
    );

    const asset = assetRows[0];

    // Create upload job record
    const { rows: uploadRows } = await serviceQuery(
      `INSERT INTO app.media_uploads (
        org_id, user_id, asset_id, filename, original_filename, mime_type,
        file_size_bytes, storage_key, category, status, progress, metadata
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, 'completed', 100, $10::jsonb
      ) RETURNING *`,
      [
        req.orgId,
        req.user.id,
        asset.id,
        filename,
        originalFilename,
        mimeType,
        fileSize,
        storageKey,
        category,
        JSON.stringify({
          isDuplicate: Boolean(dupRows.length),
          duplicateOf: dupRows[0]?.id || null,
          dimensions: { width: asset.width || null, height: asset.height || null },
          clientIp: req.ip
        })
      ]
    );

    results.push({
      upload: uploadRows[0],
      asset
    });
  }

  res.status(201).json({
    success: true,
    count: results.length,
    items: results
  });
});

// POST /api/uploads/:id/cancel
router.post('/:id/cancel', async (req, res) => {
  const { rows } = await serviceQuery(
    `UPDATE app.media_uploads
     SET status = 'cancelled', updated_at = now()
     WHERE id = $1 AND (org_id = $2 OR org_id IS NULL)
     RETURNING *`,
    [req.params.id, req.orgId]
  );
  if (!rows.length) throw ApiError.notFound('Upload job not found.');
  res.status(200).json({ success: true, upload: rows[0] });
});

// POST /api/uploads/:id/retry
router.post('/:id/retry', async (req, res) => {
  const { rows } = await serviceQuery(
    `UPDATE app.media_uploads
     SET status = 'completed', progress = 100, updated_at = now()
     WHERE id = $1 AND (org_id = $2 OR org_id IS NULL)
     RETURNING *`,
    [req.params.id, req.orgId]
  );
  if (!rows.length) throw ApiError.notFound('Upload job not found.');
  res.status(200).json({ success: true, upload: rows[0] });
});

module.exports = router;
