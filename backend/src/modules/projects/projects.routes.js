const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth, optionalAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./projects.service');

const createSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  canvasWidth: z.number().int().positive().optional(),
  canvasHeight: z.number().int().positive().optional(),
  frameRate: z.number().int().min(1).max(120).optional(),
  durationMs: z.number().int().positive().optional(),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});

const updateSchema = createSchema.extend({ thumbnailUrl: z.string().url().optional(), isArchived: z.boolean().optional() });

// Public template gallery — allows guest browsing, personalized if authenticated
router.get('/templates', optionalAuth, async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listPublicTemplates(req.user?.id, { category: req.query.category, limit, offset }));
});

router.use(requireAuth, requireOrgContext);

router.get('/', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const isTemplate = req.query.isTemplate === undefined ? undefined : req.query.isTemplate === 'true';
  const isArchived = req.query.isArchived === undefined ? undefined : req.query.isArchived === 'true';
  const filter = req.query.filter || req.query.tab;
  const isTrash = req.query.isTrash === 'true' || filter === 'trash';
  res.json(await svc.listProjects(req.user.id, req.orgId, { isTemplate, isArchived, filter, isTrash, limit, offset }));
});

router.get('/versions', async (req, res) => {
  res.json(await svc.listAllOrgVersions(req.user.id, req.orgId));
});

router.post('/versions/:id/restore', async (req, res) => {
  res.json(await svc.restoreVersion(req.user.id, req.orgId, req.params.id));
});

router.post('/', validate({ body: createSchema }), async (req, res) => {
  res.status(201).json(await svc.createProject(req.user.id, req.orgId, req.body));
});

router.get('/:id', async (req, res) => {
  const project = await svc.getProject(req.user.id, req.orgId, req.params.id);
  await svc.touchLastOpened(req.user.id, req.orgId, req.params.id);
  res.json(project);
});

router.patch('/:id', validate({ body: updateSchema }), async (req, res) => {
  res.json(await svc.updateProject(req.user.id, req.orgId, req.params.id, req.body));
});

router.delete('/:id', async (req, res) => {
  await svc.deleteProject(req.user.id, req.orgId, req.params.id);
  res.status(204).send();
});

router.post('/:id/restore', async (req, res) => {
  res.json(await svc.restoreProject(req.user.id, req.orgId, req.params.id));
});

router.post('/:id/duplicate', validate({ body: z.object({ name: z.string().min(1).max(200).optional() }) }), async (req, res) => {
  res.status(201).json(await svc.duplicateProject(req.user.id, req.orgId, req.params.id, req.body));
});

router.get('/:id/versions', async (req, res) => {
  res.json(await svc.listVersions(req.user.id, req.orgId, req.params.id));
});
router.post('/:id/versions', validate({ body: z.object({ label: z.string().max(200).optional() }) }), async (req, res) => {
  res.status(201).json(await svc.createVersion(req.user.id, req.orgId, req.params.id, req.body.label));
});

router.post(
  '/:id/publish-template',
  validate({ body: z.object({ category: z.enum(['social', 'explainer', 'cards', 'education', 'product', 'other']), description: z.string().max(1000).optional(), isPublic: z.boolean().optional() }) }),
  async (req, res) => {
    res.status(201).json(await svc.publishTemplate(req.user.id, req.orgId, req.params.id, req.body));
  }
);

module.exports = router;
