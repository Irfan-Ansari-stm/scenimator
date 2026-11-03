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

// GET /api/elements - List all public & tenant element presets
router.get('/', optionalAuth, async (req, res) => {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 120 });
  const { category, search, element_type, featured, sort } = req.query;

  const conditions = ['deleted_at IS NULL', 'is_public = true'];
  const values = [];

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }

  if (element_type && element_type !== 'all') {
    values.push(element_type);
    conditions.push(`element_type = $${values.length}`);
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(name ILIKE $${values.length} OR description ILIKE $${values.length} OR category ILIKE $${values.length} OR array_to_string(tags, ' ') ILIKE $${values.length})`);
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
    SELECT id, org_id, name, description, category, element_type, path_data, view_box,
           default_width, default_height, fill_color, stroke_color, stroke_width,
           stroke_style, opacity, properties_config, animation_preset, animation_config,
           tags, license_info, provider, preview_thumbnail, is_public, is_featured,
           usage_count, created_at
    FROM app.element_presets
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const countQuery = `
    SELECT count(*)::int AS total
    FROM app.element_presets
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

// GET /api/elements/categories - Category breakdown with counts
router.get('/categories', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT category, count(*)::int AS count
    FROM app.element_presets
    WHERE deleted_at IS NULL AND is_public = true
    GROUP BY category
    ORDER BY count DESC, category ASC
  `);
  res.status(200).json(rows);
});

// GET /api/elements/featured - Curated featured motion and UI elements
router.get('/featured', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.element_presets
    WHERE deleted_at IS NULL AND is_public = true AND is_featured = true
    ORDER BY usage_count DESC, created_at DESC
    LIMIT 16
  `);
  res.status(200).json(rows);
});

// GET /api/elements/:id/preview - Element preview metadata
router.get('/:id/preview', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT id, name, category, element_type, path_data, view_box, default_width, default_height,
            fill_color, stroke_color, stroke_width, stroke_style, animation_preset, tags, provider
     FROM app.element_presets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Element preset not found.');
  res.status(200).json(rows[0]);
});

// GET /api/elements/:id - Single element preset details
router.get('/:id', optionalAuth, async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT * FROM app.element_presets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Element preset not found.');
  res.status(200).json(rows[0]);
});

// POST /api/elements/:id/use - Increment usage and generate editor object payload & animation tracks
router.post('/:id/use', optionalAuth, async (req, res) => {
  const { id } = req.params;

  const { rows } = await serviceQuery(
    `UPDATE app.element_presets SET usage_count = usage_count + 1 WHERE id = $1 AND deleted_at IS NULL RETURNING *`,
    [id]
  );
  if (!rows.length) throw ApiError.notFound('Element preset not found.');

  const p = rows[0];

  // Build animation keyframe curves if the preset specifies an animation
  const tracks = [];
  if (p.animation_preset === 'pulse') {
    tracks.push({
      property: 'scale_x',
      keyframes: [
        { timeMs: 0, valueNumeric: 1.0, easing: 'ease_in_out' },
        { timeMs: 600, valueNumeric: 1.15, easing: 'ease_in_out' },
        { timeMs: 1200, valueNumeric: 1.0, easing: 'ease_in_out' },
      ],
    });
    tracks.push({
      property: 'scale_y',
      keyframes: [
        { timeMs: 0, valueNumeric: 1.0, easing: 'ease_in_out' },
        { timeMs: 600, valueNumeric: 1.15, easing: 'ease_in_out' },
        { timeMs: 1200, valueNumeric: 1.0, easing: 'ease_in_out' },
      ],
    });
  } else if (p.animation_preset === 'rotate') {
    tracks.push({
      property: 'rotation_deg',
      keyframes: [
        { timeMs: 0, valueNumeric: 0, easing: 'linear' },
        { timeMs: 2500, valueNumeric: 360, easing: 'linear' },
      ],
    });
  } else if (p.animation_preset === 'bounce') {
    tracks.push({
      property: 'scale_x',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.1, easing: 'bounce' },
        { timeMs: 600, valueNumeric: 1.12, easing: 'ease_out' },
        { timeMs: 900, valueNumeric: 1.0, easing: 'ease_in_out' },
      ],
    });
    tracks.push({
      property: 'scale_y',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.1, easing: 'bounce' },
        { timeMs: 600, valueNumeric: 1.12, easing: 'ease_out' },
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
  } else if (p.animation_preset === 'slide_in') {
    tracks.push({
      property: 'opacity',
      keyframes: [
        { timeMs: 0, valueNumeric: 0.0, easing: 'linear' },
        { timeMs: 350, valueNumeric: 1.0, easing: 'ease_out' },
      ],
    });
    tracks.push({
      property: 'position_x',
      keyframes: [
        { timeMs: 0, valueNumeric: -120, easing: 'ease_out' },
        { timeMs: 550, valueNumeric: 0, easing: 'ease_out' },
      ],
    });
  }

  res.status(200).json({
    success: true,
    preset: p,
    objectPayload: {
      objectType: 'shape',
      name: p.name,
      width: p.default_width || 240,
      height: p.default_height || 160,
      fillColor: p.fill_color || '#6E56FF',
      strokeColor: p.stroke_width > 0 ? (p.stroke_color || '#FFFFFF') : null,
      strokeWidth: p.stroke_width ? Number(p.stroke_width) : 0,
      opacity: p.opacity ? Number(p.opacity) : 1.0,
      properties: {
        shape: 'path',
        pathData: p.path_data || null,
        viewBox: p.view_box || '0 0 100 100',
        strokeStyle: p.stroke_style || 'solid',
        elementPresetId: p.id,
        category: p.category,
        elementType: p.element_type,
        animationPreset: p.animation_preset,
      },
    },
    animationTracks: tracks,
  });
});

// ------------------------------------------------------------- 2. Authenticated Management Endpoints
router.use(requireAuth, requireOrgContext);

// POST /api/elements - Create new element preset
router.post(
  '/',
  validate({
    body: z.object({
      name: z.string().min(1).max(200),
      description: z.string().optional().nullable(),
      category: z.string().min(1).max(100),
      element_type: z.string().default('vector'),
      path_data: z.string().optional().nullable(),
      view_box: z.string().default('0 0 100 100'),
      default_width: z.number().int().min(10).max(3840).default(240),
      default_height: z.number().int().min(10).max(2160).default(160),
      fill_color: z.string().default('#6E56FF'),
      stroke_color: z.string().optional().nullable(),
      stroke_width: z.number().min(0).max(50).default(0),
      stroke_style: z.string().default('solid'),
      opacity: z.number().min(0).max(1).default(1.0),
      animation_preset: z.string().default('none'),
      tags: z.array(z.string()).default([]),
      is_public: z.boolean().default(true),
      is_featured: z.boolean().default(false),
    }),
  }),
  async (req, res) => {
    const b = req.body;
    const orgId = req.org?.id;
    const userId = req.user?.id;

    const query = `
      INSERT INTO app.element_presets (
        org_id, created_by, name, description, category, element_type, path_data, view_box,
        default_width, default_height, fill_color, stroke_color, stroke_width,
        stroke_style, opacity, animation_preset, tags, is_public, is_featured
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      RETURNING *
    `;

    const values = [
      orgId,
      userId,
      b.name,
      b.description || null,
      b.category,
      b.element_type,
      b.path_data || null,
      b.view_box || '0 0 100 100',
      b.default_width,
      b.default_height,
      b.fill_color,
      b.stroke_color || null,
      b.stroke_width,
      b.stroke_style,
      b.opacity,
      b.animation_preset,
      b.tags,
      b.is_public,
      b.is_featured,
    ];

    const { rows } = await serviceQuery(query, values);
    res.status(201).json(rows[0]);
  }
);

// PUT /api/elements/:id - Update element preset
router.put(
  '/:id',
  validate({
    body: z.object({
      name: z.string().min(1).max(200).optional(),
      description: z.string().optional().nullable(),
      category: z.string().min(1).max(100).optional(),
      element_type: z.string().optional(),
      path_data: z.string().optional().nullable(),
      view_box: z.string().optional(),
      default_width: z.number().int().min(10).max(3840).optional(),
      default_height: z.number().int().min(10).max(2160).optional(),
      fill_color: z.string().optional(),
      stroke_color: z.string().optional().nullable(),
      stroke_width: z.number().min(0).max(50).optional(),
      stroke_style: z.string().optional(),
      opacity: z.number().min(0).max(1).optional(),
      animation_preset: z.string().optional(),
      tags: z.array(z.string()).optional(),
      is_public: z.boolean().optional(),
      is_featured: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params;
    const b = req.body;
    const isSuperAdmin = req.user?.is_super_admin;
    const orgId = req.org?.id;

    // Check ownership
    const { rows: existing } = await serviceQuery(
      `SELECT * FROM app.element_presets WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );
    if (!existing.length) throw ApiError.notFound('Element preset not found.');

    const el = existing[0];
    if (!isSuperAdmin && el.org_id && el.org_id !== orgId) {
      throw ApiError.forbidden('You do not have permission to modify this element preset.');
    }

    const updates = [];
    const values = [];

    const fields = [
      'name', 'description', 'category', 'element_type', 'path_data', 'view_box',
      'default_width', 'default_height', 'fill_color', 'stroke_color', 'stroke_width',
      'stroke_style', 'opacity', 'animation_preset', 'tags', 'is_public', 'is_featured'
    ];

    for (const f of fields) {
      if (b[f] !== undefined) {
        values.push(b[f]);
        updates.push(`${f} = $${values.length}`);
      }
    }

    if (!updates.length) {
      return res.status(200).json(el);
    }

    values.push(id);
    const query = `
      UPDATE app.element_presets
      SET ${updates.join(', ')}, updated_at = now()
      WHERE id = $${values.length}
      RETURNING *
    `;

    const { rows } = await serviceQuery(query, values);
    res.status(200).json(rows[0]);
  }
);

// DELETE /api/elements/:id - Soft delete element preset
router.delete('/:id', async (req, res) => {
  const { id } = req.params;
  const isSuperAdmin = req.user?.is_super_admin;
  const orgId = req.org?.id;

  const { rows: existing } = await serviceQuery(
    `SELECT * FROM app.element_presets WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (!existing.length) throw ApiError.notFound('Element preset not found.');

  const el = existing[0];
  if (!isSuperAdmin && el.org_id && el.org_id !== orgId) {
    throw ApiError.forbidden('You do not have permission to delete this element preset.');
  }

  await serviceQuery(
    `UPDATE app.element_presets SET deleted_at = now() WHERE id = $1`,
    [id]
  );

  res.status(204).end();
});

// ------------------------------------------------------------- 3. Super Admin Management Endpoints
router.use(requireAdmin);

// GET /api/elements/admin/all - Super Admin listing of all element presets
router.get('/admin/all', async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.element_presets
    WHERE deleted_at IS NULL
    ORDER BY is_featured DESC, usage_count DESC, created_at DESC
  `);
  res.status(200).json(rows);
});

// PATCH /api/elements/admin/:id - Super Admin direct patch
router.patch('/admin/:id', async (req, res) => {
  const { id } = req.params;
  const b = req.body;

  const fields = [
    'name', 'description', 'category', 'element_type', 'path_data', 'view_box',
    'default_width', 'default_height', 'fill_color', 'stroke_color', 'stroke_width',
    'stroke_style', 'opacity', 'animation_preset', 'tags', 'is_public', 'is_featured'
  ];

  const updates = [];
  const values = [];

  for (const f of fields) {
    if (b[f] !== undefined) {
      values.push(b[f]);
      updates.push(`${f} = $${values.length}`);
    }
  }

  if (!updates.length) {
    const { rows } = await serviceQuery(`SELECT * FROM app.element_presets WHERE id = $1`, [id]);
    return res.status(200).json(rows[0]);
  }

  values.push(id);
  const query = `
    UPDATE app.element_presets
    SET ${updates.join(', ')}, updated_at = now()
    WHERE id = $${values.length}
    RETURNING *
  `;

  const { rows } = await serviceQuery(query, values);
  res.status(200).json(rows[0]);
});

module.exports = router;

