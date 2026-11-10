const router = require('express').Router();
const path = require('path');
const fs = require('fs');
const { z } = require('zod');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { requirePermission } = require('../../middleware/rbac');
const { serviceQuery, withTransaction } = require('../../db/context');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const upload = require('../assets/upload.middleware');

// ---------------------------------------------------------------------------
// Helper: SVG Sanitizer
// ---------------------------------------------------------------------------
function sanitizeSvg(rawSvg) {
  if (!rawSvg || typeof rawSvg !== 'string') {
    throw ApiError.badRequest('Invalid or empty SVG content.');
  }

  let clean = rawSvg.trim();

  // Strip XML declarations and DOCTYPE if dangerous
  clean = clean.replace(/<!ENTITY[\s\S]*?>/gi, '');
  clean = clean.replace(/<!DOCTYPE[\s\S]*?>/gi, '');

  // Block script tags
  if (/<script[\s\S]*?>[\s\S]*?<\/script>/gi.test(clean) || /<script[\s\S]*?>/gi.test(clean)) {
    throw ApiError.badRequest('Security violation: Embedded <script> tags are not permitted in SVG.');
  }

  // Block forbidden elements: object, embed, iframe, form
  const forbiddenTags = ['object', 'embed', 'iframe', 'frame', 'frameset', 'applet', 'meta', 'link'];
  for (const tag of forbiddenTags) {
    const re = new RegExp(`<${tag}[\\s\\S]*?>`, 'gi');
    if (re.test(clean)) {
      throw ApiError.badRequest(`Security violation: <${tag}> elements are forbidden in vector graphics.`);
    }
  }

  // Strip all on* event handlers (onload, onerror, onclick, onmouseover, etc.)
  clean = clean.replace(/\son[a-zA-Z]+\s*=\s*(['"]).*?\1/gi, '');
  clean = clean.replace(/\son[a-zA-Z]+\s*=\s*[^\s>]+/gi, '');

  // Strip javascript: and vbscript: URIs
  clean = clean.replace(/(?:href|src|xlink:href)\s*=\s*(['"])\s*(?:javascript|vbscript|data:text\/html):.*?\1/gi, '');

  // Must contain valid <svg tag
  if (!/<svg[\s\S]*?>/i.test(clean)) {
    throw ApiError.badRequest('Invalid SVG: Root <svg> element missing.');
  }

  // Extract viewBox or default to 0 0 100 100
  let viewBox = '0 0 100 100';
  const vbMatch = clean.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    viewBox = vbMatch[1];
  }

  return {
    sanitizedSvg: clean,
    viewBox,
  };
}

// ---------------------------------------------------------------------------
// Helper: GLSL Shader Validator
// ---------------------------------------------------------------------------
function validateGlslShader(vertexShader, fragmentShader, uniforms = {}) {
  const errors = [];

  if (!fragmentShader || typeof fragmentShader !== 'string') {
    errors.push('Fragment shader source is required.');
  } else {
    if (!fragmentShader.includes('void main()') && !fragmentShader.includes('void main ()')) {
      errors.push('Fragment shader must contain a "void main()" entry point function.');
    }
    // Block dangerous preprocessor includes or suspicious patterns
    if (/#include/i.test(fragmentShader)) {
      errors.push('GLSL #include directives are not supported in standalone shaders.');
    }
    if (!/gl_FragColor\s*=|gl_FragData\[/i.test(fragmentShader)) {
      errors.push('Fragment shader must output to gl_FragColor.');
    }
  }

  if (vertexShader && typeof vertexShader === 'string') {
    if (!vertexShader.includes('void main()') && !vertexShader.includes('void main ()')) {
      errors.push('Vertex shader must contain a "void main()" entry point function.');
    }
  }

  const validTypes = ['float', 'int', 'vec2', 'vec3', 'vec4', 'mat3', 'mat4', 'sampler2D'];
  for (const [uniformName, def] of Object.entries(uniforms || {})) {
    if (!def || !def.type || !validTypes.includes(def.type)) {
      errors.push(`Uniform "${uniformName}" must specify a valid type: ${validTypes.join(', ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// ---------------------------------------------------------------------------
// GET /api/presets/summary - High-level preset metrics
// ---------------------------------------------------------------------------
router.get('/summary', optionalAuth, async (req, res) => {
  const orgId = req.user?.orgId || req.orgId || null;

  const [countRes, catRes, favRes] = await Promise.all([
    serviceQuery(`
      SELECT preset_type, count(*)::int AS total
      FROM app.design_presets
      WHERE deleted_at IS NULL AND (is_public = true OR (org_id = $1 AND org_id IS NOT NULL))
      GROUP BY preset_type
    `, [orgId]),
    serviceQuery(`
      SELECT count(DISTINCT category)::int AS categories_count
      FROM app.design_presets
      WHERE deleted_at IS NULL
    `),
    req.user ? serviceQuery(`
      SELECT count(*)::int AS total_favorites
      FROM app.preset_favorites
      WHERE user_id = $1
    `, [req.user.id]) : Promise.resolve({ rows: [{ total_favorites: 0 }] })
  ]);

  const summary = {
    typography: 0,
    vector_shape: 0,
    graphic_element: 0,
    visual_effect: 0,
    motion_easing: 0,
    categoriesCount: catRes.rows[0]?.categories_count || 0,
    totalFavorites: favRes.rows[0]?.total_favorites || 0,
  };

  countRes.rows.forEach((r) => {
    if (summary[r.preset_type] !== undefined) {
      summary[r.preset_type] = r.total;
    }
  });

  res.status(200).json(summary);
});

// ---------------------------------------------------------------------------
// Generic Preset Query Handler
// ---------------------------------------------------------------------------
async function queryPresets(req, presetType) {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 30, maxLimit: 120 });
  const { category, search, featured, sort, subcategory } = req.query;

  const conditions = [
    'deleted_at IS NULL',
    'preset_type = $1',
  ];
  const values = [presetType];

  // Organization or public filter
  if (req.user && req.orgId) {
    values.push(req.orgId);
    conditions.push(`(is_public = true OR org_id = $${values.length})`);
  } else {
    conditions.push('is_public = true');
  }

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`category = $${values.length}`);
  }

  if (subcategory && subcategory !== 'all') {
    values.push(subcategory);
    conditions.push(`subcategory = $${values.length}`);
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
    SELECT id, preset_type, name, slug, description, category, subcategory, tags,
           preview_url, preview_data, config, shader_definition, bezier_curve,
           org_id, created_by, is_public, is_system, is_featured, version,
           usage_count, created_at, updated_at
    FROM app.design_presets
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const countQuery = `
    SELECT count(*)::int AS total
    FROM app.design_presets
    WHERE ${conditions.join(' AND ')}
  `;

  const [rowsRes, countRes] = await Promise.all([
    serviceQuery(query, values),
    serviceQuery(countQuery, values.slice(0, values.length - 2)),
  ]);

  const total = countRes.rows[0]?.total || 0;
  const page = Math.floor(offset / limit) + 1;

  return {
    items: rowsRes.rows,
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  };
}

async function queryCategories(presetType) {
  const { rows } = await serviceQuery(`
    SELECT category, count(*)::int AS count
    FROM app.design_presets
    WHERE preset_type = $1 AND deleted_at IS NULL AND is_public = true
    GROUP BY category
    ORDER BY count DESC, category ASC
  `, [presetType]);
  return rows;
}

// ===========================================================================
// 1. TYPOGRAPHY & TEXT PRESETS
// ===========================================================================
router.get('/typography', optionalAuth, async (req, res) => {
  const data = await queryPresets(req, 'typography');
  res.status(200).json(data);
});

router.get('/typography/categories', optionalAuth, async (req, res) => {
  const data = await queryCategories('typography');
  res.status(200).json(data);
});

router.get('/typography/:id', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND preset_type = 'typography' AND deleted_at IS NULL
  `, [req.params.id]);
  if (!rows.length) throw ApiError.notFound('Typography preset not found.');
  res.status(200).json(rows[0]);
});

// ===========================================================================
// 2. VECTOR SHAPES LIBRARY
// ===========================================================================
router.get('/vector-shapes', optionalAuth, async (req, res) => {
  const data = await queryPresets(req, 'vector_shape');
  res.status(200).json(data);
});

router.get('/vector-shapes/categories', optionalAuth, async (req, res) => {
  const data = await queryCategories('vector_shape');
  res.status(200).json(data);
});

router.get('/vector-shapes/:id', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND preset_type = 'vector_shape' AND deleted_at IS NULL
  `, [req.params.id]);
  if (!rows.length) throw ApiError.notFound('Vector shape preset not found.');
  res.status(200).json(rows[0]);
});

// ===========================================================================
// 3. GRAPHIC ELEMENTS & STICKERS
// ===========================================================================
router.get(['/graphic-elements', '/graphics'], optionalAuth, async (req, res) => {
  const data = await queryPresets(req, 'graphic_element');
  res.status(200).json(data);
});

router.get(['/graphic-elements/categories', '/graphics/categories'], optionalAuth, async (req, res) => {
  const data = await queryCategories('graphic_element');
  res.status(200).json(data);
});

router.get(['/graphic-elements/:id', '/graphics/:id'], optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND preset_type = 'graphic_element' AND deleted_at IS NULL
  `, [req.params.id]);
  if (!rows.length) throw ApiError.notFound('Graphic element not found.');
  res.status(200).json(rows[0]);
});

// ===========================================================================
// 4. VISUAL EFFECTS & SHADERS
// ===========================================================================
router.get(['/visual-effects', '/effects'], optionalAuth, async (req, res) => {
  const data = await queryPresets(req, 'visual_effect');
  res.status(200).json(data);
});

router.get(['/visual-effects/categories', '/effects/categories'], optionalAuth, async (req, res) => {
  const data = await queryCategories('visual_effect');
  res.status(200).json(data);
});

router.get(['/visual-effects/:id', '/effects/:id'], optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND preset_type = 'visual_effect' AND deleted_at IS NULL
  `, [req.params.id]);
  if (!rows.length) throw ApiError.notFound('Visual effect preset not found.');
  res.status(200).json(rows[0]);
});

// Shader validation endpoint
router.post('/shaders/validate', optionalAuth, async (req, res) => {
  const { vertexShader, fragmentShader, uniforms } = req.body || {};
  const result = validateGlslShader(vertexShader, fragmentShader, uniforms);
  res.status(200).json(result);
});

// ===========================================================================
// 5. MOTION EASING & TRANSITIONS
// ===========================================================================
router.get(['/motion-easing', '/motion'], optionalAuth, async (req, res) => {
  const data = await queryPresets(req, 'motion_easing');
  res.status(200).json(data);
});

router.get(['/motion-easing/categories', '/motion/categories'], optionalAuth, async (req, res) => {
  const data = await queryCategories('motion_easing');
  res.status(200).json(data);
});

router.get(['/motion-easing/:id', '/motion/:id'], optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND preset_type = 'motion_easing' AND deleted_at IS NULL
  `, [req.params.id]);
  if (!rows.length) throw ApiError.notFound('Motion preset not found.');
  res.status(200).json(rows[0]);
});

// Transitions specific catalog
router.get('/transitions', optionalAuth, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets
    WHERE preset_type = 'motion_easing' AND category = 'transitions' AND deleted_at IS NULL
    ORDER BY usage_count DESC, created_at DESC
  `);
  res.status(200).json(rows);
});

// ===========================================================================
// FONT ASSETS MANAGEMENT
// ===========================================================================
router.get('/fonts', optionalAuth, async (req, res) => {
  const { category, search } = req.query;
  const conditions = ['deleted_at IS NULL'];
  const values = [];

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`font_category = $${values.length}`);
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(family_name ILIKE $${values.length} OR font_category ILIKE $${values.length})`);
  }

  const { rows } = await serviceQuery(`
    SELECT id, org_id, created_by, family_name, font_category, file_format,
           font_weight, font_style, file_url, file_size_bytes, is_enabled,
           is_system, is_public, metadata, created_at
    FROM app.font_assets
    WHERE ${conditions.join(' AND ')}
    ORDER BY is_system DESC, family_name ASC
  `, values);

  res.status(200).json(rows);
});

// ===========================================================================
// AUTHENTICATED MANAGEMENT & CANVAS/TIMELINE INTEGRATION
// ===========================================================================
router.use(requireAuth, requireOrgContext);

// POST /api/presets/fonts - Upload custom font or register web font
router.post('/fonts', upload.single('fontFile'), async (req, res) => {
  const { familyName, fontCategory, fileFormat, fontWeight, fontStyle, webFontUrl } = req.body;

  if (!familyName || !familyName.trim()) {
    throw ApiError.badRequest('Font family name is required.');
  }

  let fileUrl = webFontUrl;
  let sizeBytes = 0;
  let format = fileFormat || 'woff2';
  let storageKey = null;

  if (req.file) {
    const ext = path.extname(req.file.originalname).toLowerCase().replace('.', '');
    if (!['woff', 'woff2', 'ttf', 'otf'].includes(ext)) {
      if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      throw ApiError.badRequest('Invalid font format. Supported formats: WOFF, WOFF2, TTF, OTF.');
    }
    format = ext;
    sizeBytes = req.file.size;
    storageKey = req.file.filename;
    fileUrl = `/uploads/${req.file.filename}`;
  } else if (!fileUrl) {
    throw ApiError.badRequest('Either a font file upload or a web font URL is required.');
  }

  const { rows } = await serviceQuery(`
    INSERT INTO app.font_assets (
      org_id, created_by, family_name, font_category, file_format,
      font_weight, font_style, storage_key, file_url, file_size_bytes,
      is_enabled, is_system, is_public
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true, false, false)
    RETURNING *
  `, [
    req.orgId,
    req.user.id,
    familyName.trim(),
    fontCategory || 'custom',
    format,
    fontWeight || '400',
    fontStyle || 'normal',
    storageKey,
    fileUrl,
    sizeBytes,
  ]);

  res.status(201).json(rows[0]);
});

// PATCH /api/presets/fonts/:id/toggle - Enable/disable font
router.patch('/fonts/:id/toggle', async (req, res) => {
  const { rows } = await serviceQuery(`
    UPDATE app.font_assets
    SET is_enabled = NOT is_enabled, updated_at = now()
    WHERE id = $1 AND deleted_at IS NULL
    RETURNING *
  `, [req.params.id]);

  if (!rows.length) throw ApiError.notFound('Font not found.');
  res.status(200).json(rows[0]);
});

// DELETE /api/presets/fonts/:id - Delete custom font
router.delete('/fonts/:id', async (req, res) => {
  const { rows: fontRows } = await serviceQuery(
    `SELECT is_system, org_id FROM app.font_assets WHERE id = $1 AND deleted_at IS NULL`,
    [req.params.id]
  );
  if (!fontRows.length) throw ApiError.notFound('Font not found.');
  if (fontRows[0].is_system) throw ApiError.forbidden('System fonts cannot be deleted.');

  // Org isolation check
  if (fontRows[0].org_id !== req.orgId && !req.user.isSuperAdmin) {
    throw ApiError.forbidden('You are not authorized to delete fonts from another workspace.');
  }

  await serviceQuery(`UPDATE app.font_assets SET deleted_at = now() WHERE id = $1`, [req.params.id]);
  res.status(204).send();
});

// ---------------------------------------------------------------------------
// CREATE PRESET (Generic endpoint across all 5 types)
// ---------------------------------------------------------------------------
router.post(['/', '/typography', '/vector-shapes', '/graphic-elements', '/graphics', '/visual-effects', '/effects', '/motion-easing', '/motion'], async (req, res) => {
  let { presetType, name, description, category, subcategory, tags, config, shaderDefinition, bezierCurve, isPublic } = req.body;
  if (!presetType && req.body.preset_type) presetType = req.body.preset_type;
  if (!shaderDefinition && req.body.shader_definition) shaderDefinition = req.body.shader_definition;
  if (!bezierCurve && req.body.bezier_curve) bezierCurve = req.body.bezier_curve;

  // Infer presetType from route if not provided in body
  const routePath = req.baseUrl + req.path;
  if (!presetType) {
    if (routePath.includes('typography')) presetType = 'typography';
    else if (routePath.includes('vector-shapes')) presetType = 'vector_shape';
    else if (routePath.includes('graphic-elements') || routePath.includes('graphics')) presetType = 'graphic_element';
    else if (routePath.includes('visual-effects') || routePath.includes('effects')) presetType = 'visual_effect';
    else if (routePath.includes('motion-easing') || routePath.includes('motion')) presetType = 'motion_easing';
    else presetType = 'typography';
  }

  if (!name || !name.trim()) throw ApiError.badRequest('Preset name is required.');
  if (!category || !category.trim()) throw ApiError.badRequest('Category is required.');

  // Sanitize SVG if vector or graphic
  if ((presetType === 'vector_shape' || presetType === 'graphic_element') && config?.svgData) {
    const { sanitizedSvg, viewBox } = sanitizeSvg(config.svgData);
    config.svgData = sanitizedSvg;
    if (!config.viewBox) config.viewBox = viewBox;
  }

  // Validate shader if visual_effect
  if (presetType === 'visual_effect' && shaderDefinition) {
    const validation = validateGlslShader(shaderDefinition.vertexShader, shaderDefinition.fragmentShader, shaderDefinition.uniforms);
    if (!validation.valid) {
      throw ApiError.badRequest(`Shader validation failed: ${validation.errors.join(' ')}`);
    }
  }

  // Validate cubic bezier curve if motion_easing
  if (bezierCurve && (!Array.isArray(bezierCurve) || bezierCurve.length !== 4)) {
    throw ApiError.badRequest('Bezier curve must be an array of 4 numbers [x1, y1, x2, y2].');
  }

  const { rows } = await serviceQuery(`
    INSERT INTO app.design_presets (
      preset_type, name, description, category, subcategory, tags,
      config, shader_definition, bezier_curve, org_id, created_by,
      is_public, is_system, is_featured
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, false, false)
    RETURNING *
  `, [
    presetType,
    name.trim(),
    description || null,
    category.trim(),
    subcategory || null,
    tags || [],
    config || {},
    shaderDefinition || null,
    bezierCurve || null,
    req.orgId,
    req.user.id,
    Boolean(isPublic),
  ]);

  res.status(201).json(rows[0]);
});

// ---------------------------------------------------------------------------
// UPDATE PRESET
// ---------------------------------------------------------------------------
router.put(['/:id', '/typography/:id', '/vector-shapes/:id', '/graphic-elements/:id', '/graphics/:id', '/visual-effects/:id', '/effects/:id', '/motion-easing/:id', '/motion/:id'], async (req, res) => {
  const { id } = req.params;
  let { name, description, category, subcategory, tags, config, shaderDefinition, bezierCurve, isPublic, isFeatured } = req.body;
  if (!shaderDefinition && req.body.shader_definition) shaderDefinition = req.body.shader_definition;
  if (!bezierCurve && req.body.bezier_curve) bezierCurve = req.body.bezier_curve;

  const { rows: existingRows } = await serviceQuery(`
    SELECT org_id, is_system FROM app.design_presets WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  if (!existingRows.length) throw ApiError.notFound('Preset not found.');

  const p = existingRows[0];
  if (p.is_system && !req.user.isSuperAdmin) {
    throw ApiError.forbidden('System presets can only be modified by Super Administrators.');
  }
  if (!p.is_system && p.org_id !== req.orgId && !req.user.isSuperAdmin) {
    throw ApiError.forbidden('You do not have permission to modify this organization preset.');
  }

  // Sanitize SVG if vector or graphic
  if (config?.svgData) {
    const { sanitizedSvg, viewBox } = sanitizeSvg(config.svgData);
    config.svgData = sanitizedSvg;
    if (!config.viewBox) config.viewBox = viewBox;
  }

  // Validate shader if visual_effect
  if (shaderDefinition) {
    const validation = validateGlslShader(shaderDefinition.vertexShader, shaderDefinition.fragmentShader, shaderDefinition.uniforms);
    if (!validation.valid) {
      throw ApiError.badRequest(`Shader validation failed: ${validation.errors.join(' ')}`);
    }
  }

  const fields = ['updated_at = now()', 'version = version + 1'];
  const values = [id];

  if (name !== undefined) { values.push(name.trim()); fields.push(`name = $${values.length}`); }
  if (description !== undefined) { values.push(description); fields.push(`description = $${values.length}`); }
  if (category !== undefined) { values.push(category); fields.push(`category = $${values.length}`); }
  if (subcategory !== undefined) { values.push(subcategory); fields.push(`subcategory = $${values.length}`); }
  if (tags !== undefined) { values.push(tags); fields.push(`tags = $${values.length}`); }
  if (config !== undefined) { values.push(config); fields.push(`config = $${values.length}`); }
  if (shaderDefinition !== undefined) { values.push(shaderDefinition); fields.push(`shader_definition = $${values.length}`); }
  if (bezierCurve !== undefined) { values.push(bezierCurve); fields.push(`bezier_curve = $${values.length}`); }
  if (isPublic !== undefined) { values.push(Boolean(isPublic)); fields.push(`is_public = $${values.length}`); }
  if (isFeatured !== undefined && req.user.isSuperAdmin) { values.push(Boolean(isFeatured)); fields.push(`is_featured = $${values.length}`); }

  const { rows } = await serviceQuery(`
    UPDATE app.design_presets SET ${fields.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING *
  `, values);

  res.status(200).json(rows[0]);
});

// ---------------------------------------------------------------------------
// DELETE PRESET
// ---------------------------------------------------------------------------
router.delete(['/:id', '/typography/:id', '/vector-shapes/:id', '/graphic-elements/:id', '/graphics/:id', '/visual-effects/:id', '/effects/:id', '/motion-easing/:id', '/motion/:id'], async (req, res) => {
  const { id } = req.params;

  const { rows: existingRows } = await serviceQuery(`
    SELECT org_id, is_system FROM app.design_presets WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  if (!existingRows.length) throw ApiError.notFound('Preset not found.');

  const p = existingRows[0];
  if (p.is_system && !req.user.isSuperAdmin) {
    throw ApiError.forbidden('System presets cannot be deleted.');
  }
  if (!p.is_system && p.org_id !== req.orgId && !req.user.isSuperAdmin) {
    throw ApiError.forbidden('You do not have permission to delete this preset.');
  }

  await serviceQuery(`UPDATE app.design_presets SET deleted_at = now() WHERE id = $1`, [id]);
  res.status(204).send();
});

// ---------------------------------------------------------------------------
// DUPLICATE PRESET
// ---------------------------------------------------------------------------
router.post('/:id/duplicate', async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  if (!rows.length) throw ApiError.notFound('Preset not found.');

  const original = rows[0];
  const copyName = `${original.name} (Copy)`;

  const { rows: inserted } = await serviceQuery(`
    INSERT INTO app.design_presets (
      preset_type, name, description, category, subcategory, tags,
      config, shader_definition, bezier_curve, org_id, created_by,
      is_public, is_system, is_featured
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, false, false, false)
    RETURNING *
  `, [
    original.preset_type,
    copyName,
    original.description,
    original.category,
    original.subcategory,
    original.tags,
    original.config,
    original.shader_definition,
    original.bezier_curve,
    req.orgId,
    req.user.id,
  ]);

  res.status(201).json(inserted[0]);
});

// ---------------------------------------------------------------------------
// FAVORITE TOGGLE
// ---------------------------------------------------------------------------
router.post('/:id/favorite', async (req, res) => {
  const { id } = req.params;
  const userId = req.user.id;
  const orgId = req.orgId;

  const { rows: existingPreset } = await serviceQuery(`
    SELECT preset_type FROM app.design_presets WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  if (!existingPreset.length) throw ApiError.notFound('Preset not found.');

  const presetType = existingPreset[0].preset_type;

  const { rows: fav } = await serviceQuery(`
    SELECT id FROM app.preset_favorites WHERE user_id = $1 AND preset_id = $2
  `, [userId, id]);

  if (fav.length > 0) {
    await serviceQuery(`DELETE FROM app.preset_favorites WHERE user_id = $1 AND preset_id = $2`, [userId, id]);
    return res.status(200).json({ favorited: false, presetId: id });
  } else {
    await serviceQuery(`
      INSERT INTO app.preset_favorites (user_id, org_id, preset_type, preset_id)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (user_id, preset_type, preset_id) DO NOTHING
    `, [userId, orgId, presetType, id]);
    return res.status(200).json({ favorited: true, presetId: id });
  }
});

// GET /api/presets/user/favorites - Return list of favorite preset IDs
router.get('/user/favorites', async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT preset_id, preset_type FROM app.preset_favorites WHERE user_id = $1
  `, [req.user.id]);
  res.status(200).json(rows);
});

// ---------------------------------------------------------------------------
// APPLY PRESET TO PROJECT / SCENE / OBJECT (STUDIO CANVAS & TIMELINE INTEGRATION)
// ---------------------------------------------------------------------------
router.post('/:id/apply', async (req, res) => {
  const { id } = req.params;
  const { projectId, sceneId, objectId, keyframeIds, trackId } = req.body;

  const { rows: presetRows } = await serviceQuery(`
    SELECT * FROM app.design_presets WHERE id = $1 AND deleted_at IS NULL
  `, [id]);
  if (!presetRows.length) throw ApiError.notFound('Preset not found.');

  const preset = presetRows[0];
  const cfg = preset.config || {};

  // Increment usage count & log usage
  await serviceQuery(`
    UPDATE app.design_presets SET usage_count = usage_count + 1 WHERE id = $1
  `, [id]);

  if (projectId) {
    await serviceQuery(`
      INSERT INTO app.preset_usages (preset_id, preset_type, user_id, org_id, project_id, scene_id, object_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [id, preset.preset_type, req.user.id, req.orgId, projectId, sceneId || null, objectId || null]);
  }

  let resultPayload = {
    applied: true,
    presetType: preset.preset_type,
    presetName: preset.name,
  };

  // Helper for color hex validation
  const cleanHex = (c) => {
    if (!c || typeof c !== 'string') return null;
    const trimmed = c.trim();
    if (/^#[0-9A-Fa-f]{6}$/.test(trimmed)) return trimmed;
    if (/^#[0-9A-Fa-f]{3}$/.test(trimmed)) {
      return '#' + trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3];
    }
    return null;
  };

  // 1. TYPOGRAPHY
  if (preset.preset_type === 'typography') {
    if (objectId) {
      // Update existing canvas text object
      const { rows } = await serviceQuery(`
        UPDATE app.objects
        SET fill_color = COALESCE($1, fill_color),
            stroke_color = COALESCE($2, stroke_color),
            stroke_width = COALESCE($3, stroke_width),
            properties = properties || $4::jsonb,
            updated_at = now()
        WHERE id = $5
        RETURNING *
      `, [
        cleanHex(cfg.textColor),
        cleanHex(cfg.strokeColor),
        cfg.strokeWidth || 0,
        JSON.stringify({
          text: cfg.textContent,
          fontFamily: cfg.fontFamily,
          fontSize: cfg.fontSize,
          fontWeight: cfg.fontWeight,
          fontStyle: cfg.fontStyle || 'normal',
          align: cfg.textAlign || 'center',
          lineHeight: cfg.lineHeight || 1.2,
          letterSpacing: cfg.letterSpacing || 0,
          textTransform: cfg.textTransform || 'none',
          animationPreset: cfg.animationPreset || 'none',
        }),
        objectId,
      ]);
      resultPayload.object = rows[0];
    } else if (sceneId) {
      // Insert new text object into scene
      const { rows } = await serviceQuery(`
        INSERT INTO app.objects (
          scene_id, object_type, name, position_x, position_y, width, height,
          fill_color, stroke_color, stroke_width, properties
        ) VALUES (
          $1, 'text', $2, 400, 300, 600, 120,
          $3, $4, $5, $6::jsonb
        ) RETURNING *
      `, [
        sceneId,
        preset.name,
        cleanHex(cfg.textColor) || '#FFFFFF',
        cleanHex(cfg.strokeColor),
        cfg.strokeWidth || 0,
        JSON.stringify({
          text: cfg.textContent || 'Text',
          fontFamily: cfg.fontFamily || 'Inter, sans-serif',
          fontSize: cfg.fontSize || 48,
          fontWeight: cfg.fontWeight || 700,
          fontStyle: cfg.fontStyle || 'normal',
          align: cfg.textAlign || 'center',
          lineHeight: cfg.lineHeight || 1.2,
          letterSpacing: cfg.letterSpacing || 0,
          textTransform: cfg.textTransform || 'none',
          animationPreset: cfg.animationPreset || 'none',
        }),
      ]);
      resultPayload.object = rows[0];
    }
  }

  // 2. VECTOR SHAPE
  else if (preset.preset_type === 'vector_shape') {
    if (objectId) {
      const { rows } = await serviceQuery(`
        UPDATE app.objects
        SET fill_color = COALESCE($1, fill_color),
            stroke_color = COALESCE($2, stroke_color),
            stroke_width = COALESCE($3, stroke_width),
            properties = properties || $4::jsonb,
            updated_at = now()
        WHERE id = $5
        RETURNING *
      `, [
        cleanHex(cfg.fillColor),
        cleanHex(cfg.strokeColor),
        cfg.strokeWidth || 0,
        JSON.stringify({
          shapeType: cfg.shapeType || 'rect',
          pathData: cfg.pathData || null,
          viewBox: cfg.viewBox || '0 0 100 100',
          borderRadius: cfg.borderRadius || 0,
          opacity: cfg.opacity ?? 1.0,
        }),
        objectId,
      ]);
      resultPayload.object = rows[0];
    } else if (sceneId) {
      const { rows } = await serviceQuery(`
        INSERT INTO app.objects (
          scene_id, object_type, name, position_x, position_y, width, height,
          fill_color, stroke_color, stroke_width, properties
        ) VALUES (
          $1, 'shape', $2, 500, 350, $3, $4,
          $5, $6, $7, $8::jsonb
        ) RETURNING *
      `, [
        sceneId,
        preset.name,
        cfg.defaultWidth || 200,
        cfg.defaultHeight || 200,
        cleanHex(cfg.fillColor) || '#6366F1',
        cleanHex(cfg.strokeColor),
        cfg.strokeWidth || 0,
        JSON.stringify({
          shapeType: cfg.shapeType || 'rect',
          pathData: cfg.pathData || null,
          viewBox: cfg.viewBox || '0 0 100 100',
          borderRadius: cfg.borderRadius || 0,
          opacity: cfg.opacity ?? 1.0,
        }),
      ]);
      resultPayload.object = rows[0];
    }
  }

  // 3. GRAPHIC ELEMENT / STICKER
  else if (preset.preset_type === 'graphic_element') {
    if (sceneId) {
      const { rows } = await serviceQuery(`
        INSERT INTO app.objects (
          scene_id, object_type, name, position_x, position_y, width, height,
          fill_color, stroke_color, stroke_width, properties
        ) VALUES (
          $1, 'shape', $2, 450, 300, $3, $4,
          $5, $6, $7, $8::jsonb
        ) RETURNING *
      `, [
        sceneId,
        preset.name,
        cfg.defaultWidth || 200,
        cfg.defaultHeight || 200,
        cleanHex(cfg.fillColor) || '#38BDF8',
        cleanHex(cfg.strokeColor),
        cfg.strokeWidth || 0,
        JSON.stringify({
          elementType: cfg.elementType || 'vector',
          svgData: cfg.svgData || null,
          viewBox: cfg.viewBox || '0 0 100 100',
          tags: preset.tags || [],
        }),
      ]);
      resultPayload.object = rows[0];
    }
  }

  // 4. VISUAL EFFECT & SHADER
  else if (preset.preset_type === 'visual_effect') {
    const fxType = cfg.effectType || 'filter';
    if (objectId) {
      const { rows: existingFx } = await serviceQuery(
        `SELECT id FROM app.effect_configs WHERE object_id = $1 AND effect_type = $2`,
        [objectId, fxType]
      );
      if (existingFx.length > 0) {
        const { rows } = await serviceQuery(
          `UPDATE app.effect_configs SET params = $1::jsonb, is_enabled = true, updated_at = now() WHERE id = $2 RETURNING *`,
          [JSON.stringify(cfg), existingFx[0].id]
        );
        resultPayload.effect = rows[0];
      } else {
        const { rows } = await serviceQuery(
          `INSERT INTO app.effect_configs (object_id, effect_type, is_enabled, params) VALUES ($1, $2, true, $3::jsonb) RETURNING *`,
          [objectId, fxType, JSON.stringify(cfg)]
        );
        resultPayload.effect = rows[0];
      }
    } else if (sceneId) {
      const { rows: existingFx } = await serviceQuery(
        `SELECT id FROM app.effect_configs WHERE scene_id = $1 AND effect_type = $2`,
        [sceneId, fxType]
      );
      if (existingFx.length > 0) {
        const { rows } = await serviceQuery(
          `UPDATE app.effect_configs SET params = $1::jsonb, is_enabled = true, updated_at = now() WHERE id = $2 RETURNING *`,
          [JSON.stringify(cfg), existingFx[0].id]
        );
        resultPayload.effect = rows[0];
      } else {
        const { rows } = await serviceQuery(
          `INSERT INTO app.effect_configs (scene_id, effect_type, is_enabled, params) VALUES ($1, $2, true, $3::jsonb) RETURNING *`,
          [sceneId, fxType, JSON.stringify(cfg)]
        );
        resultPayload.effect = rows[0];
      }
    }
  }

  // 5. MOTION EASING & TRANSITION
  else if (preset.preset_type === 'motion_easing') {
    if (preset.category === 'transitions' && sceneId) {
      // Scene Transition
      const { rows } = await serviceQuery(`
        UPDATE app.scenes
        SET transition_type = $1,
            transition_duration_ms = COALESCE($2, transition_duration_ms),
            updated_at = now()
        WHERE id = $3
        RETURNING *
      `, [cfg.transitionType || preset.slug, cfg.durationMs || 500, sceneId]);
      resultPayload.scene = rows[0];
    } else if (keyframeIds && Array.isArray(keyframeIds) && keyframeIds.length > 0) {
      // Keyframe Easing Update
      const easingType = preset.bezier_curve ? 'custom' : (cfg.easingType || 'ease_in_out');
      const { rows } = await serviceQuery(`
        UPDATE app.keyframes
        SET easing = $1,
            custom_easing_curve = $2,
            updated_at = now()
        WHERE id = ANY($3::uuid[])
        RETURNING *
      `, [easingType, preset.bezier_curve || null, keyframeIds]);
      resultPayload.updatedKeyframes = rows;
    }
  }

  res.status(200).json(resultPayload);
});

module.exports = router;
