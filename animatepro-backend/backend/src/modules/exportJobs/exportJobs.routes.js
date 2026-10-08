const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./exportJobs.service');


const createSchema = z.object({
  format: z.enum(['mp4', 'webm', 'png_sequence', 'gif', 'svg', 'project_file']),
  resolutionWidth: z.number().int().positive().optional(),
  resolutionHeight: z.number().int().positive().optional(),
  quality: z.enum(['draft', 'medium', 'high']).optional(),
  idempotencyKey: z.string().max(200).optional(),
});

router.post('/projects/:projectId/export', validate({ body: createSchema }), async (req, res) => {
  const result = await svc.createExportJob(req.user.id, req.orgId, req.params.projectId, req.body);
  res.status(201).json(result);
});

router.get('/projects/:projectId/export', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listExportJobs(req.user.id, req.orgId, req.params.projectId, { limit, offset }));
});

router.get('/export/:id', async (req, res) => {
  res.json(await svc.getExportJob(req.user.id, req.orgId, req.params.id));
});

module.exports = router;
