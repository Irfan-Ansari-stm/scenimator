const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { generateRawToken, sha256 } = require('../../utils/tokens');
const { logAction } = require('../../utils/audit');
const { assertUrlLooksPublic } = require('../../utils/ssrf');

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 60) || 'org';
}

// ---------------------------------------------------------------- orgs ----
async function listMyOrganizations(userId) {
  const { rows } = await serviceQuery(
    `SELECT o.*, m.role FROM app.organizations o
     JOIN app.organization_members m ON m.org_id = o.id
     WHERE m.user_id = $1 AND o.deleted_at IS NULL
     ORDER BY o.created_at DESC`,
    [userId]
  );
  return rows;
}

async function createOrganization(userId, { name, dataResidency }) {
  return withTransaction({ service: true }, async (client) => {
    let slugBase = slugify(name);
    let slug = slugBase;
    for (let i = 1; i <= 5; i++) {
      const clash = await client.query(`SELECT 1 FROM app.organizations WHERE slug = $1 AND deleted_at IS NULL`, [slug]);
      if (clash.rows.length === 0) break;
      slug = `${slugBase}-${i}`;
    }
    const org = await client.query(
      `INSERT INTO app.organizations (name, slug, data_residency) VALUES ($1, $2, COALESCE($3, 'us')) RETURNING *`,
      [name, slug, dataResidency]
    );
    await client.query(
      `INSERT INTO app.organization_members (org_id, user_id, role, joined_at) VALUES ($1, $2, 'owner', now())`,
      [org.rows[0].id, userId]
    );
    const plan = await client.query(`SELECT id FROM app.plans WHERE key = 'starter'`);
    if (plan.rows.length > 0) {
      await client.query(
        `INSERT INTO app.subscriptions (org_id, plan_id, status, current_period_end) VALUES ($1, $2, 'active', now() + interval '30 days')`,
        [org.rows[0].id, plan.rows[0].id]
      );
    }
    return org.rows[0];
  });
}

async function getOrganization(orgId, userId) {
  const result = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.organizations WHERE id = $1 AND deleted_at IS NULL`, [orgId])
  );
  if (result.rows.length === 0) throw ApiError.notFound('Organization not found.');
  return result.rows[0];
}

async function updateOrganization(orgId, userId, data) {
  const fields = [];
  const values = [];
  const map = { name: 'name', brandColor: 'brand_color', logoUrl: 'logo_url', dataResidency: 'data_residency' };
  for (const [key, column] of Object.entries(map)) {
    if (data[key] !== undefined) { values.push(data[key]); fields.push(`${column} = $${values.length}`); }
  }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(orgId);
  const result = await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.organizations SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  if (result.rows.length === 0) throw ApiError.notFound('Organization not found.');
  return result.rows[0];
}

async function deleteOrganization(orgId, userId) {
  await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.organizations SET deleted_at = now() WHERE id = $1`, [orgId])
  );
  await logAction({ orgId, actorUserId: userId, action: 'organization.deleted', targetType: 'organization', targetId: orgId });
}

// -------------------------------------------------------------- members ---
async function listMembers(orgId, userId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT m.id, m.role, m.joined_at, m.invited_at, u.id AS user_id, u.email, u.display_name, u.avatar_url
       FROM app.organization_members m JOIN app.users u ON u.id = m.user_id
       WHERE m.org_id = $1 ORDER BY m.created_at ASC`,
      [orgId]
    )
  );
  return rows;
}

async function inviteMember(orgId, inviterId, { email, role }) {
  return withTransaction({ service: true }, async (client) => {
    const userResult = await client.query(`SELECT id FROM app.users WHERE email = $1 AND deleted_at IS NULL`, [email]);
    if (userResult.rows.length === 0) {
      throw ApiError.notFound('No AnimatePro account found for that email yet. They need to sign up first.');
    }
    const targetUserId = userResult.rows[0].id;
    const existing = await client.query(`SELECT 1 FROM app.organization_members WHERE org_id = $1 AND user_id = $2`, [orgId, targetUserId]);
    if (existing.rows.length > 0) throw ApiError.conflict('This user is already a member of the organization.');

    // Enforce the plan's seat cap (NULL seat_limit = unlimited). Lock the
    // subscription row so two simultaneous invites can't both squeeze past the cap.
    const seats = await client.query(
      `SELECT p.seat_limit, (SELECT count(*)::int FROM app.organization_members WHERE org_id = $1) AS used
       FROM app.subscriptions s JOIN app.plans p ON p.id = s.plan_id WHERE s.org_id = $1 FOR UPDATE OF s`,
      [orgId]
    );
    if (seats.rows.length > 0 && seats.rows[0].seat_limit !== null && seats.rows[0].used >= seats.rows[0].seat_limit) {
      throw ApiError.forbidden(`Your plan allows ${seats.rows[0].seat_limit} seat(s). Upgrade to add more members.`);
    }

    const { rows } = await client.query(
      `INSERT INTO app.organization_members (org_id, user_id, role, invited_by, joined_at)
       VALUES ($1, $2, $3, $4, now()) RETURNING *`,
      [orgId, targetUserId, role || 'editor', inviterId]
    );
    return rows[0];
  });
}

async function updateMemberRole(orgId, actingUserId, memberId, role) {
  const result = await withTransaction({ userId: actingUserId, orgId }, (client) =>
    client.query(`UPDATE app.organization_members SET role = $1 WHERE id = $2 AND org_id = $3 RETURNING *`, [role, memberId, orgId])
  );
  if (result.rows.length === 0) throw ApiError.notFound('Member not found.');
  await logAction({ orgId, actorUserId: actingUserId, action: 'member.role_changed', targetType: 'organization_member', targetId: memberId, metadata: { newRole: role } });
  return result.rows[0];
}

async function removeMember(orgId, actingUserId, memberId) {
  return withTransaction({ userId: actingUserId, orgId }, async (client) => {
    const target = await client.query(`SELECT role FROM app.organization_members WHERE id = $1 AND org_id = $2`, [memberId, orgId]);
    if (target.rows.length === 0) throw ApiError.notFound('Member not found.');
    if (target.rows[0].role === 'owner') {
      const owners = await client.query(`SELECT count(*)::int AS c FROM app.organization_members WHERE org_id = $1 AND role = 'owner'`, [orgId]);
      if (owners.rows[0].c <= 1) throw ApiError.badRequest('Cannot remove the last owner of an organization.');
    }
    await client.query(`DELETE FROM app.organization_members WHERE id = $1`, [memberId]);
    await logAction({ orgId, actorUserId: actingUserId, action: 'member.removed', targetType: 'organization_member', targetId: memberId });
  });
}

// ------------------------------------------------------------------ SSO ---
async function listSsoConnections(orgId, userId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.sso_connections WHERE org_id = $1 ORDER BY created_at DESC`, [orgId])
  );
  return rows;
}

async function createSsoConnection(orgId, userId, { provider, domain, metadata, isEnforced }) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `INSERT INTO app.sso_connections (org_id, provider, domain, metadata, is_enforced)
       VALUES ($1, $2, $3, COALESCE($4, '{}'::jsonb), COALESCE($5, false)) RETURNING *`,
      [orgId, provider, domain, metadata ? JSON.stringify(metadata) : null, isEnforced]
    )
  );
  return rows[0];
}

async function updateSsoConnection(orgId, userId, id, data) {
  const fields = [];
  const values = [];
  if (data.metadata !== undefined) { values.push(JSON.stringify(data.metadata)); fields.push(`metadata = $${values.length}`); }
  if (data.isEnforced !== undefined) { values.push(data.isEnforced); fields.push(`is_enforced = $${values.length}`); }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(id, orgId);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.sso_connections SET ${fields.join(', ')} WHERE id = $${values.length - 1} AND org_id = $${values.length} RETURNING *`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('SSO connection not found.');
  return rows[0];
}

async function deleteSsoConnection(orgId, userId, id) {
  await withTransaction({ userId, orgId }, (client) => client.query(`DELETE FROM app.sso_connections WHERE id = $1 AND org_id = $2`, [id, orgId]));
}

// ----------------------------------------------------------------- SCIM ---
async function createScimToken(orgId, userId) {
  const raw = generateRawToken();
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`INSERT INTO app.scim_tokens (org_id, token_hash) VALUES ($1, $2) RETURNING id, org_id, is_active, created_at`, [orgId, sha256(raw)])
  );
  return { ...rows[0], token: raw }; // shown once
}

async function listScimTokens(orgId, userId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT id, org_id, is_active, created_at, last_used_at, revoked_at FROM app.scim_tokens WHERE org_id = $1 ORDER BY created_at DESC`, [orgId])
  );
  return rows;
}

async function revokeScimToken(orgId, userId, id) {
  await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.scim_tokens SET revoked_at = now(), is_active = false WHERE id = $1 AND org_id = $2`, [id, orgId])
  );
}

// -------------------------------------------------------------- API keys --
async function createApiKey(orgId, userId, { name, scopes }) {
  const raw = generateRawToken();
  const prefix = `ap_live_${raw.slice(0, 8)}`;
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `INSERT INTO app.api_keys (org_id, created_by, name, key_prefix, key_hash, scopes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, org_id, name, key_prefix, scopes, created_at`,
      [orgId, userId, name, prefix, sha256(raw), scopes || []]
    )
  );
  return { ...rows[0], apiKey: `${prefix}.${raw}` }; // shown once
}

async function listApiKeys(orgId, userId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT id, name, key_prefix, scopes, last_used_at, expires_at, created_at, revoked_at
       FROM app.api_keys WHERE org_id = $1 ORDER BY created_at DESC`,
      [orgId]
    )
  );
  return rows;
}

async function revokeApiKey(orgId, userId, id) {
  await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.api_keys SET revoked_at = now() WHERE id = $1 AND org_id = $2`, [id, orgId])
  );
}

// -------------------------------------------------------------- webhooks --
async function createWebhook(orgId, userId, { url, eventTypes }) {
  assertUrlLooksPublic(url);
  const rawSecret = generateRawToken();
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `INSERT INTO app.webhooks (org_id, url, signing_secret_hash, event_types) VALUES ($1, $2, $3, $4) RETURNING id, org_id, url, event_types, is_active, created_at`,
      [orgId, url, sha256(rawSecret), eventTypes || []]
    )
  );
  return { ...rows[0], signingSecret: rawSecret }; // shown once
}

async function listWebhooks(orgId, userId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT id, url, event_types, is_active, created_at, updated_at FROM app.webhooks WHERE org_id = $1 ORDER BY created_at DESC`, [orgId])
  );
  return rows;
}

async function updateWebhook(orgId, userId, id, { url, eventTypes, isActive }) {
  if (url !== undefined) assertUrlLooksPublic(url);
  const fields = [];
  const values = [];
  if (url !== undefined) { values.push(url); fields.push(`url = $${values.length}`); }
  if (eventTypes !== undefined) { values.push(eventTypes); fields.push(`event_types = $${values.length}`); }
  if (isActive !== undefined) { values.push(isActive); fields.push(`is_active = $${values.length}`); }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(id, orgId);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.webhooks SET ${fields.join(', ')} WHERE id = $${values.length - 1} AND org_id = $${values.length} RETURNING id, url, event_types, is_active`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('Webhook not found.');
  return rows[0];
}

async function deleteWebhook(orgId, userId, id) {
  await withTransaction({ userId, orgId }, (client) => client.query(`DELETE FROM app.webhooks WHERE id = $1 AND org_id = $2`, [id, orgId]));
}

async function listWebhookDeliveries(orgId, userId, webhookId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT wd.* FROM app.webhook_deliveries wd JOIN app.webhooks w ON w.id = wd.webhook_id
       WHERE wd.webhook_id = $1 AND w.org_id = $2 ORDER BY wd.created_at DESC LIMIT 50`,
      [webhookId, orgId]
    )
  );
  return rows;
}

module.exports = {
  listMyOrganizations, createOrganization, getOrganization, updateOrganization, deleteOrganization,
  listMembers, inviteMember, updateMemberRole, removeMember,
  listSsoConnections, createSsoConnection, updateSsoConnection, deleteSsoConnection,
  createScimToken, listScimTokens, revokeScimToken,
  createApiKey, listApiKeys, revokeApiKey,
  createWebhook, listWebhooks, updateWebhook, deleteWebhook, listWebhookDeliveries,
};
