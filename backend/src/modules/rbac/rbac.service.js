const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');
const { ALL_SECTIONS } = require('../dashboard/dashboard.routes');

async function resolveValidActorId(client, actorId) {
  if (!actorId) return null;
  const res = await client.query('SELECT id FROM app.users WHERE id = $1', [actorId]);
  if (res.rows.length > 0) return actorId;
  const adminRes = await client.query("SELECT id FROM app.users WHERE is_platform_admin = true OR email = 'admin@animatepro.com' LIMIT 1");
  return adminRes.rows[0]?.id || null;
}

// =============================================================================
// 1. ROLES CATALOG SERVICE
// =============================================================================

async function getRoleStats() {
  const { rows } = await serviceQuery(`
    SELECT
      count(*)::int AS total_roles,
      count(*) FILTER (WHERE is_system = true)::int AS system_roles,
      count(*) FILTER (WHERE is_system = false)::int AS custom_roles,
      count(*) FILTER (WHERE is_active = true)::int AS active_roles,
      count(*) FILTER (WHERE is_active = false)::int AS inactive_roles,
      (SELECT count(*)::int FROM app.user_roles) AS total_assignments,
      count(*) FILTER (
        WHERE (SELECT count(*) FROM app.user_roles ur WHERE ur.role_id = app.roles.id) = 0
      )::int AS unassigned_roles,
      count(DISTINCT org_id) FILTER (WHERE org_id IS NOT NULL)::int AS orgs_using_custom_roles
    FROM app.roles
  `);

  const r = rows[0] || {};
  return {
    totalRoles: r.total_roles || 0,
    systemRoles: r.system_roles || 0,
    customRoles: r.custom_roles || 0,
    activeRoles: r.active_roles || 0,
    inactiveRoles: r.inactive_roles || 0,
    totalAssignments: r.total_assignments || 0,
    unassignedRoles: r.unassigned_roles || 0,
    orgsUsingCustomRoles: r.orgs_using_custom_roles || 0,
  };
}

async function listRoles(filters = {}) {
  const { search, scope, isSystem, isActive, orgId, page = 1, limit = 50 } = filters;
  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(r.name ILIKE $${values.length} OR r.slug ILIKE $${values.length} OR r.description ILIKE $${values.length})`);
  }
  if (scope) {
    values.push(scope);
    conditions.push(`r.scope = $${values.length}`);
  }
  if (isSystem !== undefined) {
    values.push(isSystem === 'true' || isSystem === true);
    conditions.push(`r.is_system = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(isActive === 'true' || isActive === true);
    conditions.push(`r.is_active = $${values.length}`);
  }
  if (orgId) {
    values.push(orgId);
    conditions.push(`(r.org_id = $${values.length} OR r.scope = 'platform')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(`SELECT count(*)::int AS total FROM app.roles r ${whereClause}`, values);
  const total = countRes.rows[0]?.total || 0;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const query = `
    SELECT 
      r.id, r.name, r.slug, r.description, r.scope, r.is_system, r.is_active, 
      r.org_id, r.workspace_id, r.created_by, r.created_at, r.updated_at,
      u_creator.display_name AS creator_name,
      o.name AS organization_name,
      w.name AS workspace_name,
      (SELECT count(*)::int FROM app.user_roles ur WHERE ur.role_id = r.id) AS user_count,
      (SELECT count(*)::int FROM app.role_permissions rp WHERE rp.role_id = r.id) AS permission_count
    FROM app.roles r
    LEFT JOIN app.users u_creator ON u_creator.id = r.created_by
    LEFT JOIN app.organizations o ON o.id = r.org_id
    LEFT JOIN app.workspaces w ON w.id = r.workspace_id
    ${whereClause}
    ORDER BY r.is_system DESC, r.created_at ASC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  return {
    roles: rows,
    total,
    page: Number(page),
    limit: Number(limit),
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async function getRoleDetails(roleId) {
  const roleRes = await serviceQuery(
    `SELECT 
      r.id, r.name, r.slug, r.description, r.scope, r.is_system, r.is_active,
      r.org_id, r.workspace_id, r.created_by, r.created_at, r.updated_at,
      u_creator.display_name AS creator_name,
      o.name AS organization_name,
      w.name AS workspace_name
     FROM app.roles r
     LEFT JOIN app.users u_creator ON u_creator.id = r.created_by
     LEFT JOIN app.organizations o ON o.id = r.org_id
     LEFT JOIN app.workspaces w ON w.id = r.workspace_id
     WHERE r.id = $1`,
    [roleId]
  );

  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  // Fetch permissions grouped
  const permRes = await serviceQuery(
    `SELECT p.id, p.name, p.slug, p.resource, p.action, p.description, p.module, p.is_system
     FROM app.role_permissions rp
     JOIN app.permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = $1
     ORDER BY p.module, p.resource, p.action`,
    [roleId]
  );
  role.permissions = permRes.rows;

  // Fetch assigned users
  const userRes = await serviceQuery(
    `SELECT u.id, u.email, u.display_name, u.avatar_url, u.status, ur.assigned_at,
            u_assigner.display_name AS assigned_by_name
     FROM app.user_roles ur
     JOIN app.users u ON u.id = ur.user_id
     LEFT JOIN app.users u_assigner ON u_assigner.id = ur.assigned_by
     WHERE ur.role_id = $1
     ORDER BY ur.assigned_at DESC`,
    [roleId]
  );
  role.assignedUsers = userRes.rows;
  role.users = userRes.rows;

  return role;
}

async function createRole(data, actorId) {
  const { 
    name, 
    slug, 
    description, 
    scope = 'platform', 
    orgId = null, 
    workspaceId = null, 
    permissionIds = [] 
  } = data;

  const cleanSlug = slug.toLowerCase().trim().replace(/[^a-z0-9_-]/g, '_');

  let createdRoleId;
  await withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);

    // Check duplicate slug
    const existing = await client.query('SELECT id FROM app.roles WHERE slug = $1', [cleanSlug]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict(`A role with slug '${cleanSlug}' already exists.`);
    }

    const { rows } = await client.query(
      `INSERT INTO app.roles (name, slug, description, scope, org_id, workspace_id, created_by, is_system, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, false, true)
       RETURNING *`,
      [name.trim(), cleanSlug, description?.trim() || null, scope, orgId || null, workspaceId || null, validActorId]
    );
    const role = rows[0];
    createdRoleId = role.id;

    // Assign initial permissions
    if (Array.isArray(permissionIds) && permissionIds.length > 0) {
      for (const pid of permissionIds) {
        await client.query(
          `INSERT INTO app.role_permissions (role_id, permission_id)
           VALUES ($1, $2)
           ON CONFLICT DO NOTHING`,
          [role.id, pid]
        );
      }
    }

    // Record change history
    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'created', $3)`,
      [role.id, validActorId, JSON.stringify({ name, slug: cleanSlug, scope, permissionCount: permissionIds.length })]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.role_created',
      targetType: 'role',
      targetId: role.id,
      metadata: { name, slug: cleanSlug, scope, permissionIds },
    });
  });

  return getRoleDetails(createdRoleId);
}

async function updateRole(roleId, data, actorId) {
  const roleRes = await serviceQuery(`SELECT * FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const existingRole = roleRes.rows[0];

  // Anti-lockout: Prevent deactivating or changing scope of super_admin
  if (existingRole.slug === 'super_admin') {
    if (data.isActive === false) {
      throw ApiError.badRequest('The Super Administrator system role cannot be deactivated.');
    }
  }

  const fields = [];
  const values = [];

  if (data.name !== undefined) {
    values.push(data.name.trim());
    fields.push(`name = $${values.length}`);
  }
  if (data.description !== undefined) {
    values.push(data.description?.trim() || null);
    fields.push(`description = $${values.length}`);
  }
  if (data.scope !== undefined && !existingRole.is_system) {
    values.push(data.scope);
    fields.push(`scope = $${values.length}`);
  }
  if (data.isActive !== undefined) {
    values.push(Boolean(data.isActive));
    fields.push(`is_active = $${values.length}`);
  }

  fields.push(`updated_at = now()`);
  values.push(roleId);

  await withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);

    if (fields.length > 1) {
      await client.query(
        `UPDATE app.roles SET ${fields.join(', ')} WHERE id = $${values.length}`,
        values
      );
    }

    // Update permissions if provided
    if (Array.isArray(data.permissionIds)) {
      if (existingRole.slug === 'super_admin') {
        throw ApiError.badRequest('Permissions for Super Administrator cannot be modified.');
      }
      await client.query(`DELETE FROM app.role_permissions WHERE role_id = $1`, [roleId]);
      for (const pid of data.permissionIds) {
        await client.query(
          `INSERT INTO app.role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [roleId, pid]
        );
      }
    }

    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'updated', $3)`,
      [roleId, validActorId, JSON.stringify(data)]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.role_updated',
      targetType: 'role',
      targetId: roleId,
      metadata: { roleSlug: existingRole.slug, changes: data },
    });
  });

  return getRoleDetails(roleId);
}

async function duplicateRole(sourceRoleId, data, actorId) {
  const source = await getRoleDetails(sourceRoleId);
  const newName = (data.name || data.newName || `${source.name} (Copy)`).trim();
  const newSlug = (data.slug || data.newSlug || `${source.slug}_copy`).toLowerCase().trim().replace(/[^a-z0-9_-]/g, '_');
  const description = data.description !== undefined ? data.description : `Duplicated from ${source.name}. ${source.description || ''}`;

  const permIds = source.permissions.map((p) => p.id);

  return createRole({
    name: newName,
    slug: newSlug,
    description,
    scope: source.scope,
    orgId: source.org_id,
    workspaceId: source.workspace_id,
    permissionIds: permIds,
  }, actorId);
}

async function deleteRole(roleId, actorId) {
  const roleRes = await serviceQuery(`SELECT * FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  if (role.is_system) {
    throw ApiError.badRequest(`Protected system role '${role.name}' cannot be deleted.`);
  }

  // Check active user assignments
  const userCountRes = await serviceQuery(`SELECT count(*)::int AS count FROM app.user_roles WHERE role_id = $1`, [roleId]);
  if (userCountRes.rows[0].count > 0) {
    throw ApiError.badRequest(`Cannot delete role '${role.name}'. It is currently assigned to ${userCountRes.rows[0].count} user(s). Reassign them first.`);
  }

  await withTransaction({ service: true }, async (client) => {
    await client.query(`DELETE FROM app.role_permissions WHERE role_id = $1`, [roleId]);
    await client.query(`DELETE FROM app.role_dashboard_config WHERE role_id = $1`, [roleId]);
    await client.query(`DELETE FROM app.role_change_history WHERE role_id = $1`, [roleId]);
    await client.query(`DELETE FROM app.roles WHERE id = $1`, [roleId]);

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.role_deleted',
      targetType: 'role',
      targetId: roleId,
      metadata: { name: role.name, slug: role.slug },
    });
  });

  return { success: true, message: `Role '${role.name}' deleted successfully.` };
}

async function assignUsersToRole(roleId, userIds, actorId) {
  const roleRes = await serviceQuery(`SELECT * FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  let assignedCount = 0;
  await withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);
    for (const uid of userIds) {
      const res = await client.query(
        `INSERT INTO app.user_roles (user_id, role_id, assigned_by, assigned_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id, role_id) DO NOTHING`,
        [uid, roleId, validActorId]
      );
      if (res.rowCount > 0) assignedCount++;
    }

    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'user_assigned', $3)`,
      [roleId, validActorId, JSON.stringify({ userIds, count: assignedCount })]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.users_assigned_to_role',
      targetType: 'role',
      targetId: roleId,
      metadata: { roleSlug: role.slug, userIds, assignedCount },
    });
  });

  return { success: true, message: `Assigned ${assignedCount} user(s) to '${role.name}'.` };
}

async function removeUserFromRole(roleId, userId, actorId) {
  const roleRes = await serviceQuery(`SELECT * FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  // Anti-lockout: Prevent removing the last Super Admin
  if (role.slug === 'super_admin') {
    const superCount = await serviceQuery(`SELECT count(*)::int AS count FROM app.user_roles WHERE role_id = $1`, [roleId]);
    if (superCount.rows[0].count <= 1) {
      throw ApiError.badRequest('Cannot remove the final Super Administrator from the system.');
    }
  }

  await withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);
    await client.query(`DELETE FROM app.user_roles WHERE role_id = $1 AND user_id = $2`, [roleId, userId]);

    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'user_removed', $3)`,
      [roleId, validActorId, JSON.stringify({ userId })]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.user_removed_from_role',
      targetType: 'role',
      targetId: roleId,
      metadata: { roleSlug: role.slug, userId },
    });
  });

  return { success: true, message: `Removed user from '${role.name}'.` };
}

async function getRoleHistory(roleId) {
  const { rows } = await serviceQuery(
    `SELECT h.id, h.role_id, h.change_type, h.details, h.created_at,
            u.display_name AS actor_name, u.email AS actor_email
     FROM app.role_change_history h
     LEFT JOIN app.users u ON u.id = h.actor_id
     WHERE h.role_id = $1
     ORDER BY h.created_at DESC LIMIT 50`,
    [roleId]
  );
  return rows;
}

// =============================================================================
// 2. PERMISSIONS REGISTRY SERVICE
// =============================================================================

async function getPermissionStats() {
  const { rows } = await serviceQuery(`
    SELECT
      count(*)::int AS total_permissions,
      count(*) FILTER (WHERE is_active = true)::int AS active_permissions,
      count(*) FILTER (WHERE is_system = true)::int AS system_permissions,
      count(*) FILTER (WHERE is_system = false)::int AS custom_permissions,
      count(*) FILTER (
        WHERE EXISTS (SELECT 1 FROM app.role_permissions rp WHERE rp.permission_id = p.id)
      )::int AS assigned_permissions,
      count(*) FILTER (
        WHERE NOT EXISTS (SELECT 1 FROM app.role_permissions rp WHERE rp.permission_id = p.id)
      )::int AS unassigned_permissions,
      count(DISTINCT module)::int AS total_modules
    FROM app.permissions p
  `);

  const r = rows[0] || {};
  return {
    totalPermissions: r.total_permissions || 0,
    activePermissions: r.active_permissions || 0,
    systemPermissions: r.system_permissions || 0,
    customPermissions: r.custom_permissions || 0,
    assignedPermissions: r.assigned_permissions || 0,
    unassignedPermissions: r.unassigned_permissions || 0,
    totalModules: r.total_modules || 0,
    modulesCount: r.total_modules || 0,
  };
}

async function listPermissions(filters = {}) {
  const { search, module, resource, action, status, page = 1, limit = 100 } = filters;
  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(p.name ILIKE $${values.length} OR p.slug ILIKE $${values.length} OR p.description ILIKE $${values.length})`);
  }
  if (module && module !== 'all') {
    values.push(module);
    conditions.push(`p.module = $${values.length}`);
  }
  if (resource && resource !== 'all') {
    values.push(resource);
    conditions.push(`p.resource = $${values.length}`);
  }
  if (action && action !== 'all') {
    values.push(action);
    conditions.push(`p.action = $${values.length}`);
  }
  if (status && status !== 'all') {
    values.push(status === 'active');
    conditions.push(`p.is_active = $${values.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(`SELECT count(*)::int AS total FROM app.permissions p ${whereClause}`, values);
  const total = countRes.rows[0]?.total || 0;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const query = `
    SELECT 
      p.id, p.name, p.slug, p.resource, p.action, p.description, p.module, p.is_system, p.is_active, p.created_at,
      (SELECT count(*)::int FROM app.role_permissions rp WHERE rp.permission_id = p.id) AS role_count,
      COALESCE(
        (SELECT json_agg(json_build_object('id', r.id, 'name', r.name, 'slug', r.slug, 'is_system', r.is_system))
         FROM app.role_permissions rp
         JOIN app.roles r ON r.id = rp.role_id
         WHERE rp.permission_id = p.id),
        '[]'::json
      ) AS assigned_roles
    FROM app.permissions p
    ${whereClause}
    ORDER BY p.module ASC, p.resource ASC, p.action ASC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `;

  const { rows } = await serviceQuery(query, values);

  // Also collect distinct modules for filter dropdown
  const modulesRes = await serviceQuery(`SELECT DISTINCT module FROM app.permissions WHERE module IS NOT NULL ORDER BY module ASC`);

  // Group permissions by module
  const groupedModules = {};
  for (const row of rows) {
    const mod = row.module || 'General';
    if (!groupedModules[mod]) groupedModules[mod] = [];
    groupedModules[mod].push(row);
  }

  return {
    permissions: rows,
    modules: groupedModules,
    moduleNames: modulesRes.rows.map((m) => m.module),
    total,
    page: Number(page),
    limit: Number(limit),
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async function getPermissionDetails(permissionId) {
  const permRes = await serviceQuery(`SELECT * FROM app.permissions WHERE id = $1`, [permissionId]);
  if (permRes.rows.length === 0) throw ApiError.notFound('Permission not found.');
  const perm = permRes.rows[0];

  const rolesRes = await serviceQuery(
    `SELECT r.id, r.name, r.slug, r.scope, r.is_system, r.is_active
     FROM app.role_permissions rp
     JOIN app.roles r ON r.id = rp.role_id
     WHERE rp.permission_id = $1
     ORDER BY r.is_system DESC, r.name ASC`,
    [permissionId]
  );
  perm.assignedRoles = rolesRes.rows;

  return perm;
}

async function createPermission(data, actorId) {
  const { name, slug, resource, action, description, module: moduleName } = data;

  const cleanSlug = slug.toLowerCase().trim();
  const cleanResource = resource.toLowerCase().trim();
  const cleanAction = action.toLowerCase().trim();

  return withTransaction({ service: true }, async (client) => {
    const existing = await client.query('SELECT id FROM app.permissions WHERE slug = $1', [cleanSlug]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict(`A permission with slug '${cleanSlug}' already exists.`);
    }

    const { rows } = await client.query(
      `INSERT INTO app.permissions (name, slug, resource, action, description, module, is_system, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, false, true)
       RETURNING *`,
      [name.trim(), cleanSlug, cleanResource, cleanAction, description?.trim() || null, moduleName?.trim() || 'Custom Modules']
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.permission_created',
      targetType: 'permission',
      targetId: rows[0].id,
      metadata: { name, slug: cleanSlug },
    });

    return rows[0];
  });
}

async function updatePermission(permissionId, data, actorId) {
  const permRes = await serviceQuery(`SELECT * FROM app.permissions WHERE id = $1`, [permissionId]);
  if (permRes.rows.length === 0) throw ApiError.notFound('Permission not found.');
  const perm = permRes.rows[0];

  const fields = [];
  const values = [];

  if (data.name !== undefined) {
    values.push(data.name.trim());
    fields.push(`name = $${values.length}`);
  }
  if (data.description !== undefined) {
    values.push(data.description?.trim() || null);
    fields.push(`description = $${values.length}`);
  }
  if (data.module !== undefined) {
    values.push(data.module.trim());
    fields.push(`module = $${values.length}`);
  }
  if (data.isActive !== undefined) {
    if (perm.is_system && data.isActive === false) {
      throw ApiError.badRequest('Core system permissions cannot be deactivated.');
    }
    values.push(Boolean(data.isActive));
    fields.push(`is_active = $${values.length}`);
  }

  if (fields.length === 0) throw ApiError.badRequest('No fields provided to update.');

  values.push(permissionId);
  const { rows } = await serviceQuery(
    `UPDATE app.permissions SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`,
    values
  );

  await logAction({
    actorUserId: actorId,
    actorIsAdmin: true,
    action: 'rbac.permission_updated',
    targetType: 'permission',
    targetId: permissionId,
    metadata: { slug: perm.slug, changes: data },
  });

  return rows[0];
}

async function deletePermission(permissionId, actorId) {
  const permRes = await serviceQuery(`SELECT * FROM app.permissions WHERE id = $1`, [permissionId]);
  if (permRes.rows.length === 0) throw ApiError.notFound('Permission not found.');
  const perm = permRes.rows[0];

  if (perm.is_system) {
    throw ApiError.badRequest(`Protected system permission '${perm.name}' (${perm.slug}) cannot be deleted.`);
  }

  const roleCount = await serviceQuery(`SELECT count(*)::int AS count FROM app.role_permissions WHERE permission_id = $1`, [permissionId]);
  if (roleCount.rows[0].count > 0) {
    throw ApiError.badRequest(`Cannot delete permission '${perm.slug}'. It is currently assigned to ${roleCount.rows[0].count} role(s). Remove it from roles first.`);
  }

  await withTransaction({ service: true }, async (client) => {
    await client.query(`DELETE FROM app.permissions WHERE id = $1`, [permissionId]);
    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.permission_deleted',
      targetType: 'permission',
      targetId: permissionId,
      metadata: { slug: perm.slug },
    });
  });

  return { success: true, message: `Permission '${perm.slug}' deleted successfully.` };
}

// =============================================================================
// 3. RBAC PERMISSION MATRIX SERVICE
// =============================================================================

async function getMatrixData() {
  // Fetch active roles
  const { rows: roles } = await serviceQuery(`
    SELECT id, name, slug, scope, is_system
    FROM app.roles
    WHERE is_active = true
    ORDER BY is_system DESC, name ASC
  `);

  // Fetch active permissions
  const { rows: permissions } = await serviceQuery(`
    SELECT id, name, slug, resource, action, description, module, is_system
    FROM app.permissions
    WHERE is_active = true
    ORDER BY module ASC, resource ASC, action ASC
  `);

  // Fetch role-permission mapping
  const { rows: grants } = await serviceQuery(`
    SELECT role_id, permission_id
    FROM app.role_permissions
  `);

  // Build lookup mapping: roleId -> Set of permissionIds
  const grantMap = {};
  for (const r of roles) {
    grantMap[r.id] = new Set();
  }
  for (const g of grants) {
    if (grantMap[g.role_id]) {
      grantMap[g.role_id].add(g.permission_id);
    }
  }

  // Super Admin has all permissions automatically
  const superAdmin = roles.find((r) => r.slug === 'super_admin');
  if (superAdmin && grantMap[superAdmin.id]) {
    for (const p of permissions) {
      grantMap[superAdmin.id].add(p.id);
    }
  }

  // Structure matrix grid
  const matrix = {};
  for (const r of roles) {
    matrix[r.id] = {};
    for (const p of permissions) {
      if (r.slug === 'super_admin') {
        matrix[r.id][p.id] = 'allow';
      } else {
        matrix[r.id][p.id] = grantMap[r.id].has(p.id) ? 'allow' : 'deny';
      }
    }
  }

  // Group permissions by module
  const modulesMap = {};
  for (const p of permissions) {
    const mod = p.module || 'General';
    if (!modulesMap[mod]) modulesMap[mod] = [];
    modulesMap[mod].push(p);
  }

  return {
    roles,
    permissions,
    modules: modulesMap,
    matrix,
  };
}

async function updateRolePermissions(roleId, permissionIds, actorId) {
  const roleRes = await serviceQuery(`SELECT * FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  if (role.slug === 'super_admin') {
    throw ApiError.badRequest('Super Administrator permissions cannot be modified.');
  }

  return withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);
    // Delete existing
    await client.query(`DELETE FROM app.role_permissions WHERE role_id = $1`, [roleId]);

    // Insert new
    let grantedCount = 0;
    for (const pid of permissionIds) {
      await client.query(
        `INSERT INTO app.role_permissions (role_id, permission_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [roleId, pid]
      );
      grantedCount++;
    }

    // Record change history
    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'permissions_updated', $3)`,
      [roleId, validActorId, JSON.stringify({ grantedCount, permissionIds })]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.role_permissions_updated',
      targetType: 'role',
      targetId: roleId,
      metadata: { roleSlug: role.slug, grantedCount },
    });

    return {
      success: true,
      message: `Permissions updated for role '${role.name}'. Total granted: ${grantedCount}.`,
      roleId,
      grantedCount,
    };
  });
}

async function bulkUpdateMatrix(updates, actorId) {
  // updates is array of { roleId, permissionIds }
  let totalRolesUpdated = 0;
  for (const item of updates) {
    await updateRolePermissions(item.roleId, item.permissionIds, actorId);
    totalRolesUpdated++;
  }
  return {
    success: true,
    message: `Matrix updated successfully across ${totalRolesUpdated} role(s).`,
  };
}

// =============================================================================
// 4. DASHBOARD ACCESS CONTROL SERVICE
// =============================================================================

async function getDashboardModulesRegistry() {
  return ALL_SECTIONS.map((sec) => ({
    key: sec.key,
    label: sec.label,
    icon: sec.icon,
    pages: sec.pages.map((p) => ({
      id: p.id,
      label: p.label,
      href: p.href,
    })),
  }));
}

async function getRoleDashboardAccess(roleId) {
  const roleRes = await serviceQuery(`SELECT id, name, slug, description, is_system FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  const { rows: configRows } = await serviceQuery(
    `SELECT section_key, is_enabled, allowed_pages FROM app.role_dashboard_config WHERE role_id = $1`,
    [roleId]
  );

  const configMap = new Map();
  for (const c of configRows) {
    configMap.set(c.section_key, {
      isEnabled: c.is_enabled,
      allowedPages: Array.isArray(c.allowed_pages) ? c.allowed_pages : [],
    });
  }

  const sections = ALL_SECTIONS.map((sec) => {
    const existing = configMap.get(sec.key);
    const isSuper = role.slug === 'super_admin';
    const isEnabled = isSuper ? true : existing ? existing.isEnabled : false;
    const allowedPages = isSuper ? sec.pages.map((p) => p.id) : existing ? existing.allowedPages : [];

    return {
      key: sec.key,
      label: sec.label,
      icon: sec.icon,
      isEnabled,
      allowedPages,
      pages: sec.pages,
      allPages: sec.pages,
    };
  });

  return {
    role,
    sections,
  };
}

async function updateRoleDashboardAccess(roleId, sections, actorId) {
  const roleRes = await serviceQuery(`SELECT id, name, slug, is_system FROM app.roles WHERE id = $1`, [roleId]);
  if (roleRes.rows.length === 0) throw ApiError.notFound('Role not found.');
  const role = roleRes.rows[0];

  // Anti-lockout: Prevent disabling core admin access for super_admin
  if (role.slug === 'super_admin') {
    const systemSec = sections.find((s) => s.key === 'system');
    const rolesSec = sections.find((s) => s.key === 'roles');
    if (systemSec && !systemSec.isEnabled) {
      throw ApiError.badRequest('Cannot disable system administration access for the Super Admin role.');
    }
    if (rolesSec && !rolesSec.isEnabled) {
      throw ApiError.badRequest('Cannot disable role & permission management for the Super Admin role.');
    }
  }

  await withTransaction({ service: true }, async (client) => {
    const validActorId = await resolveValidActorId(client, actorId);
    for (const sec of sections) {
      await client.query(
        `INSERT INTO app.role_dashboard_config (role_id, section_key, is_enabled, allowed_pages, updated_at)
         VALUES ($1, $2, $3, $4::jsonb, now())
         ON CONFLICT (role_id, section_key) DO UPDATE
         SET is_enabled = EXCLUDED.is_enabled, allowed_pages = EXCLUDED.allowed_pages, updated_at = now()`,
        [roleId, sec.key, Boolean(sec.isEnabled), JSON.stringify(sec.allowedPages || [])]
      );
    }

    await client.query(
      `INSERT INTO app.role_change_history (role_id, actor_id, change_type, details)
       VALUES ($1, $2, 'dashboard_access_updated', $3)`,
      [roleId, validActorId, JSON.stringify({ sectionCount: sections.length })]
    );

    await logAction({
      actorUserId: actorId,
      actorIsAdmin: true,
      action: 'rbac.dashboard_access_updated',
      targetType: 'role',
      targetId: roleId,
      metadata: { roleSlug: role.slug, sectionCount: sections.length },
    });
  });

  return {
    success: true,
    message: `Dashboard navigation access successfully saved for role '${role.name}'.`,
  };
}

module.exports = {
  // Roles Catalog
  getRoleStats,
  listRoles,
  getRoleDetails,
  createRole,
  updateRole,
  duplicateRole,
  deleteRole,
  assignUsersToRole,
  removeUserFromRole,
  getRoleHistory,

  // Permissions Registry
  getPermissionStats,
  listPermissions,
  getPermissionDetails,
  createPermission,
  updatePermission,
  deletePermission,

  // RBAC Permission Matrix
  getMatrixData,
  updateRolePermissions,
  bulkUpdateMatrix,

  // Dashboard Access Control
  getDashboardModulesRegistry,
  getRoleDashboardAccess,
  updateRoleDashboardAccess,
};
