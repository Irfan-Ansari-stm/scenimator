const crypto = require('crypto');
const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { hashPassword } = require('../../utils/password');
const { logAction } = require('../../utils/audit');
const { sanitizeUser } = require('../auth/auth.service');

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function parseUserAgent(uaString) {
  if (!uaString) return { device: 'Unknown', browser: 'Unknown', os: 'Unknown' };
  let os = 'Unknown';
  if (/windows/i.test(uaString)) os = 'Windows';
  else if (/macintosh|mac os x/i.test(uaString)) os = 'macOS';
  else if (/linux/i.test(uaString)) os = 'Linux';
  else if (/android/i.test(uaString)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(uaString)) os = 'iOS';

  let browser = 'Unknown';
  if (/edg/i.test(uaString)) browser = 'Edge';
  else if (/chrome/i.test(uaString)) browser = 'Chrome';
  else if (/firefox/i.test(uaString)) browser = 'Firefox';
  else if (/safari/i.test(uaString)) browser = 'Safari';

  let device = 'Desktop';
  if (/mobile|android|iphone/i.test(uaString)) device = 'Mobile';
  else if (/tablet|ipad/i.test(uaString)) device = 'Tablet';

  return { device, browser, os };
}

// ============================================================================
// 1. ALL USERS DIRECTORY
// ============================================================================

async function getUserStats() {
  const [counts, adminCount, recentCount, pendingInvCount] = await Promise.all([
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        count(*) FILTER (WHERE status = 'active' AND deleted_at IS NULL)::int AS active,
        count(*) FILTER (WHERE status = 'inactive' AND deleted_at IS NULL)::int AS inactive,
        count(*) FILTER (WHERE status = 'suspended' AND deleted_at IS NULL)::int AS suspended,
        count(*) FILTER (WHERE email_verified_at IS NOT NULL AND deleted_at IS NULL)::int AS verified,
        count(*) FILTER (WHERE email_verified_at IS NULL AND deleted_at IS NULL)::int AS unverified
      FROM app.users
      WHERE deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT count(DISTINCT u.id)::int AS c
      FROM app.users u
      LEFT JOIN app.user_roles ur ON ur.user_id = u.id
      LEFT JOIN app.roles r ON r.id = ur.role_id
      WHERE u.deleted_at IS NULL AND (u.is_platform_admin = true OR r.slug IN ('super_admin', 'admin'))
    `),
    serviceQuery(`
      SELECT count(*)::int AS c 
      FROM app.users 
      WHERE created_at >= now() - interval '7 days' AND deleted_at IS NULL
    `),
    serviceQuery(`
      SELECT count(*)::int AS c 
      FROM app.organization_invitations 
      WHERE status = 'pending' AND expires_at > now()
    `)
  ]);

  const base = counts.rows[0] || {};
  return {
    totalUsers: base.total || 0,
    activeUsers: base.active || 0,
    inactiveUsers: base.inactive || 0,
    suspendedUsers: base.suspended || 0,
    verifiedUsers: base.verified || 0,
    unverifiedUsers: base.unverified || 0,
    administrators: adminCount.rows[0].c || 0,
    recentlyRegistered: recentCount.rows[0].c || 0,
    pendingInvitations: pendingInvCount.rows[0].c || 0,
  };
}

async function listUsersDirectory({ search, role, status, verification, page = 1, limit = 20, sort = 'created_at', order = 'desc' }) {
  const conditions = ['u.deleted_at IS NULL'];
  const values = [];

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`u.status = $${values.length}`);
  }

  if (verification === 'verified') {
    conditions.push('u.email_verified_at IS NOT NULL');
  } else if (verification === 'unverified') {
    conditions.push('u.email_verified_at IS NULL');
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length})`);
  }

  if (role && role !== 'all') {
    values.push(role);
    conditions.push(`EXISTS (
      SELECT 1 FROM app.user_roles ur2
      JOIN app.roles r2 ON r2.id = ur2.role_id
      WHERE ur2.user_id = u.id AND (r2.slug = $${values.length} OR r2.id::text = $${values.length})
    )`);
  }

  const whereClause = conditions.join(' AND ');

  const countQuery = await serviceQuery(
    `SELECT count(*)::int AS count FROM app.users u WHERE ${whereClause}`,
    values
  );
  const total = countQuery.rows[0].count;

  const validSorts = {
    created_at: 'u.created_at',
    email: 'u.email',
    display_name: 'u.display_name',
    last_login_at: 'u.last_login_at',
    status: 'u.status'
  };
  const sortCol = validSorts[sort] || 'u.created_at';
  const sortOrder = order?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const query = `
    SELECT 
      u.id, u.email, u.display_name, u.avatar_url, u.status, u.is_active, 
      u.is_platform_admin, u.email_verified_at, u.last_login_at, u.created_at, u.updated_at,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', r.id, 'name', r.name, 'slug', r.slug, 'is_system', r.is_system)
        ) FILTER (WHERE r.id IS NOT NULL),
        '[]'
      ) AS roles,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', o.id, 'name', o.name, 'role', om.role)
        ) FILTER (WHERE o.id IS NOT NULL),
        '[]'
      ) AS organizations,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', w.id, 'name', w.name, 'role', wm.role)
        ) FILTER (WHERE w.id IS NOT NULL),
        '[]'
      ) AS workspaces,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', t.id, 'name', t.name, 'role', tm.role, 'departmentName', d.name)
        ) FILTER (WHERE t.id IS NOT NULL),
        '[]'
      ) AS teams,
      (SELECT count(*)::int FROM app.sessions s WHERE s.user_id = u.id AND s.revoked_at IS NULL AND s.expires_at > now()) AS active_sessions_count
    FROM app.users u
    LEFT JOIN app.user_roles ur ON ur.user_id = u.id
    LEFT JOIN app.roles r ON r.id = ur.role_id
    LEFT JOIN app.organization_members om ON om.user_id = u.id
    LEFT JOIN app.organizations o ON o.id = om.org_id
    LEFT JOIN app.workspace_members wm ON wm.user_id = u.id
    LEFT JOIN app.workspaces w ON w.id = wm.workspace_id
    LEFT JOIN app.team_members tm ON tm.user_id = u.id
    LEFT JOIN app.teams t ON t.id = tm.team_id
    LEFT JOIN app.departments d ON d.id = t.department_id
    WHERE ${whereClause}
    GROUP BY u.id
    ORDER BY ${sortCol} ${sortOrder}
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  return {
    total,
    page: Math.max(1, page),
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    users: rows.map((r) => ({
      ...sanitizeUser(r),
      status: r.status || (r.is_active ? 'active' : 'inactive'),
      isActive: r.is_active,
      isPlatformAdmin: r.is_platform_admin,
      lastLoginAt: r.last_login_at,
      updatedAt: r.updated_at,
      roles: r.roles || [],
      organizations: r.organizations || [],
      workspaces: r.workspaces || [],
      teams: r.teams || [],
      activeSessionsCount: r.active_sessions_count || 0
    })),
  };
}

async function getUserDetails(id) {
  const { rows } = await serviceQuery(
    `SELECT 
      u.id, u.email, u.display_name, u.avatar_url, u.status, u.is_active, 
      u.is_platform_admin, u.email_verified_at, u.last_login_at, u.created_at, u.updated_at,
      c.mfa_enabled, c.mfa_enrolled_at, c.failed_login_count, c.must_change_password, c.password_updated_at,
      COALESCE(
        json_agg(
          DISTINCT jsonb_build_object('id', r.id, 'name', r.name, 'slug', r.slug, 'is_system', r.is_system)
        ) FILTER (WHERE r.id IS NOT NULL),
        '[]'
      ) AS roles
    FROM app.users u
    LEFT JOIN app.user_credentials c ON c.user_id = u.id
    LEFT JOIN app.user_roles ur ON ur.user_id = u.id
    LEFT JOIN app.roles r ON r.id = ur.role_id
    WHERE u.id = $1 AND u.deleted_at IS NULL
    GROUP BY u.id, c.mfa_enabled, c.mfa_enrolled_at, c.failed_login_count, c.must_change_password, c.password_updated_at`,
    [id]
  );

  if (rows.length === 0) throw ApiError.notFound('User not found.');
  const user = rows[0];

  // Distinct permissions
  const roleIds = (user.roles || []).map((r) => r.id);
  let permissions = [];
  if (roleIds.length > 0) {
    const permRes = await serviceQuery(
      `SELECT DISTINCT p.id, p.name, p.slug, p.resource, p.action, p.description
       FROM app.role_permissions rp
       JOIN app.permissions p ON p.id = rp.permission_id
       WHERE rp.role_id = ANY($1::uuid[])
       ORDER BY p.resource, p.action`,
      [roleIds]
    );
    permissions = permRes.rows;
  }

  // Memberships
  const [orgsRes, wsRes, teamsRes, sessionsRes, auditRes, suspensionRes] = await Promise.all([
    serviceQuery(
      `SELECT o.id, o.name, o.slug, om.role, om.created_at
       FROM app.organization_members om
       JOIN app.organizations o ON o.id = om.org_id
       WHERE om.user_id = $1`,
      [id]
    ),
    serviceQuery(
      `SELECT w.id, w.name, w.slug, w.org_id, wm.role, wm.status, wm.created_at
       FROM app.workspace_members wm
       JOIN app.workspaces w ON w.id = wm.workspace_id
       WHERE wm.user_id = $1`,
      [id]
    ),
    serviceQuery(
      `SELECT t.id, t.name, d.name AS department_name, tm.role, tm.created_at
       FROM app.team_members tm
       JOIN app.teams t ON t.id = tm.team_id
       LEFT JOIN app.departments d ON d.id = t.department_id
       WHERE tm.user_id = $1`,
      [id]
    ),
    serviceQuery(
      `SELECT id, user_agent, ip_address, created_at, last_used_at, expires_at, revoked_at
       FROM app.sessions
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [id]
    ),
    serviceQuery(
      `SELECT id, action, target_type, target_id, metadata AS details, created_at
       FROM app.audit_logs
       WHERE actor_user_id = $1 OR target_id = $1
       ORDER BY created_at DESC
       LIMIT 10`,
      [id]
    ),
    serviceQuery(
      `SELECT s.*, u.display_name AS suspended_by_name
       FROM app.account_suspensions s
       LEFT JOIN app.users u ON u.id = s.suspended_by
       WHERE s.user_id = $1 AND s.is_active = true
       ORDER BY s.created_at DESC
       LIMIT 1`,
      [id]
    )
  ]);

  return {
    ...sanitizeUser(user),
    status: user.status || (user.is_active ? 'active' : 'inactive'),
    isActive: user.is_active,
    isPlatformAdmin: user.is_platform_admin,
    lastLoginAt: user.last_login_at,
    updatedAt: user.updated_at,
    mfaEnabled: Boolean(user.mfa_enabled),
    mfaEnrolledAt: user.mfa_enrolled_at,
    failedLoginCount: user.failed_login_count || 0,
    mustChangePassword: Boolean(user.must_change_password),
    passwordUpdatedAt: user.password_updated_at,
    roles: user.roles || [],
    permissions,
    organizations: orgsRes.rows,
    workspaces: wsRes.rows,
    teams: teamsRes.rows,
    activeSuspension: suspensionRes.rows[0] || null,
    recentSessions: sessionsRes.rows.map((s) => ({
      ...s,
      ...parseUserAgent(s.user_agent),
      isActive: !s.revoked_at && new Date(s.expires_at) > new Date()
    })),
    recentAuditLogs: auditRes.rows
  };
}

async function createUserFull(data, actorId) {
  const { email, password, displayName, roleIds = [], orgId, workspaceId, departmentId, teamId, isActive = true } = data;

  return withTransaction({ service: true }, async (client) => {
    const existing = await client.query('SELECT id FROM app.users WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict('A user with this email address already exists.');
    }

    const userRes = await client.query(
      `INSERT INTO app.users (email, display_name, is_active, status, email_verified_at)
       VALUES ($1, $2, $3, $4, now())
       RETURNING *`,
      [email, displayName, isActive, isActive ? 'active' : 'inactive']
    );
    const user = userRes.rows[0];

    const hash = await hashPassword(password);
    await client.query(
      `INSERT INTO app.user_credentials (user_id, password_hash)
       VALUES ($1, $2)`,
      [user.id, hash]
    );

    // Assign roles (default to 'user' if none provided)
    let assignedRoleIds = roleIds;
    if (assignedRoleIds.length === 0) {
      const defaultRole = await client.query("SELECT id FROM app.roles WHERE slug = 'user'");
      if (defaultRole.rows.length > 0) {
        assignedRoleIds = [defaultRole.rows[0].id];
      }
    }

    for (const rid of assignedRoleIds) {
      await client.query(
        `INSERT INTO app.user_roles (user_id, role_id, assigned_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [user.id, rid, actorId || null]
      );
    }

    // Assign to organization if specified
    if (orgId) {
      await client.query(
        `INSERT INTO app.organization_members (org_id, user_id, role)
         VALUES ($1, $2, 'editor')
         ON CONFLICT (org_id, user_id) DO NOTHING`,
        [orgId, user.id]
      );

      // Assign to workspace if specified
      if (workspaceId) {
        await client.query(
          `INSERT INTO app.workspace_members (workspace_id, user_id, role, status)
           VALUES ($1, $2, 'editor', 'active')
           ON CONFLICT (workspace_id, user_id) DO NOTHING`,
          [workspaceId, user.id]
        );
      }

      // Assign to team if specified
      if (teamId) {
        await client.query(
          `INSERT INTO app.team_members (team_id, user_id, role)
           VALUES ($1, $2, 'member')
           ON CONFLICT (team_id, user_id) DO NOTHING`,
          [teamId, user.id]
        );
      }
    }

    await logAction({
      actorUserId: actorId || null,
      actorIsAdmin: true,
      action: 'user.created',
      targetType: 'user',
      targetId: user.id,
      metadata: { email, displayName, orgId, workspaceId, teamId, roles: assignedRoleIds },
    });

    return getUserDetails(user.id);
  });
}

async function updateUserProfile(id, data, actorId) {
  const fields = [];
  const values = [];

  if (data.displayName !== undefined) {
    values.push(data.displayName);
    fields.push(`display_name = $${values.length}`);
  }
  if (data.avatarUrl !== undefined) {
    values.push(data.avatarUrl);
    fields.push(`avatar_url = $${values.length}`);
  }
  if (data.email !== undefined) {
    values.push(data.email);
    fields.push(`email = $${values.length}`);
  }

  if (fields.length === 0) throw ApiError.badRequest('No fields provided to update.');

  values.push(id);
  const { rows } = await serviceQuery(
    `UPDATE app.users SET ${fields.join(', ')}, updated_at = now()
     WHERE id = $${values.length} AND deleted_at IS NULL
     RETURNING *`,
    values
  );

  if (rows.length === 0) throw ApiError.notFound('User not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.updated',
    targetType: 'user',
    targetId: id,
    metadata: data,
  });

  return getUserDetails(id);
}

async function updateUserStatusFull(id, newStatus, actorId, { reason, adminNotes, expiresAt } = {}) {
  if (id === actorId && ['inactive', 'suspended', 'deactivated'].includes(newStatus)) {
    throw ApiError.badRequest('You cannot deactivate or suspend your own account.');
  }

  return withTransaction({ service: true }, async (client) => {
    const userRes = await client.query('SELECT id, status, is_active FROM app.users WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');

    const isActive = newStatus === 'active';

    await client.query(
      `UPDATE app.users SET status = $1, is_active = $2, updated_at = now() WHERE id = $3`,
      [newStatus, isActive, id]
    );

    if (newStatus === 'suspended') {
      // Record suspension in app.account_suspensions
      await client.query(
        `INSERT INTO app.account_suspensions (user_id, suspended_by, reason, admin_notes, expires_at, is_active)
         VALUES ($1, $2, $3, $4, $5, true)`,
        [id, actorId, reason || 'Account suspended by administrator', adminNotes || null, expiresAt || null]
      );

      // Invalidate all active sessions immediately
      await client.query(
        `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [id]
      );
    } else if (newStatus === 'active') {
      // Mark active suspensions as resolved
      await client.query(
        `UPDATE app.account_suspensions 
         SET is_active = false, restored_at = now(), restored_by = $1, restoration_notes = $2, updated_at = now()
         WHERE user_id = $3 AND is_active = true`,
        [actorId, adminNotes || 'Restored by administrator', id]
      );
    } else if (!isActive) {
      // Revoke sessions on deactivate
      await client.query(
        `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
        [id]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: `user.${newStatus}`,
      targetType: 'user',
      targetId: id,
      metadata: { newStatus, reason, adminNotes },
    });

    return getUserDetails(id);
  });
}

async function assignUserMembership(id, { orgId, workspaceId, departmentId, teamId, role = 'editor' }, actorId) {
  return withTransaction({ service: true }, async (client) => {
    if (orgId) {
      await client.query(
        `INSERT INTO app.organization_members (org_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
        [orgId, id, role]
      );
    }

    if (workspaceId) {
      await client.query(
        `INSERT INTO app.workspace_members (workspace_id, user_id, role, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (workspace_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active'`,
        [workspaceId, id, role]
      );
    }

    if (teamId) {
      await client.query(
        `INSERT INTO app.team_members (team_id, user_id, role)
         VALUES ($1, $2, 'member')
         ON CONFLICT (team_id, user_id) DO NOTHING`,
        [teamId, id]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'user.membership_assigned',
      targetType: 'user',
      targetId: id,
      metadata: { orgId, workspaceId, teamId, role },
    });

    return getUserDetails(id);
  });
}

async function bulkUpdateUsers({ userIds, action, roleIds, reason }, actorId) {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw ApiError.badRequest('Please provide an array of user IDs.');
  }

  // Prevent modifying actor's own account in bulk suspension/deletion
  const targetIds = userIds.filter((uid) => uid !== actorId);
  if (targetIds.length === 0) {
    throw ApiError.badRequest('No valid target users selected.');
  }

  const results = { modified: 0, errors: [] };

  for (const uid of targetIds) {
    try {
      if (action === 'activate') {
        await updateUserStatusFull(uid, 'active', actorId);
      } else if (action === 'deactivate') {
        await updateUserStatusFull(uid, 'inactive', actorId);
      } else if (action === 'suspend') {
        await updateUserStatusFull(uid, 'suspended', actorId, { reason });
      } else if (action === 'delete') {
        await deleteUser(uid, actorId);
      } else if (action === 'assign_roles' && roleIds) {
        await setUserRoles(uid, roleIds, actorId);
      }
      results.modified++;
    } catch (err) {
      results.errors.push({ userId: uid, error: err.message });
    }
  }

  return results;
}

// ============================================================================
// 2. ACTIVE USER SESSIONS
// ============================================================================

async function getSessionStats() {
  const [counts] = await Promise.all([
    serviceQuery(`
      SELECT 
        count(*) FILTER (WHERE revoked_at IS NULL AND expires_at > now())::int AS active,
        count(DISTINCT user_id) FILTER (WHERE revoked_at IS NULL AND expires_at > now())::int AS unique_users,
        count(*) FILTER (WHERE created_at >= now() - interval '24 hours')::int AS recent_24h,
        count(*) FILTER (WHERE revoked_at IS NULL AND expires_at <= now() + interval '24 hours' AND expires_at > now())::int AS expiring_soon,
        count(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked
      FROM app.sessions
    `)
  ]);

  const row = counts.rows[0] || {};
  return {
    totalActive: row.active || 0,
    uniqueActiveUsers: row.unique_users || 0,
    recentlyCreated: row.recent_24h || 0,
    expiringSoon: row.expiring_soon || 0,
    revokedSessions: row.revoked || 0,
  };
}

async function listSessions({ search, status = 'active', page = 1, limit = 25 }) {
  const conditions = [];
  const values = [];

  if (status === 'active') {
    conditions.push('s.revoked_at IS NULL AND s.expires_at > now()');
  } else if (status === 'revoked') {
    conditions.push('s.revoked_at IS NOT NULL');
  } else if (status === 'expired') {
    conditions.push('s.revoked_at IS NULL AND s.expires_at <= now()');
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length} OR s.ip_address::text ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS c 
     FROM app.sessions s 
     JOIN app.users u ON u.id = s.user_id 
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0].c;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(
    `SELECT 
      s.id, s.user_id, s.user_agent, s.ip_address, s.created_at, s.last_used_at, s.expires_at, s.revoked_at,
      u.email, u.display_name, u.avatar_url, u.status AS user_status
     FROM app.sessions s
     JOIN app.users u ON u.id = s.user_id
     ${whereClause}
     ORDER BY s.last_used_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return {
    total,
    page: Math.max(1, page),
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    sessions: rows.map((s) => {
      const parsed = parseUserAgent(s.user_agent);
      const isLive = !s.revoked_at && new Date(s.expires_at) > new Date();
      return {
        id: s.id,
        safeSessionRef: `sess_${s.id.slice(0, 8)}`,
        userId: s.user_id,
        userEmail: s.email,
        userName: s.display_name,
        userAvatar: s.avatar_url,
        userStatus: s.user_status,
        deviceType: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        ipAddress: s.ip_address ? String(s.ip_address) : '127.0.0.1',
        createdAt: s.created_at,
        lastUsedAt: s.last_used_at,
        expiresAt: s.expires_at,
        revokedAt: s.revoked_at,
        status: s.revoked_at ? 'revoked' : new Date(s.expires_at) <= new Date() ? 'expired' : 'active',
        isActive: isLive
      };
    })
  };
}

async function revokeSession(sessionId, actorId) {
  const { rows } = await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now()
     WHERE id = $1 AND revoked_at IS NULL
     RETURNING id, user_id`,
    [sessionId]
  );
  if (rows.length === 0) throw ApiError.notFound('Session not found or already revoked.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'session.revoked',
    targetType: 'session',
    targetId: sessionId,
    metadata: { userId: rows[0].user_id },
  });

  return { success: true, message: 'Session revoked successfully.' };
}

async function revokeAllUserSessions(userId, actorId) {
  const { rowCount } = await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.sessions_revoked_all',
    targetType: 'user',
    targetId: userId,
    metadata: { revokedCount: rowCount },
  });

  return { success: true, count: rowCount, message: `Revoked ${rowCount} active sessions for user.` };
}

async function bulkRevokeSessions(sessionIds, actorId) {
  if (!Array.isArray(sessionIds) || sessionIds.length === 0) {
    throw ApiError.badRequest('Session IDs array required.');
  }

  const { rowCount } = await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now()
     WHERE id = ANY($1::uuid[]) AND revoked_at IS NULL`,
    [sessionIds]
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'sessions.bulk_revoked',
    targetType: 'session',
    metadata: { count: rowCount, sessionIds },
  });

  return { success: true, revokedCount: rowCount };
}

// ============================================================================
// 3. INVITATIONS & ONBOARDING
// ============================================================================

async function getInvitationStats() {
  const { rows } = await serviceQuery(`
    SELECT 
      count(*)::int AS total,
      count(*) FILTER (WHERE status = 'pending' AND expires_at > now())::int AS pending,
      count(*) FILTER (WHERE status = 'accepted')::int AS accepted,
      count(*) FILTER (WHERE status = 'pending' AND expires_at <= now())::int AS expired,
      count(*) FILTER (WHERE status = 'revoked')::int AS revoked
    FROM app.organization_invitations
  `);

  const r = rows[0] || {};
  return {
    totalInvitations: r.total || 0,
    pendingInvitations: r.pending || 0,
    acceptedInvitations: r.accepted || 0,
    expiredInvitations: r.expired || 0,
    revokedInvitations: r.revoked || 0,
  };
}

async function listInvitations({ search, status = 'all', orgId, page = 1, limit = 25 }) {
  const conditions = [];
  const values = [];

  if (orgId) {
    values.push(orgId);
    conditions.push(`i.org_id = $${values.length}`);
  }

  if (status === 'pending') {
    conditions.push("i.status = 'pending' AND i.expires_at > now()");
  } else if (status === 'accepted') {
    conditions.push("i.status = 'accepted'");
  } else if (status === 'expired') {
    conditions.push("i.status = 'pending' AND i.expires_at <= now()");
  } else if (status === 'revoked') {
    conditions.push("i.status = 'revoked'");
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(i.email ILIKE $${values.length} OR o.name ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS c 
     FROM app.organization_invitations i 
     LEFT JOIN app.organizations o ON o.id = i.org_id 
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0].c;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(
    `SELECT 
      i.id, i.org_id, i.workspace_id, i.email, i.role, i.status, i.expires_at, i.created_at, i.welcome_message,
      o.name AS organization_name,
      w.name AS workspace_name,
      d.name AS department_name,
      t.name AS team_name,
      u.display_name AS invited_by_name,
      u.email AS invited_by_email
     FROM app.organization_invitations i
     LEFT JOIN app.organizations o ON o.id = i.org_id
     LEFT JOIN app.workspaces w ON w.id = i.workspace_id
     LEFT JOIN app.departments d ON d.id = i.department_id
     LEFT JOIN app.teams t ON t.id = i.team_id
     LEFT JOIN app.users u ON u.id = i.invited_by
     ${whereClause}
     ORDER BY i.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return {
    total,
    page: Math.max(1, page),
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    invitations: rows.map((r) => ({
      id: r.id,
      email: r.email,
      role: r.role,
      status: r.status === 'pending' && new Date(r.expires_at) <= new Date() ? 'expired' : r.status,
      orgId: r.org_id,
      organizationName: r.organization_name,
      workspaceId: r.workspace_id,
      workspaceName: r.workspace_name,
      departmentName: r.department_name,
      teamName: r.team_name,
      invitedByName: r.invited_by_name,
      invitedByEmail: r.invited_by_email,
      welcomeMessage: r.welcome_message,
      expiresAt: r.expires_at,
      createdAt: r.created_at
    }))
  };
}

async function createInvitationFull({ emails, orgId, workspaceId, role = 'editor', departmentId, teamId, expiresDays = 7, welcomeMessage }, actorId) {
  if (!emails || (Array.isArray(emails) && emails.length === 0)) {
    throw ApiError.badRequest('At least one email is required.');
  }

  const emailList = Array.isArray(emails) ? emails : [emails];
  const results = [];

  for (const rawEmail of emailList) {
    const email = rawEmail.trim().toLowerCase();
    if (!email) continue;

    const rawToken = `inv_${crypto.randomBytes(24).toString('hex')}`;
    const tokenHash = sha256(rawToken);

    const { rows } = await serviceQuery(
      `INSERT INTO app.organization_invitations 
        (org_id, workspace_id, department_id, team_id, email, role, token_hash, invited_by, status, expires_at, welcome_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', now() + ($9 || ' days')::interval, $10)
       RETURNING id, org_id, email, role, status, expires_at, created_at`,
      [orgId || null, workspaceId || null, departmentId || null, teamId || null, email, role, tokenHash, actorId, String(expiresDays), welcomeMessage || null]
    );

    const inv = rows[0];
    results.push({
      ...inv,
      rawToken,
      inviteUrl: `/signup?invitation=${rawToken}`
    });

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'invitation.created',
      targetType: 'invitation',
      targetId: inv.id,
      metadata: { email, orgId, workspaceId, role },
    });
  }

  return { success: true, count: results.length, invitations: results };
}

async function resendInvitation(id, actorId) {
  const rawToken = `inv_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = sha256(rawToken);

  const { rows } = await serviceQuery(
    `UPDATE app.organization_invitations
     SET token_hash = $1, expires_at = now() + interval '7 days', status = 'pending', updated_at = now()
     WHERE id = $2
     RETURNING id, email, expires_at`,
    [tokenHash, id]
  );
  if (rows.length === 0) throw ApiError.notFound('Invitation not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'invitation.resent',
    targetType: 'invitation',
    targetId: id,
    metadata: { email: rows[0].email },
  });

  return {
    success: true,
    invitation: rows[0],
    rawToken,
    inviteUrl: `/signup?invitation=${rawToken}`
  };
}

async function revokeInvitation(id, actorId) {
  const { rows } = await serviceQuery(
    `UPDATE app.organization_invitations
     SET status = 'revoked', updated_at = now()
     WHERE id = $1 AND status = 'pending'
     RETURNING id, email`,
    [id]
  );
  if (rows.length === 0) throw ApiError.notFound('Invitation not found or already processed.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'invitation.revoked',
    targetType: 'invitation',
    targetId: id,
    metadata: { email: rows[0].email },
  });

  return { success: true, message: 'Invitation revoked successfully.' };
}

async function getInvitationByToken(rawToken) {
  const tokenHash = sha256(rawToken);
  const { rows } = await serviceQuery(
    `SELECT i.id, i.org_id, i.workspace_id, i.email, i.role, i.status, i.expires_at, i.welcome_message,
            o.name AS organization_name,
            w.name AS workspace_name
     FROM app.organization_invitations i
     LEFT JOIN app.organizations o ON o.id = i.org_id
     LEFT JOIN app.workspaces w ON w.id = i.workspace_id
     WHERE i.token_hash = $1 AND i.status = 'pending' AND i.expires_at > now()`,
    [tokenHash]
  );
  if (rows.length === 0) throw ApiError.notFound('Invalid or expired invitation token.');
  return rows[0];
}

async function acceptInvitation({ token, password, displayName }) {
  const tokenHash = sha256(token);
  return withTransaction({ service: true }, async (client) => {
    const invRes = await client.query(
      `SELECT * FROM app.organization_invitations 
       WHERE token_hash = $1 AND status = 'pending' AND expires_at > now()`,
      [tokenHash]
    );
    if (invRes.rows.length === 0) {
      throw ApiError.badRequest('Invalid or expired invitation link.');
    }
    const inv = invRes.rows[0];

    // Find or create user
    let user;
    const existing = await client.query('SELECT * FROM app.users WHERE email = $1', [inv.email]);
    if (existing.rows.length > 0) {
      user = existing.rows[0];
    } else {
      if (!password) throw ApiError.badRequest('Password is required for new accounts.');
      const userRes = await client.query(
        `INSERT INTO app.users (email, display_name, is_active, status, email_verified_at)
         VALUES ($1, $2, true, 'active', now())
         RETURNING *`,
        [inv.email, displayName || inv.email.split('@')[0]]
      );
      user = userRes.rows[0];

      const hash = await hashPassword(password);
      await client.query(
        `INSERT INTO app.user_credentials (user_id, password_hash) VALUES ($1, $2)`,
        [user.id, hash]
      );

      // Default user role
      const roleRes = await client.query("SELECT id FROM app.roles WHERE slug = 'user'");
      if (roleRes.rows.length > 0) {
        await client.query(
          `INSERT INTO app.user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [user.id, roleRes.rows[0].id]
        );
      }
    }

    // Add memberships
    if (inv.org_id) {
      await client.query(
        `INSERT INTO app.organization_members (org_id, user_id, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (org_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
        [inv.org_id, user.id, inv.role || 'editor']
      );
    }
    if (inv.workspace_id) {
      await client.query(
        `INSERT INTO app.workspace_members (workspace_id, user_id, role, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (workspace_id, user_id) DO NOTHING`,
        [inv.workspace_id, user.id, inv.role || 'editor']
      );
    }
    if (inv.team_id) {
      await client.query(
        `INSERT INTO app.team_members (team_id, user_id, role)
         VALUES ($1, $2, 'member')
         ON CONFLICT (team_id, user_id) DO NOTHING`,
        [inv.team_id, user.id]
      );
    }

    // Mark invitation accepted
    await client.query(
      `UPDATE app.organization_invitations SET status = 'accepted', updated_at = now() WHERE id = $1`,
      [inv.id]
    );

    await logAction({
      actorUserId: user.id,
      action: 'invitation.accepted',
      targetType: 'invitation',
      targetId: inv.id,
      metadata: { email: inv.email, orgId: inv.org_id },
    });

    return { success: true, message: 'Invitation accepted and account onboarding complete.' };
  });
}

// ============================================================================
// 4. SUSPENDED ACCOUNTS
// ============================================================================

async function getSuspendedStats() {
  const { rows } = await serviceQuery(`
    SELECT 
      count(*)::int AS total_suspended,
      count(*) FILTER (WHERE s.created_at >= now() - interval '30 days')::int AS recent_30d,
      count(*) FILTER (WHERE s.expires_at IS NOT NULL)::int AS temporary_suspensions,
      count(*) FILTER (WHERE s.expires_at IS NULL)::int AS permanent_suspensions
    FROM app.account_suspensions s
    WHERE s.is_active = true
  `);

  return rows[0] || {
    total_suspended: 0,
    recent_30d: 0,
    temporary_suspensions: 0,
    permanent_suspensions: 0,
  };
}

async function listSuspendedUsers({ search, page = 1, limit = 20 }) {
  const conditions = ["u.deleted_at IS NULL AND (u.status = 'suspended' OR s.is_active = true)"];
  const values = [];

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(u.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length} OR s.reason ILIKE $${values.length})`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await serviceQuery(
    `SELECT count(DISTINCT u.id)::int AS c
     FROM app.users u
     LEFT JOIN app.account_suspensions s ON s.user_id = u.id AND s.is_active = true
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0].c;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(
    `SELECT 
      u.id, u.email, u.display_name, u.avatar_url, u.status, u.created_at, u.last_login_at,
      s.id AS suspension_id, s.reason, s.admin_notes, s.expires_at AS suspension_expires_at, s.created_at AS suspended_at,
      admin_user.display_name AS suspended_by_name,
      COALESCE(
        json_agg(DISTINCT jsonb_build_object('name', r.name, 'slug', r.slug)) FILTER (WHERE r.name IS NOT NULL),
        '[]'
      ) AS roles
     FROM app.users u
     LEFT JOIN app.account_suspensions s ON s.user_id = u.id AND s.is_active = true
     LEFT JOIN app.users admin_user ON admin_user.id = s.suspended_by
     LEFT JOIN app.user_roles ur ON ur.user_id = u.id
     LEFT JOIN app.roles r ON r.id = ur.role_id
     ${whereClause}
     GROUP BY u.id, s.id, s.reason, s.admin_notes, s.expires_at, s.created_at, admin_user.display_name
     ORDER BY s.created_at DESC NULLS LAST
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return {
    total,
    page: Math.max(1, page),
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    users: rows.map((r) => ({
      id: r.id,
      email: r.email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      status: r.status,
      createdAt: r.created_at,
      lastLoginAt: r.last_login_at,
      roles: r.roles || [],
      suspension: r.suspension_id ? {
        id: r.suspension_id,
        reason: r.reason,
        adminNotes: r.admin_notes,
        suspendedByName: r.suspended_by_name || 'System Administrator',
        suspendedAt: r.suspended_at,
        expiresAt: r.suspension_expires_at,
        isPermanent: !r.suspension_expires_at
      } : null
    }))
  };
}

async function getUserSuspensionHistory(userId) {
  const { rows } = await serviceQuery(
    `SELECT s.*, 
            admin_u.display_name AS suspended_by_name,
            restore_u.display_name AS restored_by_name
     FROM app.account_suspensions s
     LEFT JOIN app.users admin_u ON admin_u.id = s.suspended_by
     LEFT JOIN app.users restore_u ON restore_u.id = s.restored_by
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC`,
    [userId]
  );
  return rows;
}

// ============================================================================
// 5. PASSWORD & SECURITY RESETS
// ============================================================================

async function getSecurityStats() {
  const [resetCounts, mfaCounts, recentPasswordEvents] = await Promise.all([
    serviceQuery(`
      SELECT 
        count(*)::int AS total,
        count(*) FILTER (WHERE status = 'pending' AND expires_at > now())::int AS pending,
        count(*) FILTER (WHERE status = 'completed')::int AS completed,
        count(*) FILTER (WHERE status = 'pending' AND expires_at <= now())::int AS expired,
        count(*) FILTER (WHERE status = 'revoked')::int AS revoked
      FROM app.password_reset_requests
    `),
    serviceQuery(`
      SELECT count(*)::int AS mfa_users
      FROM app.user_credentials
      WHERE mfa_enabled = true
    `),
    serviceQuery(`
      SELECT count(*)::int AS c 
      FROM app.audit_logs 
      WHERE action IN ('auth.password_changed', 'user.password_reset_completed') 
        AND created_at >= now() - interval '7 days'
    `)
  ]);

  const r = resetCounts.rows[0] || {};
  return {
    totalResetRequests: r.total || 0,
    pendingResets: r.pending || 0,
    completedResets: r.completed || 0,
    expiredResetTokens: r.expired || 0,
    revokedResetTokens: r.revoked || 0,
    mfaEnrolledUsers: mfaCounts.rows[0].mfa_users || 0,
    recentPasswordChanges: recentPasswordEvents.rows[0].c || 0,
  };
}

async function listPasswordResetRequests({ search, status = 'all', page = 1, limit = 25 }) {
  const conditions = [];
  const values = [];

  if (status === 'pending') {
    conditions.push("p.status = 'pending' AND p.expires_at > now()");
  } else if (status === 'completed') {
    conditions.push("p.status = 'completed'");
  } else if (status === 'expired') {
    conditions.push("p.status = 'pending' AND p.expires_at <= now()");
  } else if (status === 'revoked') {
    conditions.push("p.status = 'revoked'");
  }

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`(p.email ILIKE $${values.length} OR u.display_name ILIKE $${values.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(
    `SELECT count(*)::int AS c 
     FROM app.password_reset_requests p 
     LEFT JOIN app.users u ON u.id = p.user_id 
     ${whereClause}`,
    values
  );
  const total = countRes.rows[0].c;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(
    `SELECT 
      p.id, p.user_id, p.email, p.status, p.expires_at, p.completed_at, p.created_at, p.ip_address,
      u.display_name AS user_name,
      admin_u.display_name AS requested_by_name
     FROM app.password_reset_requests p
     LEFT JOIN app.users u ON u.id = p.user_id
     LEFT JOIN app.users admin_u ON admin_u.id = p.requested_by
     ${whereClause}
     ORDER BY p.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );

  return {
    total,
    page: Math.max(1, page),
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    requests: rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      email: r.email,
      requestedByName: r.requested_by_name || 'Self Request',
      status: r.status === 'pending' && new Date(r.expires_at) <= new Date() ? 'expired' : r.status,
      expiresAt: r.expires_at,
      completedAt: r.completed_at,
      createdAt: r.created_at,
      ipAddress: r.ip_address ? String(r.ip_address) : '127.0.0.1'
    }))
  };
}

async function initiatePasswordResetFull(userId, actorId) {
  const userRes = await serviceQuery('SELECT id, email, display_name FROM app.users WHERE id = $1 AND deleted_at IS NULL', [userId]);
  if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');
  const user = userRes.rows[0];

  const rawToken = `pwr_${crypto.randomBytes(24).toString('hex')}`;
  const tokenHash = sha256(rawToken);

  const { rows } = await serviceQuery(
    `INSERT INTO app.password_reset_requests 
      (user_id, requested_by, email, token_hash, status, expires_at)
     VALUES ($1, $2, $3, $4, 'pending', now() + interval '2 hours')
     RETURNING id, user_id, email, status, expires_at, created_at`,
    [user.id, actorId, user.email, tokenHash]
  );

  // Sync to verification_tokens for auth.routes.js reset-password compatibility
  await serviceQuery(
    `INSERT INTO app.verification_tokens (user_id, purpose, token_hash, expires_at)
     VALUES ($1, 'password_reset', decode($2, 'hex'), now() + interval '2 hours')`,
    [user.id, tokenHash]
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.password_reset_initiated',
    targetType: 'user',
    targetId: user.id,
    metadata: { email: user.email },
  });

  return {
    success: true,
    message: `Password reset link created for ${user.email}`,
    resetUrl: `/reset-password?token=${rawToken}`,
    rawToken,
    expiresAt: rows[0].expires_at
  };
}

async function revokeResetToken(requestId, actorId) {
  const { rows } = await serviceQuery(
    `UPDATE app.password_reset_requests
     SET status = 'revoked'
     WHERE id = $1 AND status = 'pending'
     RETURNING id, user_id`,
    [requestId]
  );
  if (rows.length === 0) throw ApiError.notFound('Reset request not found or already completed/revoked.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.password_reset_revoked',
    targetType: 'password_reset_request',
    targetId: requestId,
    metadata: { userId: rows[0].user_id },
  });

  return { success: true, message: 'Reset token revoked successfully.' };
}

async function forcePasswordChange(userId, mustChange, actorId) {
  const { rowCount } = await serviceQuery(
    `UPDATE app.user_credentials 
     SET must_change_password = $1, updated_at = now()
     WHERE user_id = $2`,
    [Boolean(mustChange), userId]
  );
  if (rowCount === 0) throw ApiError.notFound('User credentials not found.');

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.force_password_change_set',
    targetType: 'user',
    targetId: userId,
    metadata: { mustChange },
  });

  return { success: true, message: mustChange ? 'User will be required to change password on next login.' : 'Password change requirement lifted.' };
}

async function adminResetMfa(userId, actorId) {
  return withTransaction({ service: true }, async (client) => {
    const credsRes = await client.query('SELECT user_id FROM app.user_credentials WHERE user_id = $1', [userId]);
    if (credsRes.rows.length === 0) throw ApiError.notFound('User credentials not found.');

    await client.query(
      `UPDATE app.user_credentials 
       SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL, updated_at = now()
       WHERE user_id = $1`,
      [userId]
    );

    await client.query('DELETE FROM app.mfa_recovery_codes WHERE user_id = $1', [userId]);

    // Invalidate sessions for safety
    await client.query('UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'user.mfa_reset_by_admin',
      targetType: 'user',
      targetId: userId,
    });

    return { success: true, message: 'Multi-factor authentication (MFA) reset. User sessions have been revoked.' };
  });
}

// Retain legacy method aliases
async function listUsers(params) {
  return listUsersDirectory(params);
}
async function getUser(id, client) {
  return getUserDetails(id);
}
async function createUser(data, actorId) {
  return createUserFull(data, actorId);
}
async function updateUser(id, data, actorId) {
  return updateUserProfile(id, data, actorId);
}
async function updateUserStatus(id, isActive, actorId) {
  return updateUserStatusFull(id, isActive ? 'active' : 'inactive', actorId);
}
async function setUserRoles(id, roleIds, actorId) {
  return withTransaction({ service: true }, async (client) => {
    const userRes = await client.query('SELECT id FROM app.users WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');

    if (id === actorId) {
      const superAdminRole = await client.query("SELECT id FROM app.roles WHERE slug = 'super_admin'");
      if (superAdminRole.rows.length > 0 && !roleIds.includes(superAdminRole.rows[0].id)) {
        throw ApiError.badRequest('You cannot remove the Super Admin role from yourself.');
      }
    }

    await client.query('DELETE FROM app.user_roles WHERE user_id = $1', [id]);
    for (const rid of roleIds) {
      await client.query(
        `INSERT INTO app.user_roles (user_id, role_id, assigned_by)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [id, rid, actorId || null]
      );
    }

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'user.roles_updated',
      targetType: 'user',
      targetId: id,
      metadata: { roleIds },
    });

    return getUserDetails(id);
  });
}
async function deleteUser(id, actorId) {
  if (id === actorId) {
    throw ApiError.badRequest('You cannot delete your own account.');
  }
  const { rowCount } = await serviceQuery(
    `UPDATE app.users SET deleted_at = now(), is_active = false, status = 'deactivated', updated_at = now()
     WHERE id = $1 AND deleted_at IS NULL`,
    [id]
  );
  if (rowCount === 0) throw ApiError.notFound('User not found.');

  await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
    [id]
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'user.deleted',
    targetType: 'user',
    targetId: id,
  });
  return { success: true };
}
async function getUserRoles(id) {
  const { rows } = await serviceQuery(
    `SELECT r.*, ur.assigned_at
     FROM app.user_roles ur
     JOIN app.roles r ON r.id = ur.role_id
     WHERE ur.user_id = $1
     ORDER BY r.name`,
    [id]
  );
  return rows;
}
async function getUserPermissions(id) {
  const { rows } = await serviceQuery(
    `SELECT DISTINCT p.*
     FROM app.user_roles ur
     JOIN app.role_permissions rp ON rp.role_id = ur.role_id
     JOIN app.permissions p ON p.id = rp.permission_id
     WHERE ur.user_id = $1
     ORDER BY p.resource, p.action`,
    [id]
  );
  return rows;
}

module.exports = {
  // Directory & Users
  getUserStats,
  listUsersDirectory,
  getUserDetails,
  createUserFull,
  updateUserProfile,
  updateUserStatusFull,
  assignUserMembership,
  bulkUpdateUsers,
  deleteUser,
  setUserRoles,
  getUserRoles,
  getUserPermissions,
  // Legacy
  listUsers,
  getUser,
  createUser,
  updateUser,
  updateUserStatus,
  // Sessions
  getSessionStats,
  listSessions,
  revokeSession,
  revokeAllUserSessions,
  bulkRevokeSessions,
  // Invitations
  getInvitationStats,
  listInvitations,
  createInvitationFull,
  resendInvitation,
  revokeInvitation,
  getInvitationByToken,
  acceptInvitation,
  // Suspensions
  getSuspendedStats,
  listSuspendedUsers,
  getUserSuspensionHistory,
  // Security & Resets
  getSecurityStats,
  listPasswordResetRequests,
  initiatePasswordResetFull,
  revokeResetToken,
  forcePasswordChange,
  adminResetMfa,
};
