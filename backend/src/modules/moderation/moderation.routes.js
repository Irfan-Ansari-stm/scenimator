const router = require('express').Router();
const { z } = require('zod');
const { authenticate, requirePermission } = require('../../middleware/rbac');
const validate = require('../../middleware/validate');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./moderation.service');
const ApiError = require('../../utils/ApiError');

// All moderation routes require authentication
router.use(authenticate);

function getContext(req) {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const orgId = req.headers['x-org-id'] || req.orgId || req.user?.memberships?.[0]?.orgId || null;
  return { orgId, isSuperAdmin, userId: req.user.id };
}

// ---------------------------------------------------------------------------
// 1. STATS & OVERVIEWS
// ---------------------------------------------------------------------------

router.get('/overview', requirePermission('moderation.queue.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const stats = await svc.getModerationStats(orgId, isSuperAdmin);
  res.json(stats);
});

router.get('/stats', requirePermission('moderation.queue.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const stats = await svc.getModerationStats(orgId, isSuperAdmin);
  res.json(stats);
});

// ---------------------------------------------------------------------------
// 2. MODERATION QUEUE & CASES
// ---------------------------------------------------------------------------

router.get('/cases', requirePermission('moderation.queue.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listCases(orgId, isSuperAdmin, {
    status: req.query.status,
    riskSeverity: req.query.riskSeverity,
    contentType: req.query.contentType,
    targetType: req.query.targetType,
    search: req.query.search,
    limit,
    offset,
  });
  res.json(result);
});

router.post(
  '/cases',
  requirePermission('moderation.queue.manage'),
  validate({
    body: z.object({
      targetType: z.string().min(1),
      targetId: z.string().uuid(),
      contentTitle: z.string().min(1).max(255),
      contentType: z.string().min(1),
      violationCategory: z.string().min(1),
      riskSeverity: z.enum(['informational', 'low', 'medium', 'high', 'critical']).optional(),
      thumbnailUrl: z.string().url().optional(),
      detectionSource: z.string().optional(),
      previewData: z.record(z.any()).optional(),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.createCase(req.body, userId, orgId);
    res.status(201).json(item);
  }
);

router.get('/cases/:caseId', requirePermission('moderation.queue.view'), async (req, res) => {
  const item = await svc.getCaseDetails(req.params.caseId);
  res.json(item);
});

router.post(
  '/cases/:caseId/assign',
  requirePermission('moderation.cases.assign'),
  validate({
    body: z.object({
      moderatorId: z.string().uuid(),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.assignCase(req.params.caseId, req.body.moderatorId, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/cases/:caseId/approve',
  requirePermission('moderation.cases.approve'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(1000),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.resolveCase(req.params.caseId, 'approve', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/cases/:caseId/reject',
  requirePermission('moderation.cases.reject'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(1000),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.resolveCase(req.params.caseId, 'reject', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/cases/:caseId/quarantine',
  requirePermission('moderation.queue.manage'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(1000),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.resolveCase(req.params.caseId, 'quarantine', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/cases/:caseId/escalate',
  requirePermission('moderation.queue.manage'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(1000),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.resolveCase(req.params.caseId, 'escalate', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/cases/:caseId/restore',
  requirePermission('moderation.queue.manage'),
  validate({
    body: z.object({
      reason: z.string().min(1).max(1000),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.resolveCase(req.params.caseId, 'restore', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.get('/cases/:caseId/history', requirePermission('moderation.queue.view'), async (req, res) => {
  const item = await svc.getCaseDetails(req.params.caseId);
  res.json({
    decisions: item.decisions || [],
    notes: item.notes || [],
    appeals: item.appeals || [],
  });
});

router.post(
  '/cases/:caseId/notes',
  requirePermission('moderation.queue.manage'),
  validate({
    body: z.object({
      note: z.string().min(1).max(2000),
    }),
  }),
  async (req, res) => {
    const { userId } = getContext(req);
    const note = await svc.addCaseNote(req.params.caseId, req.body.note, userId);
    res.status(201).json(note);
  }
);

router.post(
  '/cases/:caseId/appeal',
  validate({
    body: z.object({
      appealReason: z.string().min(10).max(2000),
      evidenceUrls: z.array(z.string().url()).optional(),
    }),
  }),
  async (req, res) => {
    const { userId } = getContext(req);
    const appeal = await svc.submitAppeal(req.params.caseId, userId, req.body.appealReason, req.body.evidenceUrls);
    res.status(201).json(appeal);
  }
);

// ---------------------------------------------------------------------------
// 3. FLAGGED ASSETS & TEMPLATES
// ---------------------------------------------------------------------------

router.get('/flagged-assets/stats', requirePermission('moderation.assets.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const stats = await svc.getFlaggedAssetsStats(orgId, isSuperAdmin);
  res.json(stats);
});

router.get('/flagged-assets', requirePermission('moderation.assets.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listFlaggedAssets(orgId, isSuperAdmin, {
    assetType: req.query.assetType,
    violation: req.query.violation,
    severity: req.query.severity,
    status: req.query.status,
    search: req.query.search,
    limit,
    offset,
  });
  res.json(result);
});

router.get('/flagged-assets/:assetId', requirePermission('moderation.assets.view'), async (req, res) => {
  const details = await svc.getFlaggedAssetDetails(req.params.assetId);
  res.json(details);
});

router.post(
  '/flagged-assets/:assetId/approve',
  requirePermission('moderation.assets.manage'),
  validate({ body: z.object({ reason: z.string().optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.updateFlaggedAssetStatus(req.params.assetId, 'approve', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/flagged-assets/:assetId/quarantine',
  requirePermission('moderation.assets.manage'),
  validate({ body: z.object({ reason: z.string().min(1).max(500) }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.updateFlaggedAssetStatus(req.params.assetId, 'quarantine', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/flagged-assets/:assetId/remove',
  requirePermission('moderation.assets.manage'),
  validate({ body: z.object({ reason: z.string().min(1).max(500) }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.updateFlaggedAssetStatus(req.params.assetId, 'remove', req.body.reason, userId, orgId);
    res.json(item);
  }
);

router.post(
  '/flagged-assets/:assetId/restore',
  requirePermission('moderation.assets.manage'),
  validate({ body: z.object({ reason: z.string().optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.updateFlaggedAssetStatus(req.params.assetId, 'restore', req.body.reason, userId, orgId);
    res.json(item);
  }
);

// ---------------------------------------------------------------------------
// 4. PROMPT SAFETY VIOLATIONS
// ---------------------------------------------------------------------------

router.get('/prompt-violations/stats', requirePermission('moderation.prompts.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const stats = await svc.getPromptSafetyStats(orgId, isSuperAdmin);
  res.json(stats);
});

router.get('/prompt-violations', requirePermission('moderation.prompts.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listPromptViolations(orgId, isSuperAdmin, {
    category: req.query.category,
    severity: req.query.severity,
    status: req.query.status,
    search: req.query.search,
    limit,
    offset,
  });
  res.json(result);
});

router.post(
  '/prompt-violations/scan',
  validate({
    body: z.object({
      prompt: z.string().min(1).max(5000),
      jobId: z.string().uuid().optional(),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const scanResult = await svc.scanPrompt(req.body.prompt, userId, orgId, req.body.jobId);
    res.json(scanResult);
  }
);

router.post(
  '/prompt-violations/:violationId/review',
  requirePermission('moderation.prompts.review'),
  validate({
    body: z.object({
      action: z.enum(['approve', 'reject', 'false_positive', 'escalate']),
      notes: z.string().max(1000).optional(),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.reviewPromptViolation(req.params.violationId, req.body.action, userId, req.body.notes, orgId);
    res.json(item);
  }
);

router.post(
  '/prompt-violations/:violationId/false-positive',
  requirePermission('moderation.prompts.review'),
  validate({ body: z.object({ notes: z.string().max(1000).optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.reviewPromptViolation(req.params.violationId, 'false_positive', userId, req.body.notes, orgId);
    res.json(item);
  }
);

router.post(
  '/prompt-violations/:violationId/escalate',
  requirePermission('moderation.prompts.review'),
  validate({ body: z.object({ notes: z.string().max(1000).optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const item = await svc.reviewPromptViolation(req.params.violationId, 'escalate', userId, req.body.notes, orgId);
    res.json(item);
  }
);

router.get('/safety-policies', requirePermission('moderation.prompts.view'), async (req, res) => {
  const policies = await svc.listSafetyPolicies();
  res.json(policies);
});

router.put(
  '/safety-policies/:policyId',
  requirePermission('moderation.policies.manage'),
  validate({
    body: z.object({
      severityLevel: z.enum(['informational', 'low', 'medium', 'high', 'critical']).optional(),
      actionType: z.enum(['allow', 'flag', 'quarantine', 'block', 'escalate']).optional(),
      confidenceThreshold: z.number().min(0).max(1).optional(),
      keywords: z.array(z.string()).optional(),
      isEnabled: z.boolean().optional(),
      changeNotes: z.string().max(500).optional(),
    }),
  }),
  async (req, res) => {
    const { userId } = getContext(req);
    const updated = await svc.updateSafetyPolicy(req.params.policyId, req.body, userId);
    res.json(updated);
  }
);

// ---------------------------------------------------------------------------
// 5. DMCA & TAKEDOWN NOTICES
// ---------------------------------------------------------------------------

router.get('/dmca/stats', requirePermission('moderation.dmca.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const stats = await svc.getDmcaStats(orgId, isSuperAdmin);
  res.json(stats);
});

router.get('/dmca/notices', requirePermission('moderation.dmca.view'), async (req, res) => {
  const { orgId, isSuperAdmin } = getContext(req);
  const { limit, offset } = parsePagination(req.query);
  const result = await svc.listDmcaNotices(orgId, isSuperAdmin, {
    status: req.query.status,
    takedownStatus: req.query.takedownStatus,
    search: req.query.search,
    limit,
    offset,
  });
  res.json(result);
});

router.post(
  '/dmca/notices',
  validate({
    body: z.object({
      complainantName: z.string().min(2).max(150),
      complainantEmail: z.string().email(),
      complainantCompany: z.string().max(150).optional(),
      complainantPhone: z.string().max(50).optional(),
      copyrightedWorkDescription: z.string().min(10).max(3000),
      originalWorkUrl: z.string().url().optional(),
      targetType: z.enum(['asset', 'template', 'project']).optional(),
      targetId: z.string().uuid(),
      allegedInfringingUrl: z.string().url().optional(),
      infringementExplanation: z.string().min(10).max(3000),
      electronicSignature: z.string().min(2).max(100),
    }),
  }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const notice = await svc.createDmcaNotice(req.body, userId, orgId);
    res.status(201).json(notice);
  }
);

router.get('/dmca/notices/:noticeId', requirePermission('moderation.dmca.view'), async (req, res) => {
  const notice = await svc.getDmcaNoticeDetails(req.params.noticeId);
  res.json(notice);
});

router.post(
  '/dmca/notices/:noticeId/validate',
  requirePermission('moderation.dmca.manage'),
  validate({ body: z.object({ notes: z.string().max(1000).optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const notice = await svc.processDmcaNotice(req.params.noticeId, 'validate', userId, req.body.notes, orgId);
    res.json(notice);
  }
);

router.post(
  '/dmca/notices/:noticeId/reject',
  requirePermission('moderation.dmca.manage'),
  validate({ body: z.object({ reason: z.string().min(1).max(1000) }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const notice = await svc.processDmcaNotice(req.params.noticeId, 'reject', userId, req.body.reason, orgId);
    res.json(notice);
  }
);

router.post(
  '/dmca/notices/:noticeId/takedown',
  requirePermission('moderation.dmca.takedown'),
  validate({ body: z.object({ reason: z.string().min(1).max(1000) }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const notice = await svc.processDmcaNotice(req.params.noticeId, 'takedown', userId, req.body.reason, orgId);
    res.json(notice);
  }
);

router.post(
  '/dmca/notices/:noticeId/restore',
  requirePermission('moderation.dmca.restore'),
  validate({ body: z.object({ reason: z.string().max(1000).optional() }) }),
  async (req, res) => {
    const { orgId, userId } = getContext(req);
    const notice = await svc.processDmcaNotice(req.params.noticeId, 'restore', userId, req.body.reason, orgId);
    res.json(notice);
  }
);

router.post(
  '/dmca/notices/:noticeId/counter-notice',
  validate({
    body: z.object({
      respondentName: z.string().min(2).max(150),
      respondentEmail: z.string().email(),
      respondentAddress: z.string().min(5).max(300),
      respondentPhone: z.string().min(5).max(50),
      defenseExplanation: z.string().min(10).max(3000),
      electronicSignature: z.string().min(2).max(100),
    }),
  }),
  async (req, res) => {
    const { userId } = getContext(req);
    const counter = await svc.submitCounterNotice(req.params.noticeId, req.body, userId);
    res.status(201).json(counter);
  }
);

router.get('/dmca/notices/:noticeId/evidence', requirePermission('moderation.dmca.view'), async (req, res) => {
  const notice = await svc.getDmcaNoticeDetails(req.params.noticeId);
  res.json(notice.evidence || []);
});

router.post(
  '/dmca/notices/:noticeId/evidence',
  requirePermission('moderation.dmca.manage'),
  validate({
    body: z.object({
      fileName: z.string().min(1).max(255),
      fileUrl: z.string().url(),
      evidenceType: z.enum(['copyright_proof', 'screenshot', 'original_work', 'legal_declaration', 'correspondence']).optional(),
    }),
  }),
  async (req, res) => {
    const { userId } = getContext(req);
    const item = await svc.addDmcaEvidence(req.params.noticeId, req.body, userId);
    res.status(201).json(item);
  }
);

module.exports = router;
