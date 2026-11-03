const router = require('express').Router();
const { z } = require('zod');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const requireAdmin = require('../../middleware/requireAdmin');
const validate = require('../../middleware/validate');
const { serviceQuery, withTransaction } = require('../../db/context');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');

// ------------------------------------------------------------- 1. Public / Browsable Endpoints

// GET /api/text-presets - List all public & tenant typography presets
router.get('/', optionalAuth, async (req, res) => {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 24, maxLimit: 100 });
  const { category, search, featured, sort } = req.query;

  const conditions = ['deleted_at IS NULL', 'is_public = true'];
  const values = [];

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length} OR text_content ILIKE $${values.length})`);
  }

  if (featured === 'true') {
    conditions.push('is_featured = true');
  }

  let orderBy = 'is_featured DESC, usage_count DESC, created_at DESC';
  if (sort === 'name') orderBy = 'name ASC';
  else if (sort === 'recent') orderBy = 'created_at DESC';
  else if (sort === 'popular') orderBy = 'usage_count DESC, created_at DESC';

  values.push(limit, offset);

  const query = `
    SELECT id, org_id, name, description, category, text_content, font_family,
           font_size, font_weight, font_style, text_color, text_align, line_height,
           letter_spacing, text_transform, text_decoration, stroke_color, stroke_width,
           shadow_config, gradient_config, animation_preset, animation_config,
           preview_thumbnail, is_public, is_featured, usage_count, created_at
    FROM app.text_presets
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const countQuery = `
    SELECT count(*)::int AS total
    FROM app.text_presets
    WHERE ${conditions.join(' AND ')}
  `;

  const [rowsRes, countRes] = await Promise.all([
    serviceQuery(query, values),
    serviceQuery(countQuery, values.slice(0, values.length - 2)),
  ]);

  const total = countRes.rows[0]?.total || 0;
  const page = Math.floor(offset / limit) + 1;

  res.status(200).json({
    items: rowsRes.rows,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  });
});

// GET /api/text-presets/categories - Categories breakdown with counts
router.get('/categories', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT category, count(*)::int AS count
    FROM app.text_presets
    WHERE deleted_at IS NULL AND is_public = true
    GROUP BY category
    ORDER BY count DESC, category ASC
  `);
  res.status(200).json(rows);
});

// GET /api/text-presets/featured - Curated featured typography presets
router.get('/featured', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.text_presets
    WHERE deleted_at IS NULL AND is_public = true AND is_featured = true
    ORDER BY usage_count DESC, created_at DESC
    LIMIT 12
  `);
  res.status(200).json(rows);
});

// GET /api/text-presets/:id - Single preset details
router.get('/:id', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT * FROM app.text_presets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Text preset not found.');
  res.status(200).json(rows[0]);
});

// POST /api/text-presets/:id/use - Prepare canvas object payload and increment usage
router.post('/:id/use', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `UPDATE app.text_presets SET usage_count = usage_count + 1 WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Text preset not found.');

  const p = rows[0];

  // Calculate default width and height based on character length and font size
  const charCount = (p.text_content || 'Heading').length;
  const approxWidth = Math.max(260, Math.min(1600, Math.round(charCount * p.font_size * 0.65)));
  const approxHeight = Math.max(60, Math.round(p.font_size * (p.line_height || 1.25) * 1.3));

  // Build animation keyframe curves if the preset specifies an animation
  const tracks = [];
  if (p.animation_preset === 'bounce') {
    tracks.push({
      property: 'scale_x',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.2, easing: 'bounce' },
        { timeMs: 600, valueNumeric: 1.15, easing: 'ease_out' },
        { timeMs: 900, valueNumeric: 1.0, easing: 'ease_in_out' },
      ],
    });
    tracks.push({
      property: 'scale_y',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.2, easing: 'bounce' },
        { timeMs: 600, valueNumeric: 1.15, easing: 'ease_out' },
        { timeMs: 900, valueNumeric: 1.0, easing: 'ease_in_out' },
      ],
    });
    tracks.push({
      property: 'opacity',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'linear' },
        { timeMs: 300, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
  } else if (p.animation_preset === 'scale_in') {
    tracks.push({
      property: 'scale_x',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'ease_out' },
        { timeMs: 500, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
    tracks.push({
      property: 'scale_y',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'ease_out' },
        { timeMs: 500, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
    tracks.push({
      property: 'opacity',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'linear' },
        { timeMs: 300, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
  } else if (p.animation_preset === 'slide_in') {
    tracks.push({
      property: 'position_y',
      keyframes: [
        { timeMs: 0, valueNumeric: -100, easing: 'ease_out' }, // relative offset
        { timeMs: 600, valueNumeric: 0, easing: 'ease_out' },
      ],
    });
    tracks.push({
      property: 'opacity',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'linear' },
        { timeMs: 400, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
  } else if (p.animation_preset === 'neon_glow' || p.animation_preset === 'fade_in') {
    tracks.push({
      property: 'opacity',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'linear' },
        { timeMs: 500, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
  }

  res.status(200).json({
    success: true,
    preset: p,
    objectPayload: {
      objectType: 'text',
      name: p.name,
      width: approxWidth,
      height: approxHeight,
      fillColor: p.text_color || '#FFFFFF',
      strokeColor: p.stroke_color || undefined,
      strokeWidth: p.stroke_width ? Number(p.stroke_width) : 0,
      properties: {
        text: p.text_content,
        fontFamily: p.font_family,
        fontSize: p.font_size,
        fontWeight: p.font_weight,
        fontStyle: p.font_style,
        align: p.text_align,
        lineHeight: Number(p.line_height || 1.2),
        letterSpacing: Number(p.letter_spacing || 0),
        textTransform: p.text_transform || 'none',
        animationPreset: p.animation_preset,
      },
    },
    animationTracks: tracks,
  });
});

// ------------------------------------------------------------- 2. Authenticated Management Endpoints
router.use(requireAuth, requireOrgContext);

// POST /api/text-presets - Create new text preset
router.post(
  '/',
  validate({
    body: z.object({
      name: z.string().min(1).max(200),
      description: z.string().max(500).optional(),
      category: z.string().min(1).max(50),
      textContent: z.string().min(1).max(1000),
      fontFamily: z.string().optional(),
      fontSize: z.number().int().min(8).max(400).optional(),
      fontWeight: z.number().int().min(100).max(900).optional(),
      fontStyle: z.string().optional(),
      textColor: z.string().optional(),
      textAlign: z.string().optional(),
      lineHeight: z.number().optional(),
      letterSpacing: z.number().optional(),
      textTransform: z.string().optional(),
      strokeColor: z.string().optional(),
      strokeWidth: z.number().optional(),
      animationPreset: z.string().optional(),
      isPublic: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const b = req.body;
    const { rows } = await withTransaction({ userId: req.user.id, orgId: req.orgId }, async (client) => {
      return client.query(
        `INSERT INTO app.text_presets (
          org_id, created_by, name, description, category, text_content,
          font_family, font_size, font_weight, font_style, text_color,
          text_align, line_height, letter_spacing, text_transform,
          stroke_color, stroke_width, animation_preset, is_public
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19
        ) RETURNING *`,
        [
          req.orgId,
          req.user.id,
          b.name,
          b.description || null,
          b.category,
          b.textContent,
          b.fontFamily || 'Figtree, sans-serif',
          b.fontSize || 48,
          b.fontWeight || 700,
          b.fontStyle || 'normal',
          b.textColor || '#FFFFFF',
          b.textAlign || 'left',
          b.lineHeight || 1.2,
          b.letterSpacing || 0,
          b.textTransform || 'none',
          b.strokeColor || null,
          b.strokeWidth || 0,
          b.animationPreset || 'none',
          b.isPublic ?? false,
        ]
      );
    });

    res.status(201).json(rows[0]);
  }
);

// PUT /api/text-presets/:id - Update preset
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  const fields = ['updated_at = now()'];
  const values = [id];

  const allowed = [
    ['name', 'name'],
    ['description', 'description'],
    ['category', 'category'],
    ['textContent', 'text_content'],
    ['fontFamily', 'font_family'],
    ['fontSize', 'font_size'],
    ['fontWeight', 'font_weight'],
    ['fontStyle', 'font_style'],
    ['textColor', 'text_color'],
    ['textAlign', 'text_align'],
    ['lineHeight', 'line_height'],
    ['letterSpacing', 'letter_spacing'],
    ['textTransform', 'text_transform'],
    ['strokeColor', 'stroke_color'],
    ['strokeWidth', 'stroke_width'],
    ['animationPreset', 'animation_preset'],
    ['isPublic', 'is_public'],
    ['isFeatured', 'is_featured'],
  ];

  for (const [key, col] of allowed) {
    if (b[key] !== undefined) {
      values.push(b[key]);
      fields.push(`${col} = $${values.length}`);
    }
  }

  const { rows } = await serviceQuery(
    `UPDATE app.text_presets SET ${fields.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    values
  );

  if (!rows.length) throw ApiError.notFound('Text preset not found.');
  res.status(200).json(rows[0]);
});

// DELETE /api/text-presets/:id - Soft delete preset
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const { rowCount } = await serviceQuery(
    `UPDATE app.text_presets SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rowCount) throw ApiError.notFound('Text preset not found.');
  res.status(204).send();
});

// ------------------------------------------------------------- 3. Super Admin Management Endpoints
router.get('/admin/all', requireAdmin, async (req, res) => {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.text_presets WHERE deleted_at IS NULL ORDER BY is_featured DESC, usage_count DESC, created_at DESC`
  );
  res.status(200).json(rows);
});

router.patch(
  '/admin/:id',
  requireAdmin,
  async (req, res) => {
    const { id } = req.params;
    const b = req.body;
    const fields = ['updated_at = now()'];
    const values = [id];

    if (b.isPublic !== undefined) {
      values.push(b.isPublic);
      fields.push(`is_public = $${values.length}`);
    }
    if (b.isFeatured !== undefined) {
      values.push(b.isFeatured);
      fields.push(`is_featured = $${values.length}`);
    }
    if (b.category) {
      values.push(b.category);
      fields.push(`category = $${values.length}`);
    }
    if (b.name) {
      values.push(b.name);
      fields.push(`name = $${values.length}`);
    }
    if (b.description !== undefined) {
      values.push(b.description);
      fields.push(`description = $${values.length}`);
    }

    const { rows } = await serviceQuery(
      `UPDATE app.text_presets SET ${fields.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (!rows.length) throw ApiError.notFound('Text preset not found.');
    res.status(200).json(rows[0]);
  }
);

module.exports = router;
