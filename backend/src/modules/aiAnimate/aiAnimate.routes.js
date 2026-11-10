const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./aiAnimate.service');

const requestSchema = z.object({
  prompt: z.string().min(1).max(5000),
  negativePrompt: z.string().max(2000).optional(),
  objectId: z.string().uuid().optional(),
  animationType: z.enum(['character_motion', 'camera_motion', 'object_motion', 'dance', 'walk', 'jump', 'idle']).optional(),
  motionStyle: z.enum(['natural', 'bouncy', 'robotic', 'elastic']).optional(),
  motionIntensity: z.number().int().min(0).max(100).optional(),
  durationMs: z.number().int().positive().optional(),
  preserveProportions: z.boolean().optional(),
  loopRequested: z.boolean().optional(),
  modelKey: z.string().optional(),
  creditCost: z.number().int().positive().optional(),
});

// Legacy project-specific route
router.post('/projects/:projectId/ai-animate', validate({ body: requestSchema }), async (req, res) => {
  const result = await svc.createGenerationRequest(req.user.id, req.orgId, req.params.projectId, req.body);
  res.status(201).json(result);
});

router.get('/projects/:projectId/ai-animate', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listWorkspaceGenerations(req.user.id, req.orgId, {
    projectId: req.params.projectId,
    status: req.query.status,
    limit,
    offset
  });
  res.json(result.jobs);
});

router.get('/ai-animate/:id', async (req, res) => {
  res.json(await svc.getGenerationRequest(req.user.id, req.orgId, req.params.id));
});

// ---- Unified AI Generative Suite Routes ----

// 1. Generation Queue & Generation
router.post('/ai/generate', validate({ body: requestSchema.extend({ projectId: z.string().uuid() }) }), async (req, res) => {
  const result = await svc.createGenerationRequest(req.user.id, req.orgId, req.body.projectId, req.body);
  res.status(201).json(result);
});

router.get('/ai/generations', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listWorkspaceGenerations(req.user.id, req.orgId, {
    status: req.query.status,
    projectId: req.query.projectId,
    search: req.query.search,
    limit,
    offset
  });
  res.json(result);
});

router.get('/ai/generations/:id', async (req, res) => {
  res.json(await svc.getGenerationRequest(req.user.id, req.orgId, req.params.id));
});

router.post('/ai/generations/:id/retry', async (req, res) => {
  res.status(201).json(await svc.retryGenerationRequest(req.user.id, req.orgId, req.params.id));
});

router.post('/ai/generations/:id/cancel', async (req, res) => {
  res.json(await svc.cancelGenerationRequest(req.user.id, req.orgId, req.params.id));
});

// 2. Motion Presets
router.get('/ai/presets', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  const presets = await svc.listMotionPresets(req.orgId, {
    category: req.query.category,
    search: req.query.search,
    limit,
    offset
  });
  res.json(presets);
});

const createPresetSchema = z.object({
  name: z.string().min(2).max(100),
  category: z.string().min(2).max(50).optional(),
  description: z.string().max(500).optional(),
  animationType: z.string().optional(),
  property: z.string().min(1),
  easing: z.string().optional(),
  durationMs: z.number().int().positive().optional(),
  intensity: z.number().int().min(1).max(100).optional(),
  keyframesPayload: z.array(z.object({
    timeMs: z.number().int(),
    value: z.number()
  })).optional()
});

router.post('/ai/presets', validate({ body: createPresetSchema }), async (req, res) => {
  res.status(201).json(await svc.createMotionPreset(req.user.id, req.orgId, req.body));
});

router.delete('/ai/presets/:id', async (req, res) => {
  res.json(await svc.deleteMotionPreset(req.user.id, req.orgId, req.params.id));
});

const applyPresetSchema = z.object({
  projectId: z.string().uuid(),
  objectId: z.string().uuid(),
  loopMode: z.enum(['loop', 'none', 'pingpong']).optional()
});

router.post('/ai/presets/:id/apply', validate({ body: applyPresetSchema }), async (req, res) => {
  res.json(await svc.applyMotionPreset(req.user.id, req.orgId, req.params.id, req.body));
});

// 3. AI Providers & Models
router.get('/ai/providers', async (req, res) => {
  res.json(await svc.listProviders(req.orgId));
});

router.patch('/ai/providers/:key', async (req, res) => {
  res.json(await svc.updateProvider(req.orgId, req.params.key, req.body));
});

router.post('/ai/providers/:key/test', async (req, res) => {
  res.json(await svc.testProvider(req.orgId, req.params.key));
});

router.get('/ai/models', async (req, res) => {
  res.json(await svc.listModels(req.orgId));
});

router.patch('/ai/models/:key', async (req, res) => {
  res.json(await svc.updateModel(req.orgId, req.params.key, req.body));
});

// 4. Guardrails
router.get('/ai/guardrails', async (req, res) => {
  res.json(await svc.getGuardrails(req.orgId));
});

const guardrailsSchema = z.object({
  max_prompt_length: z.number().int().min(100).max(10000).optional(),
  maxPromptLength: z.number().int().min(100).max(10000).optional(),
  rate_limit_per_hour: z.number().int().min(1).max(500).optional(),
  rateLimitPerHour: z.number().int().min(1).max(500).optional(),
  daily_org_limit: z.number().int().min(1).max(5000).optional(),
  dailyOrgLimit: z.number().int().min(1).max(5000).optional(),
  blocked_keywords: z.array(z.string()).optional(),
  blockedKeywords: z.array(z.string()).optional(),
  content_filter_level: z.enum(['standard', 'strict', 'enterprise']).optional(),
  contentFilterLevel: z.enum(['standard', 'strict', 'enterprise']).optional(),
  is_enabled: z.boolean().optional(),
  isEnabled: z.boolean().optional()
});

router.patch('/ai/guardrails', validate({ body: guardrailsSchema }), async (req, res) => {
  res.json(await svc.updateGuardrails(req.orgId, req.body));
});

// 5. Credit Metering
router.get('/ai/credits', async (req, res) => {
  res.json(await svc.getCreditSummary(req.orgId));
});

router.get('/ai/credits/transactions', async (req, res) => {
  const { limit, offset } = parsePagination(req.query);
  res.json(await svc.listCreditTransactions(req.orgId, { limit, offset }));
});

const creditAllocateSchema = z.object({
  amount: z.number().int(),
  description: z.string().optional(),
  transactionType: z.enum(['allocation', 'adjustment']).optional()
});

router.post('/ai/credits/allocate', validate({ body: creditAllocateSchema }), async (req, res) => {
  res.status(201).json(await svc.allocateCredits(req.user.id, req.orgId, req.body));
});

module.exports = router;
