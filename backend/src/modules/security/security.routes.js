const router = require('express').Router();
const { z } = require('zod');
const { requireAuth } = require('../../middleware/auth');
const securityService = require('./security.service');
const { serviceQuery } = require('../../db/context');

// Helper to resolve effective organization ID
async function resolveOrgId(req) {
  if (req.query.orgId) return req.query.orgId;
  if (req.body?.orgId) return req.body.orgId;
  if (req.user?.orgId) return req.user.orgId;

  if (req.user?.id) {
    const { rows: memRows } = await serviceQuery(
      `SELECT org_id FROM app.organization_members WHERE user_id = $1 LIMIT 1`,
      [req.user.id]
    );
    if (memRows.length > 0) return memRows[0].org_id;
  }

  const { rows } = await serviceQuery(`SELECT id FROM app.organizations ORDER BY created_at ASC LIMIT 1`);
  return rows[0]?.id || null;
}

function resolveActorUserId(req) {
  if (req.user?.id && req.user.id !== '00000000-0000-0000-0000-000000000000') {
    return req.user.id;
  }
  return null;
}

// All security management endpoints require authentication
router.use(requireAuth);

// =============================================================================
// 1. AUDIT TRAIL ENDPOINTS
// =============================================================================

router.get(['/audit-logs/summary', '/audit-trail/summary'], async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const orgId = isSuperAdmin ? (req.query.orgId || null) : await resolveOrgId(req);
  const summary = await securityService.getAuditSummary(orgId);
  res.status(200).json(summary);
});

router.get(['/audit-logs', '/audit-trail'], async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const orgId = isSuperAdmin && req.query.allOrgs === 'true' ? null : (req.query.orgId || await resolveOrgId(req));

  const result = await securityService.listAuditLogs({
    orgId,
    actor: req.query.actor,
    action: req.query.action,
    category: req.query.category,
    severity: req.query.severity,
    result: req.query.result,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    search: req.query.search,
    page: req.query.page,
    limit: req.query.limit,
  });

  res.status(200).json(result);
});

router.get(['/audit-logs/export', '/audit-trail/export'], async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const orgId = isSuperAdmin && req.query.allOrgs === 'true' ? null : (req.query.orgId || await resolveOrgId(req));

  const csv = await securityService.exportAuditLogsCsv({
    orgId,
    category: req.query.category,
    severity: req.query.severity,
    startDate: req.query.startDate,
    endDate: req.query.endDate,
  });

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="animatepro-security-audit.csv"');
  res.status(200).send(csv);
});

router.get(['/audit-logs/:id', '/audit-trail/:id'], async (req, res) => {
  const log = await securityService.getAuditLog(req.params.id);
  res.status(200).json(log);
});

// =============================================================================
// 2. ACTIVE SESSIONS & MFA ENDPOINTS
// =============================================================================

router.get('/sessions/stats', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const stats = await securityService.getSessionStats(orgId);
  res.status(200).json(stats);
});

router.get('/sessions', async (req, res) => {
  const result = await securityService.listActiveSessions({
    search: req.query.search,
    status: req.query.status,
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json(result);
});

router.post('/sessions/:id/revoke', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.revokeSession(req.params.id, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/sessions/revoke-all', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const targetUserId = req.body.userId || actorId;
  const result = await securityService.revokeAllUserSessions(targetUserId, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/sessions/revoke-other', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const currentSessionId = req.body.currentSessionId || req.headers['x-session-id'] || '00000000-0000-0000-0000-000000000000';
  const result = await securityService.revokeAllOtherSessions(actorId, currentSessionId, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/sessions/terminate-suspicious', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.terminateSuspiciousSessions(actorId, req.ip);
  res.status(200).json(result);
});

// MFA Self-service & Management
router.post('/mfa/enroll', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.mfaEnrollStart(actorId);
  res.status(200).json(result);
});

router.post('/mfa/verify', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const code = (req.body.code || '').trim();
  const result = await securityService.mfaEnrollVerify(actorId, code, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/mfa/disable', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const targetUserId = req.body.userId || actorId;
  const isSelf = targetUserId === actorId;
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));

  if (!isSelf && !isSuperAdmin) {
    return res.status(403).json({ error: 'Permission denied: Cannot disable MFA for another user.' });
  }

  const result = await securityService.mfaDisable(targetUserId, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/mfa/recovery-codes/regenerate', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.mfaRegenerateRecoveryCodes(actorId, actorId, req.ip);
  res.status(200).json(result);
});

router.post('/mfa/admin-reset', async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  if (!isSuperAdmin) {
    return res.status(403).json({ error: 'Privileged command: Only Super Administrators can reset MFA.' });
  }
  const { targetUserId, reason } = req.body;
  if (!targetUserId || !reason) {
    return res.status(400).json({ error: 'targetUserId and reason are required for administrative MFA reset.' });
  }

  const actorId = resolveActorUserId(req);
  const result = await securityService.adminResetMfa(targetUserId, reason, actorId, req.ip);
  res.status(200).json(result);
});

// =============================================================================
// 3. SECURITY POLICIES & RULES ENDPOINTS
// =============================================================================

router.get('/policies/stats', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const stats = await securityService.getPolicyStats(orgId);
  res.status(200).json(stats);
});

router.get('/policies', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const policies = await securityService.listPolicies({
    orgId,
    category: req.query.category,
    search: req.query.search,
  });
  res.status(200).json({ policies });
});

router.get('/policies/violations', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const violations = await securityService.listPolicyViolations({
    orgId,
    limit: req.query.limit,
  });
  res.status(200).json({ violations });
});

router.get('/policies/:id', async (req, res) => {
  const policy = await securityService.getPolicyDetails(req.params.id);
  res.status(200).json(policy);
});

router.post('/policies', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const policy = await securityService.createPolicy({
    orgId,
    name: req.body.name,
    slug: req.body.slug,
    category: req.body.category,
    description: req.body.description,
    severity: req.body.severity,
    rules: req.body.rules,
    actorId,
    ip: req.ip,
  });
  res.status(201).json(policy);
});

router.put('/policies/:id', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const policy = await securityService.updatePolicy(req.params.id, {
    name: req.body.name,
    description: req.body.description,
    severity: req.body.severity,
    rules: req.body.rules,
    isEnabled: req.body.isEnabled,
    actorId,
    ip: req.ip,
  });
  res.status(200).json(policy);
});

router.post('/policies/:id/enable', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const policy = await securityService.togglePolicy(req.params.id, true, actorId, req.ip);
  res.status(200).json(policy);
});

router.post('/policies/:id/disable', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const policy = await securityService.togglePolicy(req.params.id, false, actorId, req.ip);
  res.status(200).json(policy);
});

router.delete('/policies/:id', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.deletePolicy(req.params.id, actorId, req.ip);
  res.status(200).json(result);
});

// =============================================================================
// 4. DATA RESIDENCY & GDPR ENDPOINTS
// =============================================================================

router.get('/data-residency', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const data = await securityService.getDataResidency(orgId);
  res.status(200).json(data);
});

router.put('/data-residency', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const { region, notes } = req.body;
  const updated = await securityService.updateDataResidency(orgId, {
    region,
    notes,
    actorId,
    ip: req.ip,
  });
  res.status(200).json(updated);
});

router.get('/privacy-requests', async (req, res) => {
  const isSuperAdmin = Boolean(req.user?.isSuperAdmin || req.user?.roles?.includes('super_admin'));
  const orgId = isSuperAdmin ? (req.query.orgId || null) : await resolveOrgId(req);
  const result = await securityService.listPrivacyRequests({
    orgId,
    status: req.query.status,
    requestType: req.query.requestType,
    page: req.query.page,
    limit: req.query.limit,
  });
  res.status(200).json(result);
});

router.post('/privacy-requests', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const actorId = resolveActorUserId(req);
  const { requestType } = req.body;
  if (!requestType) return res.status(400).json({ error: 'requestType is required.' });

  const result = await securityService.createPrivacyRequest({
    orgId,
    userId: req.body.userId || actorId,
    requestType,
    actorId,
    ip: req.ip,
  });
  res.status(201).json(result);
});

router.post('/privacy-requests/:id/approve', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.updatePrivacyRequestStatus(req.params.id, {
    status: 'approved',
    actorId,
    ip: req.ip,
  });
  res.status(200).json(result);
});

router.post('/privacy-requests/:id/reject', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const { rejectionReason } = req.body;
  if (!rejectionReason) return res.status(400).json({ error: 'rejectionReason is mandatory.' });

  const result = await securityService.updatePrivacyRequestStatus(req.params.id, {
    status: 'rejected',
    rejectionReason,
    actorId,
    ip: req.ip,
  });
  res.status(200).json(result);
});

router.post('/privacy-requests/:id/process', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const result = await securityService.updatePrivacyRequestStatus(req.params.id, {
    status: 'completed',
    actorId,
    ip: req.ip,
  });
  res.status(200).json(result);
});

router.get('/export-personal-data', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const targetUserId = req.query.userId || actorId;
  const exportData = await securityService.generatePersonalDataExport(targetUserId);

  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="animatepro-gdpr-data-${targetUserId}.json"`);
  res.status(200).json(exportData);
});

router.get('/consent', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const orgId = await resolveOrgId(req);
  const records = await securityService.listConsentRecords(actorId, orgId);
  res.status(200).json({ consents: records });
});

router.post('/consent', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const orgId = await resolveOrgId(req);
  const { purpose, granted } = req.body;
  const record = await securityService.recordConsent({
    orgId,
    userId: actorId,
    purpose,
    granted: Boolean(granted),
    source: 'web_dashboard',
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  });
  res.status(201).json(record);
});

router.get('/data-retention', async (req, res) => {
  const orgId = await resolveOrgId(req);
  const policies = await securityService.listDataRetentionPolicies(orgId);
  res.status(200).json({ retentionPolicies: policies });
});

router.put('/data-retention/:id', async (req, res) => {
  const actorId = resolveActorUserId(req);
  const { retentionDays, actionAfterRetention, legalHoldActive } = req.body;
  const updated = await securityService.updateDataRetentionPolicy(req.params.id, {
    retentionDays,
    actionAfterRetention,
    legalHoldActive,
    actorId,
    ip: req.ip,
  });
  res.status(200).json(updated);
});

module.exports = router;
