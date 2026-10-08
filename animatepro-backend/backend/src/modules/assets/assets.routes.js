const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const ApiError = require('../../utils/ApiError');
const upload = require('./upload.middleware');
const svc = require('./assets.service');

router.use(requireAuth, requireOrgContext);

const CATEGORIES = ['character', 'background', 'prop', 'shape', 'icon', 'text_preset', 'audio', 'font', 'image', 'other'];

router.get('/', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const rows = await svc.listAssets(req.user.id, req.orgId, {
    category: req.query.category,
    search: req.query.search,
    source: req.query.source,
    limit,
    offset,
  });
  res.json(rows);
});

router.get('/my-uploads', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listMyUploads(req.user.id, req.orgId, { limit, offset }));
});

router.get('/:id', async (req, res) => {
  res.json(await svc.getAsset(req.user.id, req.orgId, req.params.id));
});

// Accepts multipart/form-data: file + category + name (+ optional tags[]).
// The file is written to disk by multer; this handler only persists the
// resulting asset metadata row.
router.post('/upload', upload.single('file'), async (req, res) => {
  if (!req.file) throw ApiError.badRequest('No file was uploaded (expected multipart field "file").');
  const parsed = z
    .object({
      category: z.enum(CATEGORIES),
      name: z.string().min(1).max(200),
      tags: z.string().optional(), // comma-separated in multipart form
    })
    .parse(req.body);

  const asset = await svc.createUploadAsset(req.user.id, req.orgId, {
    category: parsed.category,
    name: parsed.name,
    tags: parsed.tags ? parsed.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    storageKey: req.file.path,
    mimeType: req.file.mimetype,
    fileSizeBytes: req.file.size,
  });
  res.status(201).json(asset);
});

router.patch(
  '/:id',
  validate({ body: z.object({ name: z.string().min(1).max(200).optional(), tags: z.array(z.string()).optional() }) }),
  async (req, res) => {
    res.json(await svc.updateAsset(req.user.id, req.orgId, req.params.id, req.body));
  }
);

router.delete('/:id', async (req, res) => {
  await svc.deleteAsset(req.user.id, req.orgId, req.params.id);
  res.status(204).send();
});

module.exports = router;
