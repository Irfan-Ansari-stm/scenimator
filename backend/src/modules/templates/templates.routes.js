const router = require('express').Router();
const { z } = require('zod');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const requireAdmin = require('../../middleware/requireAdmin');
const validate = require('../../middleware/validate');
const { serviceQuery, withTransaction } = require('../../db/context');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');
const projectsService = require('../projects/projects.service');

// ------------------------------------------------------------- 1. List Templates
// GET /api/templates
router.get('/', optionalAuth, async (req, res) => {
  const { limit, offset } = parsePagination(req.query, { defaultLimit: 24, maxLimit: 100 });
  const { category, search, sort, featured } = req.query;

  const conditions = ['td.is_public = true', 'p.deleted_at IS NULL'];
  const values = [];

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`td.category = $${values.length}`);
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(p.name ILIKE $${values.length} OR td.description ILIKE $${values.length})`);
  }

  if (featured === 'true') {
    conditions.push(`td.is_featured = true`);
  }

  let orderBy = 'td.usage_count DESC, td.created_at DESC';
  if (sort === 'recent') orderBy = 'td.created_at DESC';
  else if (sort === 'name') orderBy = 'p.name ASC';
  else if (sort === 'popular') orderBy = 'td.usage_count DESC, td.created_at DESC';

  values.push(limit, offset);

  const query = `
    SELECT 
      p.id, 
      p.name, 
      p.canvas_width, 
      p.canvas_height, 
      p.duration_ms,
      p.background_color,
      p.thumbnail_url, 
      td.category, 
      td.description, 
      td.usage_count,
      td.is_featured,
      td.published_at,
      td.created_at,
      (SELECT count(*)::int FROM app.scenes sc WHERE sc.project_id = p.id) AS scene_count,
      (SELECT count(*)::int FROM app.objects obj JOIN app.scenes sc ON sc.id = obj.scene_id WHERE sc.project_id = p.id) AS object_count
    FROM app.template_details td
    JOIN app.projects p ON p.id = td.project_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY ${orderBy}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);
  res.status(200).json(rows);
});

// -------------------------------------------------------- 2. Template Categories
// GET /api/templates/categories
router.get('/categories', async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT td.category, count(*)::int AS count
    FROM app.template_details td
    JOIN app.projects p ON p.id = td.project_id
    WHERE td.is_public = true AND p.deleted_at IS NULL
    GROUP BY td.category
    ORDER BY count DESC, td.category ASC
  `);
  res.status(200).json(rows);
});

// -------------------------------------------------------- 3. Featured Templates
// GET /api/templates/featured
router.get('/featured', async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT 
      p.id, p.name, p.canvas_width, p.canvas_height, p.duration_ms, p.background_color,
      p.thumbnail_url, td.category, td.description, td.usage_count, td.is_featured
    FROM app.template_details td
    JOIN app.projects p ON p.id = td.project_id
    WHERE td.is_public = true AND td.is_featured = true AND p.deleted_at IS NULL
    ORDER BY td.usage_count DESC
    LIMIT 12
  `);
  res.status(200).json(rows);
});

// ------------------------------------------------------- 4. Template Preview Data
// GET /api/templates/:id/preview
router.get('/:id/preview', async (req, res) => {
  const { id } = req.params;
  const { rows: pRows } = await serviceQuery(
    `SELECT p.*, td.category, td.description, td.usage_count, td.is_featured
     FROM app.template_details td
     JOIN app.projects p ON p.id = td.project_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [id]
  );
  if (pRows.length === 0) throw ApiError.notFound('Template not found.');

  const template = pRows[0];

  const [scenes, objects] = await Promise.all([
    serviceQuery(`SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`, [id]),
    serviceQuery(`
      SELECT o.id, o.scene_id, o.name, o.object_type, o.position_x, o.position_y, o.width, o.height,
             o.rotation_deg, o.scale_x, o.scale_y, o.opacity, o.fill_color, o.stroke_color, o.stroke_width, o.properties
      FROM app.objects o
      JOIN app.scenes s ON s.id = o.scene_id
      WHERE s.project_id = $1
      ORDER BY o.z_index ASC
    `, [id]),
  ]);

  res.status(200).json({
    template,
    scenes: scenes.rows,
    objects: objects.rows,
  });
});

// ------------------------------------------------------------- 5. Template Details
// GET /api/templates/:id
router.get('/:id', async (req, res) => {
  const { id } = req.params;
  const { rows } = await serviceQuery(
    `SELECT p.*, td.category, td.description, td.usage_count, td.is_featured, td.published_at
     FROM app.template_details td
     JOIN app.projects p ON p.id = td.project_id
     WHERE p.id = $1 AND p.deleted_at IS NULL`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Template not found.');
  res.status(200).json(rows[0]);
});

// ------------------------------------------------------------- 6. Use Template
// POST /api/templates/:id/use
router.post(
  '/:id/use',
  requireAuth,
  requireOrgContext,
  validate({
    body: z.object({
      projectName: z.string().min(1).max(120).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params;
    const { projectName } = req.body;

    // Verify source template exists
    const { rows: tRows } = await serviceQuery(
      `SELECT p.id, p.name FROM app.projects p 
       JOIN app.template_details td ON td.project_id = p.id
       WHERE p.id = $1 AND td.is_public = true AND p.deleted_at IS NULL`,
      [id]
    );
    if (tRows.length === 0) throw ApiError.notFound('Template not found or not published.');

    const source = tRows[0];
    const newName = projectName || source.name;

    // Deep clone the template project into user's org
    const newProject = await projectsService.duplicateProject(req.user.id, req.orgId, id, {
      name: newName,
    });

    // Mark cloned copy as regular project (not a template)
    await serviceQuery(`UPDATE app.projects SET is_template = false WHERE id = $1`, [newProject.id]);

    // Increment template usage counter
    await serviceQuery(
      `UPDATE app.template_details SET usage_count = usage_count + 1 WHERE project_id = $1`,
      [id]
    );

    // Audit log
    await logAction({
      orgId: req.orgId,
      actorUserId: req.user.id,
      action: 'template.used',
      targetType: 'project',
      targetId: newProject.id,
      metadata: { sourceTemplateId: id, sourceTemplateName: source.name },
    });

    res.status(201).json({
      success: true,
      projectId: newProject.id,
      project: newProject,
    });
  }
);

// ------------------------------------------------- 7. Admin Template Management
// GET /api/templates/admin/all
router.get('/admin/all', requireAuth, requireAdmin, async (req, res) => {
  const { rows } = await serviceQuery(`
    SELECT 
      p.id, p.name, p.canvas_width, p.canvas_height, p.duration_ms, p.background_color,
      td.category, td.description, td.is_public, td.is_featured, td.usage_count, td.created_at, td.published_at,
      u.email AS creator_email
    FROM app.template_details td
    JOIN app.projects p ON p.id = td.project_id
    LEFT JOIN app.users u ON u.id = p.owner_id
    WHERE p.deleted_at IS NULL
    ORDER BY td.created_at DESC
  `);
  res.status(200).json(rows);
});

// PATCH /api/templates/admin/:id
router.patch(
  '/admin/:id',
  requireAuth,
  requireAdmin,
  validate({
    body: z.object({
      category: z.string().min(1).optional(),
      description: z.string().max(1000).optional(),
      isPublic: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params;
    const fields = [];
    const values = [];

    if (req.body.category !== undefined) {
      values.push(req.body.category);
      fields.push(`category = $${values.length}`);
    }
    if (req.body.description !== undefined) {
      values.push(req.body.description);
      fields.push(`description = $${values.length}`);
    }
    if (req.body.isPublic !== undefined) {
      values.push(req.body.isPublic);
      fields.push(`is_public = $${values.length}`);
      if (req.body.isPublic) {
        fields.push(`published_at = now()`);
      }
    }
    if (req.body.isFeatured !== undefined) {
      values.push(req.body.isFeatured);
      fields.push(`is_featured = $${values.length}`);
    }

    if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
    values.push(id);

    const { rows } = await serviceQuery(
      `UPDATE app.template_details SET ${fields.join(', ')} WHERE project_id = $${values.length} RETURNING *`,
      values
    );
    if (rows.length === 0) throw ApiError.notFound('Template not found.');

    await logAction({
      actorUserId: req.user.id,
      actorIsAdmin: true,
      action: 'admin.template_updated',
      targetType: 'template',
      targetId: id,
      metadata: req.body,
    });

    res.status(200).json(rows[0]);
  }
);

// DELETE /api/templates/admin/:id
router.delete('/admin/:id', requireAuth, requireAdmin, async (req, res) => {
  const { id } = req.params;
  await serviceQuery(`UPDATE app.template_details SET is_public = false WHERE project_id = $1`, [id]);
  await serviceQuery(`UPDATE app.projects SET deleted_at = now() WHERE id = $1`, [id]);

  await logAction({
    actorUserId: req.user.id,
    actorIsAdmin: true,
    action: 'admin.template_deleted',
    targetType: 'template',
    targetId: id,
  });

  res.status(204).send();
});

module.exports = router;

