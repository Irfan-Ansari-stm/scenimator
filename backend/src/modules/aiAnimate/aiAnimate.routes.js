const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./aiAnimate.service');


const requestSchema = z.object({
  prompt: z.string().min(1).max(2000),
  objectId: z.string().uuid().optional(),
  animationType: z.enum(['character_motion', 'camera_motion', 'object_motion']).optional(),
  motionStyle: z.enum(['natural', 'bouncy', 'robotic', 'elastic']).optional(),
  motionIntensity: z.number().int().min(0).max(100).optional(),
  durationMs: z.number().int().positive().optional(),
  preserveProportions: z.boolean().optional(),
  loopRequested: z.boolean().optional(),
});

router.post('/projects/:projectId/ai-animate', validate({ body: requestSchema }), async (req, res) => {
  const result = await svc.createGenerationRequest(req.user.id, req.orgId, req.params.projectId, req.body);
  res.status(201).json(result);
});

router.get('/projects/:projectId/ai-animate', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listGenerationRequests(req.user.id, req.orgId, req.params.projectId, { limit, offset }));
});

router.get('/ai-animate/:id', async (req, res) => {
  res.json(await svc.getGenerationRequest(req.user.id, req.orgId, req.params.id));
});

module.exports = router;
