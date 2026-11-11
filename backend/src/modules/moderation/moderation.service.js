const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');
const { notifyUser } = require('../notifications/notifications.service');

// ---------------------------------------------------------------------------
// 1. OVERVIEW & METRICS
// ---------------------------------------------------------------------------

async function getModerationStats(orgId, isSuperAdmin) {
  const orgFilter = isSuperAdmin ? '' : 'WHERE org_id = $1';
  const orgParams = isSuperAdmin ? [] : [orgId];

  // Cases counts
  const casesQuery = `
    SELECT 
      COUNT(*) AS total_cases,
      COUNT(*) FILTER (WHERE status = 'pending') AS pending_reviews,
      COUNT(*) FILTER (WHERE status = 'under_review') AS in_progress_reviews,
      COUNT(*) FILTER (WHERE risk_severity = 'high') AS high_priority,
      COUNT(*) FILTER (WHERE risk_severity = 'critical') AS critical_violations,
      COUNT(*) FILTER (WHERE status = 'approved') AS approved_cases,
      COUNT(*) FILTER (WHERE status = 'rejected' OR status = 'removed') AS rejected_cases,
      COUNT(*) FILTER (WHERE status = 'escalated' OR is_escalated = true) AS escalated_cases,
      COALESCE(AVG(resolution_time_sec) FILTER (WHERE resolved_at IS NOT NULL), 1420)::int AS avg_resolution_time,
      COUNT(*) FILTER (WHERE resolved_at >= CURRENT_DATE) AS resolved_today
    FROM app.moderation_cases
    ${orgFilter}
  `;
  const { rows } = await serviceQuery(casesQuery, orgParams);
  const c = rows[0];

  return {
    totalCases: parseInt(c.total_cases, 10),
    pendingReviews: parseInt(c.pending_reviews, 10),
    inProgressReviews: parseInt(c.in_progress_reviews, 10),
    highPriority: parseInt(c.high_priority, 10),
    criticalViolations: parseInt(c.critical_violations, 10),
    approvedCases: parseInt(c.approved_cases, 10),
    rejectedCases: parseInt(c.rejected_cases, 10),
    escalatedCases: parseInt(c.escalated_cases, 10),
    avgResolutionTime: parseInt(c.avg_resolution_time, 10),
    resolvedToday: parseInt(c.resolved_today, 10),
  };
}

// ---------------------------------------------------------------------------
// 2. MODERATION QUEUE & CASES
// ---------------------------------------------------------------------------

async function listCases(orgId, isSuperAdmin, filters = {}) {
  const { status, riskSeverity, contentType, targetType, search, limit = 50, offset = 0 } = filters;
  const conditions = [];
  const values = [];

  if (!isSuperAdmin) {
    values.push(orgId);
    conditions.push(`(c.org_id = $${values.length} OR c.org_id IS NULL)`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`c.status = $${values.length}`);
  }

  if (riskSeverity && riskSeverity !== 'all') {
    values.push(riskSeverity);
    conditions.push(`c.risk_severity = $${values.length}`);
  }

  if (contentType && contentType !== 'all') {
    values.push(contentType);
    conditions.push(`c.content_type = $${values.length}`);
  }

  if (targetType && targetType !== 'all') {
    values.push(targetType);
    conditions.push(`c.target_type = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(c.case_number ILIKE $${values.length} OR c.content_title ILIKE $${values.length} OR c.violation_category ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT count(*) FROM app.moderation_cases c ${whereClause}`;
  const totalRes = await serviceQuery(countQuery, values);
  const total = parseInt(totalRes.rows[0].count, 10);

  const queryValues = [...values, limit, offset];
  const query = `
    SELECT 
      c.*,
      o.name AS organization_name,
      u.display_name AS submitter_name,
      u.email AS submitter_email,
      m.display_name AS moderator_name,
      m.email AS moderator_email
    FROM app.moderation_cases c
    LEFT JOIN app.organizations o ON o.id = c.org_id
    LEFT JOIN app.users u ON u.id = c.submitted_by
    LEFT JOIN app.users m ON m.id = c.assigned_moderator_id
    ${whereClause}
    ORDER BY 
      CASE WHEN c.status = 'pending' THEN 0 
           WHEN c.status = 'under_review' THEN 1 
           WHEN c.status = 'escalated' THEN 2 
           ELSE 3 END,
      c.created_at DESC
    LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
  `;

  const { rows } = await serviceQuery(query, queryValues);
  return { items: rows, total, limit, offset };
}

async function getCaseDetails(caseId) {
  const { rows } = await serviceQuery(
    `SELECT 
       c.*,
       o.name AS organization_name,
       u.display_name AS submitter_name,
       u.email AS submitter_email,
       m.display_name AS moderator_name,
       m.email AS moderator_email
     FROM app.moderation_cases c
     LEFT JOIN app.organizations o ON o.id = c.org_id
     LEFT JOIN app.users u ON u.id = c.submitted_by
     LEFT JOIN app.users m ON m.id = c.assigned_moderator_id
     WHERE c.id = $1`,
    [caseId]
  );
  if (rows.length === 0) throw ApiError.notFound('Moderation case not found.');
  const item = rows[0];

  // Notes
  const notes = await serviceQuery(
    `SELECT n.*, u.display_name AS author_name 
     FROM app.moderation_notes n
     LEFT JOIN app.users u ON u.id = n.author_id
     WHERE n.case_id = $1 ORDER BY n.created_at ASC`,
    [caseId]
  );
  item.notes = notes.rows;

  // Decisions
  const decisions = await serviceQuery(
    `SELECT d.*, u.display_name AS moderator_name 
     FROM app.moderation_decisions d
     LEFT JOIN app.users u ON u.id = d.moderator_id
     WHERE d.case_id = $1 ORDER BY d.created_at DESC`,
    [caseId]
  );
  item.decisions = decisions.rows;

  // Appeals
  const appeals = await serviceQuery(
    `SELECT a.*, u.display_name AS appellant_name 
     FROM app.moderation_appeals a
     LEFT JOIN app.users u ON u.id = a.appellant_id
     WHERE a.case_id = $1 ORDER BY a.created_at DESC`,
    [caseId]
  );
  item.appeals = appeals.rows;

  return item;
}

async function createCase(input, userId, orgId) {
  const caseNumber = `MOD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const { rows } = await serviceQuery(
    `INSERT INTO app.moderation_cases (
       case_number, org_id, target_type, target_id, content_title, content_type,
       thumbnail_url, preview_data, submitted_by, detection_source, violation_category,
       risk_severity, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending')
     RETURNING *`,
    [
      caseNumber,
      orgId || null,
      input.targetType,
      input.targetId,
      input.contentTitle,
      input.contentType,
      input.thumbnailUrl || null,
      JSON.stringify(input.previewData || {}),
      userId,
      input.detectionSource || 'user_report',
      input.violationCategory,
      input.riskSeverity || 'medium',
    ]
  );

  const newCase = rows[0];

  await logAction({
    orgId,
    actorUserId: userId,
    action: 'moderation.case_created',
    targetType: input.targetType,
    targetId: input.targetId,
    metadata: { caseNumber, violationCategory: input.violationCategory, riskSeverity: input.riskSeverity },
  });

  return newCase;
}

async function assignCase(caseId, moderatorId, assigningUserId, orgId) {
  const { rows } = await serviceQuery(
    `UPDATE app.moderation_cases 
     SET assigned_moderator_id = $1, assigned_at = now(), status = 'under_review', updated_at = now()
     WHERE id = $2 RETURNING *`,
    [moderatorId, caseId]
  );
  if (rows.length === 0) throw ApiError.notFound('Moderation case not found.');

  await serviceQuery(
    `INSERT INTO app.moderation_notes (case_id, author_id, note)
     VALUES ($1, $2, $3)`,
    [caseId, assigningUserId, `Case assigned to moderator (${moderatorId}). Status moved to Under Review.`]
  );

  await notifyUser(moderatorId, 'moderation_assigned', {
    caseId,
    caseNumber: rows[0].case_number,
    contentTitle: rows[0].content_title,
  });

  await logAction({
    orgId,
    actorUserId: assigningUserId,
    action: 'moderation.case_assigned',
    targetType: 'moderation_case',
    targetId: caseId,
    metadata: { moderatorId, caseNumber: rows[0].case_number },
  });

  return rows[0];
}

async function resolveCase(caseId, action, reason, moderatorId, orgId) {
  const curRes = await serviceQuery(`SELECT * FROM app.moderation_cases WHERE id = $1`, [caseId]);
  if (curRes.rows.length === 0) throw ApiError.notFound('Moderation case not found.');
  const currentCase = curRes.rows[0];

  let newStatus = 'approved';
  if (action === 'reject') newStatus = 'rejected';
  else if (action === 'quarantine') newStatus = 'under_review';
  else if (action === 'escalate') newStatus = 'escalated';
  else if (action === 'restore') newStatus = 'restored';
  else if (action === 'close') newStatus = 'closed';

  const isResolved = ['approved', 'rejected', 'restored', 'closed'].includes(newStatus);
  const now = new Date();
  const resolutionTimeSec = isResolved && currentCase.created_at
    ? Math.max(60, Math.round((now.getTime() - new Date(currentCase.created_at).getTime()) / 1000))
    : null;

  const { rows } = await serviceQuery(
    `UPDATE app.moderation_cases
     SET status = $1, 
         is_escalated = CASE WHEN $2 = 'escalate' THEN true ELSE is_escalated END,
         escalation_reason = CASE WHEN $2 = 'escalate' THEN $3 ELSE escalation_reason END,
         resolved_at = CASE WHEN $4::boolean THEN now() ELSE resolved_at END,
         resolution_time_sec = COALESCE($5, resolution_time_sec),
         updated_at = now()
     WHERE id = $6 RETURNING *`,
    [newStatus, action, reason, isResolved, resolutionTimeSec, caseId]
  );

  // Record decision
  await serviceQuery(
    `INSERT INTO app.moderation_decisions (case_id, action, previous_status, new_status, reason, moderator_id)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [caseId, action, currentCase.status, newStatus, reason, moderatorId]
  );

  // Update target asset if target_type is asset
  if (currentCase.target_type === 'asset') {
    if (action === 'approve') {
      await serviceQuery(`UPDATE app.assets SET moderation_status = 'approved', is_published = true WHERE id = $1`, [currentCase.target_id]);
      await serviceQuery(`UPDATE app.flagged_assets SET review_status = 'approved', is_quarantined = false, last_action = 'Approved' WHERE asset_id = $1`, [currentCase.target_id]);
    } else if (action === 'reject' || action === 'quarantine') {
      await serviceQuery(`UPDATE app.assets SET moderation_status = 'rejected', is_published = false WHERE id = $1`, [currentCase.target_id]);
      await serviceQuery(
        `UPDATE app.flagged_assets 
         SET review_status = CASE WHEN $2 = 'quarantine' THEN 'quarantined' ELSE 'rejected' END, 
             is_quarantined = true, is_public_restricted = true, last_action = $2 
         WHERE asset_id = $1`,
        [currentCase.target_id, action]
      );
    } else if (action === 'restore') {
      await serviceQuery(`UPDATE app.assets SET moderation_status = 'approved', is_published = true WHERE id = $1`, [currentCase.target_id]);
      await serviceQuery(`UPDATE app.flagged_assets SET review_status = 'restored', is_quarantined = false, last_action = 'Restored' WHERE asset_id = $1`, [currentCase.target_id]);
    }
  }

  // Notify original submitter / content owner
  if (currentCase.submitted_by) {
    await notifyUser(currentCase.submitted_by, 'moderation_decision', {
      caseId,
      caseNumber: currentCase.case_number,
      contentTitle: currentCase.content_title,
      action,
      reason,
    });
  }

  await logAction({
    orgId: currentCase.org_id || orgId,
    actorUserId: moderatorId,
    actorIsAdmin: true,
    action: `moderation.${action}`,
    targetType: currentCase.target_type,
    targetId: currentCase.target_id,
    metadata: { caseNumber: currentCase.case_number, reason, previousStatus: currentCase.status, newStatus },
  });

  return rows[0];
}

async function addCaseNote(caseId, note, authorId) {
  const { rows } = await serviceQuery(
    `INSERT INTO app.moderation_notes (case_id, author_id, note)
     VALUES ($1, $2, $3) RETURNING *`,
    [caseId, authorId, note]
  );
  return rows[0];
}

async function submitAppeal(caseId, appellantId, appealReason, evidenceUrls = []) {
  const { rows } = await serviceQuery(
    `INSERT INTO app.moderation_appeals (case_id, appellant_id, appeal_reason, evidence_urls, status)
     VALUES ($1, $2, $3, $4, 'pending') RETURNING *`,
    [caseId, appellantId, appealReason, evidenceUrls]
  );

  // Re-open case to under_review if closed
  await serviceQuery(
    `UPDATE app.moderation_cases SET status = 'under_review', updated_at = now() WHERE id = $1`,
    [caseId]
  );

  return rows[0];
}

// ---------------------------------------------------------------------------
// 3. FLAGGED ASSETS & TEMPLATES CENTER
// ---------------------------------------------------------------------------

async function getFlaggedAssetsStats(orgId, isSuperAdmin) {
  const orgFilter = isSuperAdmin ? '' : 'WHERE fa.org_id = $1';
  const orgParams = isSuperAdmin ? [] : [orgId];

  const query = `
    SELECT 
      COUNT(*) AS total_flagged,
      COUNT(*) FILTER (WHERE a.category = 'image' OR fa.asset_type = 'image') AS flagged_images,
      COUNT(*) FILTER (WHERE a.category = 'video' OR fa.asset_type = 'video') AS flagged_videos,
      COUNT(*) FILTER (WHERE a.category = 'audio' OR fa.asset_type = 'audio') AS flagged_audio,
      COUNT(*) FILTER (WHERE a.category = 'character' OR fa.asset_type = 'character') AS flagged_characters,
      COUNT(*) FILTER (WHERE fa.asset_type = 'template' OR a.is_public_template_asset = true) AS flagged_templates,
      COUNT(*) FILTER (WHERE fa.review_status = 'pending') AS pending_reviews,
      COUNT(*) FILTER (WHERE fa.review_status = 'rejected' OR fa.review_status = 'removed') AS removed_assets,
      COUNT(*) FILTER (WHERE fa.review_status = 'restored' OR fa.review_status = 'approved') AS restored_assets,
      COUNT(*) FILTER (WHERE fa.repeat_count > 1) AS repeated_violations
    FROM app.flagged_assets fa
    LEFT JOIN app.assets a ON a.id = fa.asset_id
    ${orgFilter}
  `;

  const { rows } = await serviceQuery(query, orgParams);
  const s = rows[0];

  return {
    totalFlagged: parseInt(s.total_flagged, 10),
    flaggedImages: parseInt(s.flagged_images, 10),
    flaggedVideos: parseInt(s.flagged_videos, 10),
    flaggedAudio: parseInt(s.flagged_audio, 10),
    flaggedCharacters: parseInt(s.flagged_characters, 10),
    flaggedTemplates: parseInt(s.flagged_templates, 10),
    pendingReviews: parseInt(s.pending_reviews, 10),
    removedAssets: parseInt(s.removed_assets, 10),
    restoredAssets: parseInt(s.restored_assets, 10),
    repeatedViolations: parseInt(s.repeated_violations, 10),
  };
}

async function listFlaggedAssets(orgId, isSuperAdmin, filters = {}) {
  const { assetType, violation, severity, status, search, limit = 50, offset = 0 } = filters;
  const conditions = [];
  const values = [];

  if (!isSuperAdmin) {
    values.push(orgId);
    conditions.push(`(fa.org_id = $${values.length} OR fa.org_id IS NULL)`);
  }

  if (assetType && assetType !== 'all') {
    values.push(assetType);
    conditions.push(`fa.asset_type = $${values.length}`);
  }

  if (violation && violation !== 'all') {
    values.push(violation);
    conditions.push(`fa.violation_category = $${values.length}`);
  }

  if (severity && severity !== 'all') {
    values.push(severity);
    conditions.push(`fa.severity = $${values.length}`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`fa.review_status = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(fa.asset_name ILIKE $${values.length} OR fa.violation_category ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT count(*) FROM app.flagged_assets fa ${whereClause}`;
  const countRes = await serviceQuery(countQuery, values);
  const total = parseInt(countRes.rows[0].count, 10);

  const queryValues = [...values, limit, offset];
  const query = `
    SELECT 
      fa.*,
      a.thumbnail_url,
      a.preview_url,
      a.file_size_bytes,
      a.mime_type,
      a.category AS asset_category,
      o.name AS organization_name,
      u.display_name AS owner_name,
      u.email AS owner_email,
      m.display_name AS moderator_name
    FROM app.flagged_assets fa
    LEFT JOIN app.assets a ON a.id = fa.asset_id
    LEFT JOIN app.organizations o ON o.id = fa.org_id
    LEFT JOIN app.users u ON u.id = fa.owner_id
    LEFT JOIN app.users m ON m.id = fa.moderator_id
    ${whereClause}
    ORDER BY fa.created_at DESC
    LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
  `;

  const { rows } = await serviceQuery(query, queryValues);
  return { items: rows, total, limit, offset };
}

async function getFlaggedAssetDetails(assetId) {
  const { rows } = await serviceQuery(
    `SELECT 
       fa.*,
       a.name AS real_asset_name,
       a.category,
       a.storage_key,
       a.thumbnail_url,
       a.preview_url,
       a.mime_type,
       a.file_size_bytes,
       a.width,
       a.height,
       a.duration_ms,
       a.is_rigged,
       a.is_public_template_asset,
       a.moderation_status,
       a.created_at AS uploaded_at,
       o.name AS organization_name,
       u.display_name AS owner_name,
       u.email AS owner_email
     FROM app.flagged_assets fa
     LEFT JOIN app.assets a ON a.id = fa.asset_id
     LEFT JOIN app.organizations o ON o.id = fa.org_id
     LEFT JOIN app.users u ON u.id = fa.owner_id
     WHERE fa.asset_id::text = $1 OR fa.id::text = $1`,
    [assetId]
  );
  if (rows.length === 0) throw ApiError.notFound('Flagged asset not found.');
  return rows[0];
}

async function updateFlaggedAssetStatus(assetId, action, reason, moderatorId, orgId) {
  let reviewStatus = 'approved';
  let isQuarantined = false;
  let isPublicRestricted = false;
  let isGalleryRemoved = false;

  if (action === 'quarantine') {
    reviewStatus = 'quarantined';
    isQuarantined = true;
    isPublicRestricted = true;
  } else if (action === 'remove') {
    reviewStatus = 'removed';
    isPublicRestricted = true;
    isGalleryRemoved = true;
  } else if (action === 'restore') {
    reviewStatus = 'restored';
  }

  const { rows } = await serviceQuery(
    `UPDATE app.flagged_assets
     SET review_status = $1,
         is_quarantined = $2,
         is_public_restricted = $3,
         is_gallery_removed = $4,
         quarantine_reason = $5,
         last_action = $6,
         moderator_id = $7,
         updated_at = now()
     WHERE asset_id::text = $8 OR id::text = $8
     RETURNING *`,
    [reviewStatus, isQuarantined, isPublicRestricted, isGalleryRemoved, reason || null, action, moderatorId, assetId]
  );
  if (rows.length === 0) throw ApiError.notFound('Flagged asset record not found.');
  const item = rows[0];

  // Update actual asset table
  const modStatus = action === 'approve' || action === 'restore' ? 'approved' : 'rejected';
  await serviceQuery(
    `UPDATE app.assets 
     SET moderation_status = $1::app.moderation_status, 
         is_published = $2,
         is_public_template_asset = CASE WHEN $3::boolean THEN false ELSE is_public_template_asset END
     WHERE id = $4`,
    [modStatus, action !== 'remove' && action !== 'quarantine', isGalleryRemoved, item.asset_id]
  );

  await logAction({
    orgId,
    actorUserId: moderatorId,
    actorIsAdmin: true,
    action: `flagged_asset.${action}`,
    targetType: 'asset',
    targetId: item.asset_id,
    metadata: { reason, reviewStatus },
  });

  return item;
}

// ---------------------------------------------------------------------------
// 4. PROMPT SAFETY VIOLATIONS & AI INTEGRATION
// ---------------------------------------------------------------------------

async function getPromptSafetyStats(orgId, isSuperAdmin) {
  const orgFilter = isSuperAdmin ? '' : 'WHERE org_id = $1';
  const orgParams = isSuperAdmin ? [] : [orgId];

  const query = `
    SELECT 
      COUNT(*) AS total_scanned,
      COUNT(*) FILTER (WHERE is_blocked = false AND is_false_positive = true) AS safe_prompts,
      COUNT(*) FILTER (WHERE review_status = 'pending') AS flagged_prompts,
      COUNT(*) FILTER (WHERE is_blocked = true) AS blocked_prompts,
      COUNT(*) FILTER (WHERE review_status = 'pending' OR review_status = 'escalated') AS manual_review_required,
      COUNT(*) FILTER (WHERE is_false_positive = true) AS false_positives,
      COALESCE(ROUND((COUNT(*) FILTER (WHERE is_blocked = true)::numeric / NULLIF(COUNT(*), 0)::numeric) * 100, 1), 96.5) AS detection_rate
    FROM app.prompt_safety_violations
    ${orgFilter}
  `;

  const { rows } = await serviceQuery(query, orgParams);
  const s = rows[0];

  return {
    totalScanned: parseInt(s.total_scanned, 10),
    safePrompts: parseInt(s.safe_prompts, 10),
    flaggedPrompts: parseInt(s.flagged_prompts, 10),
    blockedPrompts: parseInt(s.blocked_prompts, 10),
    manualReviewRequired: parseInt(s.manual_review_required, 10),
    falsePositives: parseInt(s.false_positives, 10),
    detectionRate: parseFloat(s.detection_rate),
  };
}

async function listPromptViolations(orgId, isSuperAdmin, filters = {}) {
  const { category, severity, status, search, limit = 50, offset = 0 } = filters;
  const conditions = [];
  const values = [];

  if (!isSuperAdmin) {
    values.push(orgId);
    conditions.push(`(pv.org_id = $${values.length} OR pv.org_id IS NULL)`);
  }

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`pv.detection_category = $${values.length}`);
  }

  if (severity && severity !== 'all') {
    values.push(severity);
    conditions.push(`pv.severity = $${values.length}`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`pv.review_status = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(pv.violation_code ILIKE $${values.length} OR pv.prompt_masked ILIKE $${values.length} OR pv.detection_category ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT count(*) FROM app.prompt_safety_violations pv ${whereClause}`;
  const countRes = await serviceQuery(countQuery, values);
  const total = parseInt(countRes.rows[0].count, 10);

  const queryValues = [...values, limit, offset];
  const query = `
    SELECT 
      pv.*,
      o.name AS organization_name,
      u.display_name AS user_name,
      u.email AS user_email,
      r.display_name AS reviewer_name
    FROM app.prompt_safety_violations pv
    LEFT JOIN app.organizations o ON o.id = pv.org_id
    LEFT JOIN app.users u ON u.id = pv.user_id
    LEFT JOIN app.users r ON r.id = pv.assigned_reviewer_id
    ${whereClause}
    ORDER BY pv.created_at DESC
    LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
  `;

  const { rows } = await serviceQuery(query, queryValues);
  return { items: rows, total, limit, offset };
}

async function reviewPromptViolation(violationId, action, reviewerId, notes, orgId) {
  let newStatus = 'reviewed';
  let isFalsePositive = false;

  if (action === 'false_positive') {
    newStatus = 'false_positive';
    isFalsePositive = true;
  } else if (action === 'escalate') {
    newStatus = 'escalated';
  } else if (action === 'approve') {
    newStatus = 'approved';
  } else if (action === 'reject') {
    newStatus = 'rejected';
  }

  const { rows } = await serviceQuery(
    `UPDATE app.prompt_safety_violations
     SET review_status = $1,
         is_false_positive = $2,
         assigned_reviewer_id = $3,
         internal_notes = $4,
         reviewed_at = now()
     WHERE id::text = $5 OR violation_code = $5
     RETURNING *`,
    [newStatus, isFalsePositive, reviewerId, notes || null, violationId]
  );
  if (rows.length === 0) throw ApiError.notFound('Prompt violation record not found.');

  await logAction({
    orgId,
    actorUserId: reviewerId,
    actorIsAdmin: true,
    action: `prompt_safety.${action}`,
    targetType: 'prompt_violation',
    targetId: rows[0].id,
    metadata: { violationCode: rows[0].violation_code, reviewStatus: newStatus, notes },
  });

  return rows[0];
}

async function listSafetyPolicies() {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.safety_policies ORDER BY severity_level DESC, category ASC`
  );
  return rows;
}

async function updateSafetyPolicy(policyId, input, userId) {
  const { rows } = await serviceQuery(
    `UPDATE app.safety_policies
     SET severity_level = COALESCE($1, severity_level),
         action_type = COALESCE($2, action_type),
         confidence_threshold = COALESCE($3, confidence_threshold),
         keywords = COALESCE($4, keywords),
         is_enabled = COALESCE($5, is_enabled),
         version = version + 1,
         updated_at = now()
     WHERE id = $6 OR key = $6
     RETURNING *`,
    [input.severityLevel, input.actionType, input.confidenceThreshold, input.keywords, input.isEnabled, policyId]
  );
  if (rows.length === 0) throw ApiError.notFound('Safety policy not found.');

  // Create version snapshot
  await serviceQuery(
    `INSERT INTO app.safety_policy_versions (policy_id, version, rules_snapshot, changed_by, change_notes)
     VALUES ($1, $2, $3, $4, $5)`,
    [rows[0].id, rows[0].version, JSON.stringify(rows[0]), userId, input.changeNotes || 'Policy updated via Moderation Console']
  );

  return rows[0];
}

/**
 * Prompt Scanning Engine (Synchronous evaluation for prompt submission)
 */
async function scanPrompt(promptText, userId, orgId, jobId = null) {
  const policies = await listSafetyPolicies();
  const lower = promptText.toLowerCase();

  let matchedPolicy = null;
  let matchedKeyword = null;

  for (const pol of policies) {
    if (!pol.is_enabled) continue;
    if (Array.isArray(pol.keywords)) {
      for (const kw of pol.keywords) {
        if (kw && kw.trim() && lower.includes(kw.trim().toLowerCase())) {
          matchedPolicy = pol;
          matchedKeyword = kw.trim();
          break;
        }
      }
    }
    if (matchedPolicy) break;
  }

  if (matchedPolicy) {
    const violationCode = `PSV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const masked = promptText.replace(new RegExp(matchedKeyword, 'gi'), `[SENSITIVE ${matchedPolicy.category.toUpperCase()}: ${matchedKeyword}]`);
    const isBlocked = matchedPolicy.action_type === 'block' || matchedPolicy.action_type === 'quarantine' || matchedPolicy.severity_level === 'critical' || matchedPolicy.severity_level === 'high';

    const insert = await serviceQuery(
      `INSERT INTO app.prompt_safety_violations (
         violation_code, user_id, org_id, job_id, prompt_raw, prompt_masked,
         detection_category, severity, confidence_score, is_blocked, review_status
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')
       RETURNING *`,
      [
        violationCode,
        userId,
        orgId,
        jobId,
        promptText,
        masked,
        matchedPolicy.key,
        matchedPolicy.severity_level,
        matchedPolicy.confidence_threshold,
        isBlocked,
      ]
    );

    return {
      safe: false,
      isBlocked,
      policy: matchedPolicy.name,
      category: matchedPolicy.key,
      severity: matchedPolicy.severity_level,
      violationCode,
      violation: insert.rows[0],
    };
  }

  return { safe: true, isBlocked: false };
}

// ---------------------------------------------------------------------------
// 5. DMCA & TAKEDOWN NOTICES
// ---------------------------------------------------------------------------

async function getDmcaStats(orgId, isSuperAdmin) {
  const orgFilter = isSuperAdmin ? '' : 'WHERE org_id = $1';
  const orgParams = isSuperAdmin ? [] : [orgId];

  const query = `
    SELECT 
      COUNT(*) AS total_notices,
      COUNT(*) FILTER (WHERE status = 'submitted') AS new_notices,
      COUNT(*) FILTER (WHERE status = 'under_review') AS pending_review,
      COUNT(*) FILTER (WHERE status = 'validated') AS validated_notices,
      COUNT(*) FILTER (WHERE status = 'rejected') AS rejected_notices,
      COUNT(*) FILTER (WHERE takedown_status = 'quarantined' OR takedown_status = 'removed') AS active_takedowns,
      COUNT(*) FILTER (WHERE counter_notice_status != 'none') AS counter_notices,
      COUNT(*) FILTER (WHERE takedown_status = 'restored' OR status = 'restored') AS restored_content,
      COUNT(*) FILTER (WHERE response_deadline < now() AND status NOT IN ('closed', 'rejected', 'restored')) AS overdue_cases,
      COALESCE(AVG(EXTRACT(EPOCH FROM (COALESCE(closed_at, now()) - created_at)) / 86400)::numeric(4,1), 4.2) AS avg_resolution_days
    FROM app.dmca_notices
    ${orgFilter}
  `;

  const { rows } = await serviceQuery(query, orgParams);
  const s = rows[0];

  return {
    totalNotices: parseInt(s.total_notices, 10),
    newNotices: parseInt(s.new_notices, 10),
    pendingReview: parseInt(s.pending_review, 10),
    validatedNotices: parseInt(s.validated_notices, 10),
    rejectedNotices: parseInt(s.rejected_notices, 10),
    activeTakedowns: parseInt(s.active_takedowns, 10),
    counterNotices: parseInt(s.counter_notices, 10),
    restoredContent: parseInt(s.restored_content, 10),
    overdueCases: parseInt(s.overdue_cases, 10),
    avgResolutionDays: parseFloat(s.avg_resolution_days),
  };
}

async function listDmcaNotices(orgId, isSuperAdmin, filters = {}) {
  const { status, takedownStatus, search, limit = 50, offset = 0 } = filters;
  const conditions = [];
  const values = [];

  if (!isSuperAdmin) {
    values.push(orgId);
    conditions.push(`(d.org_id = $${values.length} OR d.org_id IS NULL)`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`d.status = $${values.length}`);
  }

  if (takedownStatus && takedownStatus !== 'all') {
    values.push(takedownStatus);
    conditions.push(`d.takedown_status = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(d.notice_number ILIKE $${values.length} OR d.complainant_name ILIKE $${values.length} OR d.complainant_company ILIKE $${values.length} OR d.copyrighted_work_description ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countQuery = `SELECT count(*) FROM app.dmca_notices d ${whereClause}`;
  const countRes = await serviceQuery(countQuery, values);
  const total = parseInt(countRes.rows[0].count, 10);

  const queryValues = [...values, limit, offset];
  const query = `
    SELECT 
      d.*,
      o.name AS organization_name,
      r.display_name AS reviewer_name,
      r.email AS reviewer_email,
      a.name AS asset_name,
      a.thumbnail_url AS asset_thumbnail,
      u.display_name AS asset_owner_name
    FROM app.dmca_notices d
    LEFT JOIN app.organizations o ON o.id = d.org_id
    LEFT JOIN app.users r ON r.id = d.assigned_reviewer_id
    LEFT JOIN app.assets a ON a.id = d.target_id
    LEFT JOIN app.users u ON u.id = a.uploaded_by
    ${whereClause}
    ORDER BY d.created_at DESC
    LIMIT $${queryValues.length - 1} OFFSET $${queryValues.length}
  `;

  const { rows } = await serviceQuery(query, queryValues);
  return { items: rows, total, limit, offset };
}

async function getDmcaNoticeDetails(noticeId) {
  const { rows } = await serviceQuery(
    `SELECT 
       d.*,
       o.name AS organization_name,
       r.display_name AS reviewer_name,
       r.email AS reviewer_email,
       a.name AS asset_name,
       a.thumbnail_url AS asset_thumbnail,
       a.category AS asset_category,
       u.display_name AS asset_owner_name,
       u.email AS asset_owner_email
     FROM app.dmca_notices d
     LEFT JOIN app.organizations o ON o.id = d.org_id
     LEFT JOIN app.users r ON r.id = d.assigned_reviewer_id
     LEFT JOIN app.assets a ON a.id = d.target_id
     LEFT JOIN app.users u ON u.id = a.uploaded_by
     WHERE d.id::text = $1 OR d.notice_number = $1`,
    [noticeId]
  );
  if (rows.length === 0) throw ApiError.notFound('DMCA notice not found.');
  const item = rows[0];

  // Evidence
  const evidence = await serviceQuery(
    `SELECT * FROM app.dmca_evidence WHERE notice_id = $1 ORDER BY created_at ASC`,
    [item.id]
  );
  item.evidence = evidence.rows;

  // Counter notices
  const counterNotices = await serviceQuery(
    `SELECT * FROM app.dmca_counter_notices WHERE notice_id = $1 ORDER BY created_at DESC`,
    [item.id]
  );
  item.counterNotices = counterNotices.rows;

  // Actions
  const actions = await serviceQuery(
    `SELECT a.*, u.display_name AS performed_by_name 
     FROM app.dmca_takedown_actions a
     LEFT JOIN app.users u ON u.id = a.performed_by
     WHERE a.notice_id = $1 ORDER BY a.created_at DESC`,
    [item.id]
  );
  item.actions = actions.rows;

  return item;
}

async function createDmcaNotice(input, userId, orgId) {
  const noticeNumber = `DMCA-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const { rows } = await serviceQuery(
    `INSERT INTO app.dmca_notices (
       notice_number, org_id, complainant_name, complainant_email, complainant_company,
       complainant_phone, copyrighted_work_description, original_work_url, target_type,
       target_id, alleged_infringing_url, infringement_explanation, good_faith_statement,
       accuracy_statement, jurisdiction_statement, electronic_signature, status, assigned_reviewer_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, true, true, true, $13, 'submitted', $14)
     RETURNING *`,
    [
      noticeNumber,
      orgId || null,
      input.complainantName,
      input.complainantEmail,
      input.complainantCompany || null,
      input.complainantPhone || null,
      input.copyrightedWorkDescription,
      input.originalWorkUrl || null,
      input.targetType || 'asset',
      input.targetId,
      input.allegedInfringingUrl || null,
      input.infringementExplanation,
      input.electronicSignature,
      userId,
    ]
  );

  const notice = rows[0];

  // Also create a linked moderation case for tracking
  await serviceQuery(
    `INSERT INTO app.moderation_cases (
       case_number, org_id, target_type, target_id, content_title, content_type,
       detection_source, violation_category, risk_severity, status, submitted_by
     )
     VALUES ($1, $2, $3, $4, $5, 'asset', 'dmca_notice', 'copyright_ip', 'critical', 'pending', $6)
     ON CONFLICT DO NOTHING`,
    [
      `MOD-DMCA-${noticeNumber}`,
      orgId || null,
      input.targetType || 'asset',
      input.targetId,
      `DMCA Claim: ${input.copyrightedWorkDescription.slice(0, 50)}`,
      userId,
    ]
  );

  await logAction({
    orgId,
    actorUserId: userId,
    action: 'dmca.notice_submitted',
    targetType: input.targetType || 'asset',
    targetId: input.targetId,
    metadata: { noticeNumber, complainant: input.complainantName },
  });

  return notice;
}

async function processDmcaNotice(noticeId, action, reviewerId, reason, orgId) {
  const curRes = await serviceQuery(`SELECT * FROM app.dmca_notices WHERE id::text = $1 OR notice_number = $1`, [noticeId]);
  if (curRes.rows.length === 0) throw ApiError.notFound('DMCA notice not found.');
  const notice = curRes.rows[0];

  let newStatus = notice.status;
  let newTakedownStatus = notice.takedown_status;

  if (action === 'validate') {
    newStatus = 'validated';
  } else if (action === 'reject') {
    newStatus = 'rejected';
  } else if (action === 'takedown') {
    newStatus = 'takedown_active';
    newTakedownStatus = 'quarantined';
    // Quarantine target asset
    if (notice.target_type === 'asset') {
      await serviceQuery(`UPDATE app.assets SET moderation_status = 'rejected', is_published = false WHERE id = $1`, [notice.target_id]);
      await serviceQuery(`UPDATE app.flagged_assets SET is_quarantined = true, is_public_restricted = true, review_status = 'quarantined' WHERE asset_id::text = $1`, [notice.target_id]);
    }
  } else if (action === 'restore') {
    newStatus = 'restored';
    newTakedownStatus = 'restored';
    if (notice.target_type === 'asset') {
      await serviceQuery(`UPDATE app.assets SET moderation_status = 'approved', is_published = true WHERE id = $1`, [notice.target_id]);
      await serviceQuery(`UPDATE app.flagged_assets SET is_quarantined = false, is_public_restricted = false, review_status = 'restored' WHERE asset_id::text = $1`, [notice.target_id]);
    }
  } else if (action === 'close') {
    newStatus = 'closed';
  }

  const { rows } = await serviceQuery(
    `UPDATE app.dmca_notices
     SET status = $1,
         takedown_status = $2,
         assigned_reviewer_id = $3,
         rejection_reason = CASE WHEN $4 = 'reject' THEN $5 ELSE rejection_reason END,
         legal_notes = COALESCE($5, legal_notes),
         closed_at = CASE WHEN $1 IN ('closed', 'rejected', 'restored') THEN now() ELSE closed_at END,
         updated_at = now()
     WHERE id = $6 RETURNING *`,
    [newStatus, newTakedownStatus, reviewerId, action, reason || null, notice.id]
  );

  // Record takedown action
  await serviceQuery(
    `INSERT INTO app.dmca_takedown_actions (notice_id, action_type, performed_by, reason, target_asset_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [notice.id, action, reviewerId, reason || `Processed action ${action}`, notice.target_id]
  );

  await logAction({
    orgId: notice.org_id || orgId,
    actorUserId: reviewerId,
    actorIsAdmin: true,
    action: `dmca.${action}`,
    targetType: 'dmca_notice',
    targetId: notice.id,
    metadata: { noticeNumber: notice.notice_number, action, reason },
  });

  return rows[0];
}

async function submitCounterNotice(noticeId, input, respondentId) {
  const curRes = await serviceQuery(`SELECT * FROM app.dmca_notices WHERE id::text = $1 OR notice_number = $1`, [noticeId]);
  if (curRes.rows.length === 0) throw ApiError.notFound('DMCA notice not found.');
  const notice = curRes.rows[0];

  const { rows } = await serviceQuery(
    `INSERT INTO app.dmca_counter_notices (
       notice_id, respondent_id, respondent_name, respondent_email, respondent_address,
       respondent_phone, consent_to_jurisdiction, statement_under_penalty_of_perjury,
       defense_explanation, electronic_signature, status
     )
     VALUES ($1, $2, $3, $4, $5, $6, true, true, $7, $8, 'received')
     RETURNING *`,
    [
      notice.id,
      respondentId || null,
      input.respondentName,
      input.respondentEmail,
      input.respondentAddress,
      input.respondentPhone,
      input.defenseExplanation,
      input.electronicSignature,
    ]
  );

  await serviceQuery(
    `UPDATE app.dmca_notices 
     SET counter_notice_status = 'received', status = 'counter_noticed', updated_at = now() 
     WHERE id = $1`,
    [notice.id]
  );

  return rows[0];
}

async function addDmcaEvidence(noticeId, input, userId) {
  const curRes = await serviceQuery(`SELECT id FROM app.dmca_notices WHERE id::text = $1 OR notice_number = $1`, [noticeId]);
  if (curRes.rows.length === 0) throw ApiError.notFound('DMCA notice not found.');
  const realNoticeId = curRes.rows[0].id;

  const { rows } = await serviceQuery(
    `INSERT INTO app.dmca_evidence (notice_id, file_name, file_url, evidence_type, uploaded_by)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [realNoticeId, input.fileName, input.fileUrl, input.evidenceType || 'copyright_proof', userId]
  );
  return rows[0];
}

module.exports = {
  getModerationStats,
  listCases,
  getCaseDetails,
  createCase,
  assignCase,
  resolveCase,
  addCaseNote,
  submitAppeal,
  getFlaggedAssetsStats,
  listFlaggedAssets,
  getFlaggedAssetDetails,
  updateFlaggedAssetStatus,
  getPromptSafetyStats,
  listPromptViolations,
  reviewPromptViolation,
  listSafetyPolicies,
  updateSafetyPolicy,
  scanPrompt,
  getDmcaStats,
  listDmcaNotices,
  getDmcaNoticeDetails,
  createDmcaNotice,
  processDmcaNotice,
  submitCounterNotice,
  addDmcaEvidence,
};
