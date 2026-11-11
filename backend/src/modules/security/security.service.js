const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');
const { authenticator } = require('otplib');
const crypto = require('crypto');
const { encryptField, decryptField } = require('../../utils/crypto');

function sha256Buffer(str) {
  return crypto.createHash('sha256').update(String(str)).digest();
}

// -------------------------------------------------------------
// 1. AUDIT TRAIL SERVICE
// -------------------------------------------------------------

async function getAuditSummary(orgId = null) {
  const orgFilter = orgId ? 'WHERE org_id = $1' : '';
  const orgParams = orgId ? [orgId] : [];

  // Parallel metric queries
  const [
    totalRes,
    todayRes,
    loginSuccessRes,
    loginFailedRes,
    permDeniedRes,
    pwdChangesRes,
    mfaChangesRes,
    criticalRes,
    activeAlertsRes,
    categoryRes,
  ] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS count FROM app.audit_logs ${orgFilter}`, orgParams),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE created_at >= CURRENT_DATE ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE (action ILIKE '%login.success%' OR action = 'login') ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE action ILIKE '%login.failed%' ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE action ILIKE '%permission.denied%' ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE action ILIKE '%password%' ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE action ILIKE '%mfa%' ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.audit_logs 
       WHERE (metadata->>'severity' = 'critical' OR action ILIKE '%critical%') ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT count(*)::int AS count FROM app.security_alerts 
       WHERE status = 'active' ${orgId ? 'AND org_id = $1' : ''}`,
      orgParams
    ),
    serviceQuery(
      `SELECT 
         CASE 
           WHEN action ILIKE 'login%' OR action ILIKE 'auth%' THEN 'authentication'
           WHEN action ILIKE 'session%' THEN 'session'
           WHEN action ILIKE 'mfa%' THEN 'mfa'
           WHEN action ILIKE 'permission%' OR action ILIKE 'role%' THEN 'authorization'
           WHEN action ILIKE 'user%' OR action ILIKE 'org%' OR action ILIKE 'workspace%' THEN 'administration'
           WHEN action ILIKE 'api%' THEN 'developer'
           WHEN action ILIKE 'data%' OR action ILIKE 'gdpr%' OR action ILIKE 'consent%' THEN 'data_governance'
           ELSE 'system'
         END AS category,
         count(*)::int AS count
       FROM app.audit_logs
       ${orgFilter}
       GROUP BY 1 ORDER BY count DESC`,
      orgParams
    ),
  ]);

  return {
    totalEvents: totalRes.rows[0]?.count || 0,
    eventsToday: todayRes.rows[0]?.count || 0,
    loginSuccess: loginSuccessRes.rows[0]?.count || 0,
    loginFailed: loginFailedRes.rows[0]?.count || 0,
    suspiciousActivities: (activeAlertsRes.rows[0]?.count || 0) + (loginFailedRes.rows[0]?.count || 0),
    permissionDenied: permDeniedRes.rows[0]?.count || 0,
    passwordChanges: pwdChangesRes.rows[0]?.count || 0,
    mfaChanges: mfaChangesRes.rows[0]?.count || 0,
    criticalEvents: criticalRes.rows[0]?.count || 0,
    activeAlerts: activeAlertsRes.rows[0]?.count || 0,
    categories: categoryRes.rows,
  };
}

async function listAuditLogs({
  orgId,
  actor,
  action,
  category,
  severity,
  result,
  startDate,
  endDate,
  search,
  page = 1,
  limit = 25,
}) {
  const conditions = [];
  const values = [];

  if (orgId) {
    values.push(orgId);
    conditions.push(`al.org_id = $${values.length}`);
  }

  if (actor) {
    values.push(`%${actor}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length} OR al.actor_user_id::text = $${values.length})`);
  }

  if (action && action !== 'all') {
    values.push(`%${action}%`);
    conditions.push(`al.action ILIKE $${values.length}`);
  }

  if (category && category !== 'all') {
    values.push(`${category}%`);
    conditions.push(`al.action ILIKE $${values.length}`);
  }

  if (severity && severity !== 'all') {
    values.push(severity);
    conditions.push(`al.metadata->>'severity' = $${values.length}`);
  }

  if (result && result !== 'all') {
    if (result === 'success') {
      conditions.push(`al.action NOT ILIKE '%failed%' AND al.action NOT ILIKE '%denied%'`);
    } else if (result === 'failure') {
      conditions.push(`(al.action ILIKE '%failed%' OR al.action ILIKE '%denied%')`);
    }
  }

  if (startDate) {
    values.push(startDate);
    conditions.push(`al.created_at >= $${values.length}`);
  }

  if (endDate) {
    values.push(endDate);
    conditions.push(`al.created_at <= $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(al.action ILIKE $${values.length} OR al.metadata::text ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS total 
     FROM app.audit_logs al
     LEFT JOIN app.users u ON u.id = al.actor_user_id
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0]?.total || 0;

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(200, parseInt(limit, 10)));
  const offset = (pageNum - 1) * limitNum;

  values.push(limitNum, offset);
  const query = `
    SELECT 
      al.id, al.org_id, al.actor_user_id, al.actor_is_admin, al.action, 
      al.target_type, al.target_id, al.metadata, al.ip_address, al.created_at,
      u.email AS actor_email, u.display_name AS actor_name,
      o.name AS organization_name
    FROM app.audit_logs al
    LEFT JOIN app.users u ON u.id = al.actor_user_id
    LEFT JOIN app.organizations o ON o.id = al.org_id
    ${whereClause}
    ORDER BY al.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  const formatted = rows.map((r) => {
    const isFailure = r.action.includes('failed') || r.action.includes('denied');
    let category = 'system';
    if (r.action.startsWith('auth') || r.action.startsWith('login')) category = 'authentication';
    else if (r.action.startsWith('session')) category = 'session';
    else if (r.action.startsWith('mfa')) category = 'mfa';
    else if (r.action.startsWith('permission') || r.action.startsWith('role')) category = 'authorization';
    else if (r.action.startsWith('user') || r.action.startsWith('org') || r.action.startsWith('workspace')) category = 'administration';
    else if (r.action.startsWith('api')) category = 'developer';
    else if (r.action.startsWith('data') || r.action.startsWith('gdpr') || r.action.startsWith('consent')) category = 'data_governance';

    return {
      ...r,
      category,
      result: isFailure ? 'failure' : 'success',
      severity: r.metadata?.severity || (isFailure ? 'high' : 'info'),
    };
  });

  return {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    logs: formatted,
  };
}

async function getAuditLog(id) {
  const { rows } = await serviceQuery(
    `SELECT 
      al.id, al.org_id, al.actor_user_id, al.actor_is_admin, al.action, 
      al.target_type, al.target_id, al.metadata, al.ip_address, al.created_at,
      u.email AS actor_email, u.display_name AS actor_name,
      o.name AS organization_name
     FROM app.audit_logs al
     LEFT JOIN app.users u ON u.id = al.actor_user_id
     LEFT JOIN app.organizations o ON o.id = al.org_id
     WHERE al.id = $1`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Audit log entry not found.');
  return rows[0];
}

async function exportAuditLogsCsv(params = {}) {
  const result = await listAuditLogs({ ...params, limit: 5000, page: 1 });
  const headers = ['Timestamp', 'Event ID', 'Actor Email', 'Action', 'Target Type', 'Target ID', 'IP Address', 'Result', 'Severity'];
  const lines = [headers.join(',')];

  for (const log of result.logs) {
    const row = [
      `"${log.created_at}"`,
      `"${log.id}"`,
      `"${log.actor_email || 'System'}"`,
      `"${log.action}"`,
      `"${log.target_type || ''}"`,
      `"${log.target_id || ''}"`,
      `"${log.ip_address || ''}"`,
      `"${log.result}"`,
      `"${log.severity}"`,
    ];
    lines.push(row.join(','));
  }
  return lines.join('\n');
}

// -------------------------------------------------------------
// 2. ACTIVE SESSIONS & MFA SERVICE
// -------------------------------------------------------------

async function getSessionStats(orgId = null) {
  const [
    totalActiveRes,
    activeUsersRes,
    expiredRes,
    revoked24hRes,
    mfaUsersRes,
    totalUsersRes,
    failedMfaRes,
  ] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS count FROM app.sessions WHERE revoked_at IS NULL AND expires_at > now()`),
    serviceQuery(`SELECT count(DISTINCT user_id)::int AS count FROM app.sessions WHERE revoked_at IS NULL AND expires_at > now()`),
    serviceQuery(`SELECT count(*)::int AS count FROM app.sessions WHERE expires_at <= now() AND revoked_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS count FROM app.sessions WHERE revoked_at >= now() - interval '24 hours'`),
    serviceQuery(`SELECT count(*)::int AS count FROM app.user_credentials WHERE mfa_enabled = true`),
    serviceQuery(`SELECT count(*)::int AS count FROM app.users WHERE is_active = true AND deleted_at IS NULL`),
    serviceQuery(`SELECT count(*)::int AS count FROM app.audit_logs WHERE action ILIKE '%mfa%failed%' AND created_at >= now() - interval '7 days'`),
  ]);

  const totalUsers = totalUsersRes.rows[0]?.count || 1;
  const mfaUsers = mfaUsersRes.rows[0]?.count || 0;
  const enrollmentRate = Math.min(100, Math.round((mfaUsers / Math.max(1, totalUsers)) * 100));

  return {
    totalActiveSessions: totalActiveRes.rows[0]?.count || 0,
    activeUsers: activeUsersRes.rows[0]?.count || 0,
    expiredSessions: expiredRes.rows[0]?.count || 0,
    recentlyRevoked: revoked24hRes.rows[0]?.count || 0,
    mfaEnabledUsers: mfaUsers,
    mfaEnrollmentRate: enrollmentRate,
    failedMfaChallenges: failedMfaRes.rows[0]?.count || 0,
    suspiciousSessions: 0,
  };
}

async function listActiveSessions({ search, status = 'all', page = 1, limit = 25 }) {
  const conditions = [];
  const values = [];

  if (status === 'active') {
    conditions.push(`s.revoked_at IS NULL AND s.expires_at > now()`);
  } else if (status === 'revoked') {
    conditions.push(`s.revoked_at IS NOT NULL`);
  } else if (status === 'expired') {
    conditions.push(`s.expires_at <= now() AND s.revoked_at IS NULL`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length} OR s.ip_address::text ILIKE $${values.length} OR s.user_agent ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS total 
     FROM app.sessions s
     JOIN app.users u ON u.id = s.user_id
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0]?.total || 0;

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
  const offset = (pageNum - 1) * limitNum;

  values.push(limitNum, offset);
  const query = `
    SELECT 
      s.id, s.user_id, s.user_agent, s.ip_address, s.created_at, 
      s.last_used_at, s.expires_at, s.revoked_at,
      u.email, u.display_name, u.avatar_url,
      COALESCE(uc.mfa_enabled, false) AS mfa_verified
    FROM app.sessions s
    JOIN app.users u ON u.id = s.user_id
    LEFT JOIN app.user_credentials uc ON uc.user_id = u.id
    ${whereClause}
    ORDER BY s.last_used_at DESC NULLS LAST, s.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  const formatted = rows.map((s) => {
    const isRevoked = Boolean(s.revoked_at);
    const isExpired = new Date(s.expires_at) <= new Date();
    const sessionStatus = isRevoked ? 'revoked' : isExpired ? 'expired' : 'active';

    // Parse simple user agent hints
    const ua = s.user_agent || '';
    let browser = 'Browser';
    if (ua.includes('Chrome')) browser = 'Google Chrome';
    else if (ua.includes('Firefox')) browser = 'Mozilla Firefox';
    else if (ua.includes('Safari')) browser = 'Apple Safari';
    else if (ua.includes('Edge')) browser = 'Microsoft Edge';

    let os = 'Unknown OS';
    if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Macintosh') || ua.includes('Mac OS')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

    return {
      id: s.id,
      maskedId: `${s.id.slice(0, 8)}...${s.id.slice(-4)}`,
      userId: s.user_id,
      email: s.email,
      displayName: s.display_name,
      avatarUrl: s.avatar_url,
      ipAddress: s.ip_address,
      userAgent: s.user_agent,
      browser,
      os,
      device: ua.includes('Mobile') ? 'Mobile Device' : 'Workstation',
      locationEstimate: 'Regional Gateway',
      createdAt: s.created_at,
      lastUsedAt: s.last_used_at || s.created_at,
      expiresAt: s.expires_at,
      revokedAt: s.revoked_at,
      mfaVerified: s.mfa_verified,
      status: sessionStatus,
    };
  });

  return {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    sessions: formatted,
  };
}

async function revokeSession(sessionId, actorId, ip = null) {
  const { rows } = await serviceQuery(
    `UPDATE app.sessions 
     SET revoked_at = now() 
     WHERE id = $1 AND revoked_at IS NULL
     RETURNING id, user_id`,
    [sessionId]
  );
  if (rows.length === 0) throw ApiError.notFound('Session not found or already revoked.');

  await logAction({
    actorUserId: actorId,
    action: 'session.revoked',
    targetType: 'session',
    targetId: sessionId,
    metadata: { revokedSessionId: sessionId, userId: rows[0].user_id },
    ip,
  });

  return { success: true, message: 'Session revoked immediately.' };
}

async function revokeAllUserSessions(userId, actorId, ip = null) {
  const { rowCount } = await serviceQuery(
    `UPDATE app.sessions 
     SET revoked_at = now() 
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );

  await logAction({
    actorUserId: actorId,
    action: 'session.revoked_all_user',
    targetType: 'user',
    targetId: userId,
    metadata: { affectedSessions: rowCount },
    ip,
  });

  return { success: true, message: `Terminated ${rowCount} active session(s) for user.` };
}

async function revokeAllOtherSessions(userId, currentSessionId, actorId, ip = null) {
  const { rowCount } = await serviceQuery(
    `UPDATE app.sessions 
     SET revoked_at = now() 
     WHERE user_id = $1 AND id != $2 AND revoked_at IS NULL`,
    [userId, currentSessionId]
  );

  await logAction({
    actorUserId: actorId,
    action: 'session.revoked_other',
    targetType: 'user',
    targetId: userId,
    metadata: { currentSessionId, affectedSessions: rowCount },
    ip,
  });

  return { success: true, message: `Terminated ${rowCount} other session(s).` };
}

async function terminateSuspiciousSessions(actorId, ip = null) {
  const { rowCount } = await serviceQuery(
    `UPDATE app.sessions 
     SET revoked_at = now() 
     WHERE revoked_at IS NULL AND last_used_at < now() - interval '14 days'`
  );

  await logAction({
    actorUserId: actorId,
    action: 'session.terminated_suspicious',
    targetType: 'security',
    metadata: { terminatedCount: rowCount },
    ip,
  });

  return { success: true, message: `Terminated ${rowCount} stale/suspicious session(s).` };
}

// MFA Enroll Start
async function mfaEnrollStart(userId) {
  const userRes = await serviceQuery(`SELECT email FROM app.users WHERE id = $1`, [userId]);
  if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');
  const email = userRes.rows[0].email;

  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(email, 'AnimatePro Studio', secret);
  const encrypted = encryptField(secret);

  await serviceQuery(
    `INSERT INTO app.user_credentials (user_id, mfa_secret_encrypted)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET mfa_secret_encrypted = EXCLUDED.mfa_secret_encrypted`,
    [userId, encrypted]
  );

  return {
    secret,
    otpauthUrl,
  };
}

// MFA Enroll Verify
async function mfaEnrollVerify(userId, code, actorId, ip = null) {
  const { rows } = await serviceQuery(`SELECT mfa_secret_encrypted FROM app.user_credentials WHERE user_id = $1`, [userId]);
  if (rows.length === 0 || !rows[0].mfa_secret_encrypted) {
    throw ApiError.badRequest('No MFA enrollment pending. Please start enrollment first.');
  }

  const secret = decryptField(rows[0].mfa_secret_encrypted);
  const isValid = authenticator.check(code, secret);
  if (!isValid) throw ApiError.badRequest('Invalid 6-digit TOTP code. Check your authenticator clock synchronization.');

  await serviceQuery(
    `UPDATE app.user_credentials 
     SET mfa_enabled = true, mfa_enrolled_at = now() 
     WHERE user_id = $1`,
    [userId]
  );

  // Generate 8 recovery backup codes
  const plainCodes = [];
  await serviceQuery(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);
  for (let i = 0; i < 8; i++) {
    const code = crypto.randomBytes(5).toString('hex').toUpperCase();
    plainCodes.push(code);
    await serviceQuery(
      `INSERT INTO app.mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
      [userId, sha256Buffer(code)]
    );
  }

  await logAction({
    actorUserId: actorId || userId,
    action: 'mfa.enabled',
    targetType: 'user',
    targetId: userId,
    metadata: { severity: 'info' },
    ip,
  });

  return {
    success: true,
    message: 'Two-factor authentication enabled successfully.',
    recoveryCodes: plainCodes,
  };
}

async function mfaDisable(userId, actorId, ip = null) {
  await serviceQuery(
    `UPDATE app.user_credentials 
     SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL 
     WHERE user_id = $1`,
    [userId]
  );
  await serviceQuery(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);

  await logAction({
    actorUserId: actorId,
    action: 'mfa.disabled',
    targetType: 'user',
    targetId: userId,
    metadata: { severity: 'high' },
    ip,
  });

  return { success: true, message: 'Two-factor authentication disabled.' };
}

async function mfaRegenerateRecoveryCodes(userId, actorId, ip = null) {
  const credRes = await serviceQuery(`SELECT mfa_enabled FROM app.user_credentials WHERE user_id = $1`, [userId]);
  if (!credRes.rows[0]?.mfa_enabled) {
    throw ApiError.badRequest('MFA is not enabled on this account.');
  }

  await serviceQuery(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);
  const plainCodes = [];
  for (let i = 0; i < 8; i++) {
    const code = crypto.randomBytes(5).toString('hex').toUpperCase();
    plainCodes.push(code);
    await serviceQuery(
      `INSERT INTO app.mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
      [userId, sha256Buffer(code)]
    );
  }

  await logAction({
    actorUserId: actorId,
    action: 'mfa.recovery_codes.regenerated',
    targetType: 'user',
    targetId: userId,
    metadata: { severity: 'medium' },
    ip,
  });

  return {
    success: true,
    recoveryCodes: plainCodes,
    message: 'New recovery codes generated. Store them securely.',
  };
}

async function adminResetMfa(targetUserId, reason, actorId, ip = null) {
  await serviceQuery(
    `UPDATE app.user_credentials 
     SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL 
     WHERE user_id = $1`,
    [targetUserId]
  );
  await serviceQuery(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [targetUserId]);

  await logAction({
    actorUserId: actorId,
    action: 'mfa.admin_reset',
    targetType: 'user',
    targetId: targetUserId,
    metadata: { reason, severity: 'critical' },
    ip,
  });

  return { success: true, message: `MFA reset successfully for user. Logged to audit trail.` };
}

// -------------------------------------------------------------
// 3. SECURITY POLICIES & RULES SERVICE
// -------------------------------------------------------------

async function getPolicyStats(orgId = null) {
  const orgFilter = orgId ? 'WHERE org_id = $1 OR is_system = true' : '';
  const orgParams = orgId ? [orgId] : [];

  const [totalRes, activeRes, disabledRes, violationsRes, lastUpdateRes] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS count FROM app.security_policies ${orgFilter}`, orgParams),
    serviceQuery(`SELECT count(*)::int AS count FROM app.security_policies WHERE is_enabled = true ${orgId ? 'AND (org_id = $1 OR is_system = true)' : ''}`, orgParams),
    serviceQuery(`SELECT count(*)::int AS count FROM app.security_policies WHERE is_enabled = false ${orgId ? 'AND (org_id = $1 OR is_system = true)' : ''}`, orgParams),
    serviceQuery(`SELECT count(*)::int AS count FROM app.security_policy_violations ${orgId ? 'WHERE org_id = $1' : ''}`, orgParams),
    serviceQuery(`SELECT max(updated_at) AS last_update FROM app.security_policies ${orgFilter}`, orgParams),
  ]);

  return {
    totalPolicies: totalRes.rows[0]?.count || 0,
    activePolicies: activeRes.rows[0]?.count || 0,
    disabledPolicies: disabledRes.rows[0]?.count || 0,
    policyViolations: violationsRes.rows[0]?.count || 0,
    lastPolicyUpdate: lastUpdateRes.rows[0]?.last_update || new Date().toISOString(),
    complianceStatus: (violationsRes.rows[0]?.count || 0) === 0 ? 'Optimal' : 'Violations Detected',
  };
}

async function listPolicies({ orgId = null, category = 'all', search }) {
  const conditions = [];
  const values = [];

  if (orgId) {
    values.push(orgId);
    conditions.push(`(p.org_id = $${values.length} OR p.is_system = true)`);
  }

  if (category && category !== 'all') {
    values.push(category);
    conditions.push(`p.category = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${values.length} OR p.slug ILIKE $${values.length} OR p.description ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const { rows } = await serviceQuery(
    `SELECT 
      p.id, p.org_id, p.name, p.slug, p.category, p.description, 
      p.is_enabled, p.is_system, p.severity, p.rules, p.version, 
      p.created_at, p.updated_at,
      u.email AS created_by_email
     FROM app.security_policies p
     LEFT JOIN app.users u ON u.id = p.created_by
     ${whereClause}
     ORDER BY p.is_system DESC, p.category ASC, p.name ASC`,
    values
  );

  return rows;
}

async function getPolicyDetails(id) {
  const { rows } = await serviceQuery(`SELECT * FROM app.security_policies WHERE id = $1`, [id]);
  if (rows.length === 0) throw ApiError.notFound('Policy not found.');
  return rows[0];
}

async function createPolicy({ orgId, name, slug, category, description, severity, rules, actorId, ip = null }) {
  const finalSlug = slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const { rows } = await serviceQuery(
    `INSERT INTO app.security_policies (org_id, name, slug, category, description, severity, rules, is_enabled, is_system, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7, true, false, $8)
     RETURNING *`,
    [orgId || null, name, finalSlug, category, description || null, severity || 'medium', JSON.stringify(rules || {}), actorId]
  );

  await logAction({
    actorUserId: actorId,
    orgId,
    action: 'security.policy.created',
    targetType: 'security_policy',
    targetId: rows[0].id,
    metadata: { policyName: name, category, rules },
    ip,
  });

  return rows[0];
}

async function updatePolicy(id, { name, description, severity, rules, isEnabled, actorId, ip = null }) {
  const existing = await getPolicyDetails(id);

  const newName = name !== undefined ? name : existing.name;
  const newDesc = description !== undefined ? description : existing.description;
  const newSev = severity !== undefined ? severity : existing.severity;
  const newRules = rules !== undefined ? JSON.stringify(rules) : JSON.stringify(existing.rules);
  const newEnabled = isEnabled !== undefined ? isEnabled : existing.is_enabled;

  const { rows } = await serviceQuery(
    `UPDATE app.security_policies 
     SET name = $1, description = $2, severity = $3, rules = $4, is_enabled = $5, version = version + 1, updated_at = now()
     WHERE id = $6
     RETURNING *`,
    [newName, newDesc, newSev, newRules, newEnabled, id]
  );

  await logAction({
    actorUserId: actorId,
    orgId: existing.org_id,
    action: 'security.policy.updated',
    targetType: 'security_policy',
    targetId: id,
    metadata: { oldVersion: existing.version, newVersion: rows[0].version },
    ip,
  });

  return rows[0];
}

async function togglePolicy(id, isEnabled, actorId, ip = null) {
  const existing = await getPolicyDetails(id);
  const { rows } = await serviceQuery(
    `UPDATE app.security_policies 
     SET is_enabled = $1, updated_at = now() 
     WHERE id = $2 
     RETURNING *`,
    [isEnabled, id]
  );

  await logAction({
    actorUserId: actorId,
    orgId: existing.org_id,
    action: isEnabled ? 'security.policy.enabled' : 'security.policy.disabled',
    targetType: 'security_policy',
    targetId: id,
    metadata: { policyName: existing.name },
    ip,
  });

  return rows[0];
}

async function deletePolicy(id, actorId, ip = null) {
  const existing = await getPolicyDetails(id);
  if (existing.is_system) throw ApiError.badRequest('System baseline policies cannot be deleted.');

  await serviceQuery(`DELETE FROM app.security_policies WHERE id = $1`, [id]);

  await logAction({
    actorUserId: actorId,
    orgId: existing.org_id,
    action: 'security.policy.deleted',
    targetType: 'security_policy',
    targetId: id,
    metadata: { policyName: existing.name },
    ip,
  });

  return { success: true, message: 'Policy removed.' };
}

async function listPolicyViolations({ orgId = null, page = 1, limit = 50 }) {
  const { rows } = await serviceQuery(
    `SELECT 
      v.id, v.violation_type, v.severity, v.details, v.ip_address, v.resolved, v.created_at,
      p.name AS policy_name, p.category AS policy_category,
      u.email AS user_email
     FROM app.security_policy_violations v
     JOIN app.security_policies p ON p.id = v.policy_id
     LEFT JOIN app.users u ON u.id = v.user_id
     ${orgId ? 'WHERE v.org_id = $1' : ''}
     ORDER BY v.created_at DESC
     LIMIT $${orgId ? '2' : '1'}`,
    orgId ? [orgId, limit] : [limit]
  );
  return rows;
}

// -------------------------------------------------------------
// 4. DATA RESIDENCY & GDPR SERVICE
// -------------------------------------------------------------

const REGION_METADATA = {
  'us-east': {
    name: 'United States (East / N. Virginia)',
    code: 'us-east',
    storageLocation: 'AWS S3 (us-east-1, N. Virginia)',
    processingLocation: 'AWS EC2 / GPU Render Farm (us-east-1)',
    backupRegion: 'AWS S3 (us-west-2, Oregon)',
    jurisdiction: 'United States Federal / CCPA Compliant',
    badge: 'US-EAST-1',
  },
  'eu-central': {
    name: 'European Union (Frankfurt, Germany)',
    code: 'eu-central',
    storageLocation: 'AWS S3 (eu-central-1, Frankfurt)',
    processingLocation: 'AWS EC2 / GPU Nodes (eu-central-1)',
    backupRegion: 'AWS S3 (eu-west-1, Ireland)',
    jurisdiction: 'GDPR Article 44-50 EU Data Sovereign',
    badge: 'EU-CENTRAL-1',
  },
  'in-south': {
    name: 'India (Mumbai / Hyderabad)',
    code: 'in-south',
    storageLocation: 'AWS S3 (ap-south-1, Mumbai)',
    processingLocation: 'AWS EC2 Nodes (ap-south-1)',
    backupRegion: 'AWS S3 (ap-south-2, Hyderabad)',
    jurisdiction: 'Digital Personal Data Protection (DPDP) Act',
    badge: 'AP-SOUTH-1',
  },
  'ap-southeast': {
    name: 'Asia Pacific (Singapore)',
    code: 'ap-southeast',
    storageLocation: 'AWS S3 (ap-southeast-1, Singapore)',
    processingLocation: 'AWS EC2 Compute Cluster (ap-southeast-1)',
    backupRegion: 'AWS S3 (ap-southeast-2, Sydney)',
    jurisdiction: 'Personal Data Protection Act (PDPA)',
    badge: 'AP-SOUTHEAST-1',
  },
};

async function getDataResidency(orgId) {
  let { rows } = await serviceQuery(`SELECT * FROM app.data_residency_configs WHERE org_id = $1`, [orgId]);
  if (rows.length === 0) {
    // Auto-create default US configuration
    const defaultMeta = REGION_METADATA['us-east'];
    const inserted = await serviceQuery(
      `INSERT INTO app.data_residency_configs (org_id, region, storage_location, processing_location, backup_region, migration_status)
       VALUES ($1, $2, $3, $4, $5, 'active')
       RETURNING *`,
      [orgId, 'us-east', defaultMeta.storageLocation, defaultMeta.processingLocation, defaultMeta.backupRegion]
    );
    rows = inserted.rows;
  }

  const config = rows[0];
  const meta = REGION_METADATA[config.region] || REGION_METADATA['us-east'];

  // Summary counts for dashboard overview
  const [privacyReqRes, consentRes, retentionRes] = await Promise.all([
    serviceQuery(`SELECT count(*)::int AS count FROM app.privacy_requests WHERE org_id = $1`, [orgId]),
    serviceQuery(`SELECT count(*)::int AS count FROM app.consent_records WHERE org_id = $1 AND granted = true`, [orgId]),
    serviceQuery(`SELECT count(*)::int AS count FROM app.data_retention_policies WHERE org_id = $1 OR org_id IS NULL`, [orgId]),
  ]);

  return {
    ...config,
    regionDetails: meta,
    availableRegions: Object.values(REGION_METADATA),
    stats: {
      privacyRequestsTotal: privacyReqRes.rows[0]?.count || 0,
      activeConsentRecords: consentRes.rows[0]?.count || 0,
      retentionPoliciesActive: retentionRes.rows[0]?.count || 0,
    },
  };
}

async function updateDataResidency(orgId, { region, notes, actorId, ip = null }) {
  const meta = REGION_METADATA[region];
  if (!meta) throw ApiError.badRequest(`Unsupported region '${region}'.`);

  const { rows } = await serviceQuery(
    `INSERT INTO app.data_residency_configs (org_id, region, storage_location, processing_location, backup_region, migration_status, notes, updated_at)
     VALUES ($1, $2, $3, $4, $5, 'verified', $6, now())
     ON CONFLICT (org_id) DO UPDATE SET
       region = EXCLUDED.region,
       storage_location = EXCLUDED.storage_location,
       processing_location = EXCLUDED.processing_location,
       backup_region = EXCLUDED.backup_region,
       migration_status = 'verified',
       last_verified_at = now(),
       notes = EXCLUDED.notes,
       updated_at = now()
     RETURNING *`,
    [orgId, region, meta.storageLocation, meta.processingLocation, meta.backupRegion, notes || null]
  );

  await logAction({
    actorUserId: actorId,
    orgId,
    action: 'data.residency.updated',
    targetType: 'organization',
    targetId: orgId,
    metadata: { targetRegion: region, location: meta.storageLocation },
    ip,
  });

  return rows[0];
}

async function listPrivacyRequests({ orgId, status = 'all', requestType = 'all', page = 1, limit = 25 }) {
  const conditions = [];
  const values = [];

  if (orgId) {
    values.push(orgId);
    conditions.push(`pr.org_id = $${values.length}`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`pr.status = $${values.length}`);
  }

  if (requestType && requestType !== 'all') {
    values.push(requestType);
    conditions.push(`pr.request_type = $${values.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS total FROM app.privacy_requests pr ${whereClause}`,
    values
  );
  const total = countRes.rows[0]?.total || 0;

  const pageNum = Math.max(1, parseInt(page, 10));
  const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10)));
  const offset = (pageNum - 1) * limitNum;

  values.push(limitNum, offset);
  const query = `
    SELECT 
      pr.id, pr.org_id, pr.user_id, pr.request_type, pr.status, 
      pr.due_date, pr.rejection_reason, pr.export_file_url, pr.legal_hold_exempt,
      pr.created_at, pr.updated_at, pr.completed_at,
      u.email AS user_email, u.display_name AS user_name,
      rev.email AS reviewer_email
    FROM app.privacy_requests pr
    JOIN app.users u ON u.id = pr.user_id
    LEFT JOIN app.users rev ON rev.id = pr.reviewed_by
    ${whereClause}
    ORDER BY pr.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  return {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    requests: rows,
  };
}

async function createPrivacyRequest({ orgId, userId, requestType, actorId, ip = null }) {
  // GDPR Article 12(3) mandates 30 calendar days due date
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const { rows } = await serviceQuery(
    `INSERT INTO app.privacy_requests (org_id, user_id, request_type, status, due_date)
     VALUES ($1, $2, $3, 'submitted', $4)
     RETURNING *`,
    [orgId, userId, requestType, dueDate]
  );

  await logAction({
    actorUserId: actorId || userId,
    orgId,
    action: `gdpr.request.${requestType}`,
    targetType: 'privacy_request',
    targetId: rows[0].id,
    metadata: { requestType, dueDate: dueDate.toISOString() },
    ip,
  });

  return rows[0];
}

async function updatePrivacyRequestStatus(id, { status, rejectionReason, actorId, ip = null }) {
  const existingRes = await serviceQuery(`SELECT * FROM app.privacy_requests WHERE id = $1`, [id]);
  if (existingRes.rows.length === 0) throw ApiError.notFound('Privacy request not found.');
  const existing = existingRes.rows[0];

  let exportData = null;
  let completedAt = null;

  if (status === 'completed' || status === 'processing') {
    if (existing.request_type === 'access_export' || existing.request_type === 'portability') {
      exportData = await generatePersonalDataExport(existing.user_id);
    }
    if (status === 'completed') completedAt = new Date();
  }

  const { rows } = await serviceQuery(
    `UPDATE app.privacy_requests 
     SET status = $1, rejection_reason = $2, export_data = COALESCE($3, export_data),
         reviewed_by = $4, reviewed_at = now(), completed_at = COALESCE($5, completed_at), updated_at = now()
     WHERE id = $6
     RETURNING *`,
    [status, rejectionReason || null, exportData ? JSON.stringify(exportData) : null, actorId, completedAt, id]
  );

  await logAction({
    actorUserId: actorId,
    orgId: existing.org_id,
    action: `gdpr.request.status_${status}`,
    targetType: 'privacy_request',
    targetId: id,
    metadata: { previousStatus: existing.status, newStatus: status },
    ip,
  });

  return rows[0];
}

async function generatePersonalDataExport(userId) {
  const [userRes, credRes, orgsRes, projectsRes, auditRes] = await Promise.all([
    serviceQuery(`SELECT id, email, display_name, avatar_url, created_at, last_login_at FROM app.users WHERE id = $1`, [userId]),
    serviceQuery(`SELECT mfa_enabled, mfa_enrolled_at, password_updated_at FROM app.user_credentials WHERE user_id = $1`, [userId]),
    serviceQuery(
      `SELECT o.id, o.name, om.role, om.joined_at 
       FROM app.organization_members om 
       JOIN app.organizations o ON o.id = om.org_id 
       WHERE om.user_id = $1`,
      [userId]
    ),
    serviceQuery(
      `SELECT id, name, canvas_width, canvas_height, created_at, updated_at 
       FROM app.projects 
       WHERE owner_id = $1 
       LIMIT 100`,
      [userId]
    ),
    serviceQuery(
      `SELECT action, created_at, ip_address 
       FROM app.audit_logs 
       WHERE actor_user_id = $1 
       ORDER BY created_at DESC 
       LIMIT 50`,
      [userId]
    ),
  ]);

  return {
    exportVersion: '1.0-GDPR',
    generatedAt: new Date().toISOString(),
    profile: userRes.rows[0] || {},
    security: credRes.rows[0] || {},
    organizations: orgsRes.rows,
    createdProjects: projectsRes.rows,
    recentActivity: auditRes.rows,
  };
}

async function listConsentRecords(userId, orgId) {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.consent_records 
     WHERE user_id = $1 ${orgId ? 'AND org_id = $2' : ''} 
     ORDER BY created_at DESC`,
    orgId ? [userId, orgId] : [userId]
  );
  return rows;
}

async function recordConsent({ orgId, userId, purpose, granted, source = 'web_dashboard', ip = null, userAgent = null }) {
  const { rows } = await serviceQuery(
    `INSERT INTO app.consent_records (org_id, user_id, purpose, granted, consent_source, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [orgId, userId, purpose, granted, source, ip, userAgent]
  );
  return rows[0];
}

async function listDataRetentionPolicies(orgId = null) {
  const { rows } = await serviceQuery(
    `SELECT * FROM app.data_retention_policies 
     WHERE org_id = $1 OR org_id IS NULL 
     ORDER BY data_category ASC`,
    [orgId]
  );
  return rows;
}

async function updateDataRetentionPolicy(id, { retentionDays, actionAfterRetention, legalHoldActive, actorId, ip = null }) {
  const { rows } = await serviceQuery(
    `UPDATE app.data_retention_policies 
     SET retention_days = COALESCE($1, retention_days),
         action_after_retention = COALESCE($2, action_after_retention),
         legal_hold_active = COALESCE($3, legal_hold_active),
         updated_at = now()
     WHERE id = $4
     RETURNING *`,
    [retentionDays, actionAfterRetention, legalHoldActive, id]
  );

  if (rows.length === 0) throw ApiError.notFound('Retention policy not found.');

  await logAction({
    actorUserId: actorId,
    action: 'data.retention.policy_updated',
    targetType: 'retention_policy',
    targetId: id,
    metadata: { retentionDays, actionAfterRetention, legalHoldActive },
    ip,
  });

  return rows[0];
}

module.exports = {
  // Audit
  getAuditSummary,
  listAuditLogs,
  getAuditLog,
  exportAuditLogsCsv,
  // Sessions & MFA
  getSessionStats,
  listActiveSessions,
  revokeSession,
  revokeAllUserSessions,
  revokeAllOtherSessions,
  terminateSuspiciousSessions,
  mfaEnrollStart,
  mfaEnrollVerify,
  mfaDisable,
  mfaRegenerateRecoveryCodes,
  adminResetMfa,
  // Security Policies
  getPolicyStats,
  listPolicies,
  getPolicyDetails,
  createPolicy,
  updatePolicy,
  togglePolicy,
  deletePolicy,
  listPolicyViolations,
  // Data Residency & GDPR
  getDataResidency,
  updateDataResidency,
  listPrivacyRequests,
  createPrivacyRequest,
  updatePrivacyRequestStatus,
  generatePersonalDataExport,
  listConsentRecords,
  recordConsent,
  listDataRetentionPolicies,
  updateDataRetentionPolicy,
};
