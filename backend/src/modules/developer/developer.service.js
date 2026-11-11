/**
 * Developer Platform Service
 * Centralized API credential management, webhook dispatching,
 * rate limit enforcement, and OpenAPI spec registry.
 */

const crypto = require('crypto');
const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

// Default supported scopes in AnimatePro
const SUPPORTED_SCOPES = [
  { id: 'projects:read', label: 'Read Projects', description: 'Access project metadata, scenes, and timelines' },
  { id: 'projects:write', label: 'Write Projects', description: 'Create, modify, and delete animation projects' },
  { id: 'renders:read', label: 'Read Renders', description: 'Check render status, download export links' },
  { id: 'renders:write', label: 'Trigger Renders', description: 'Submit GPU cloud rendering and export jobs' },
  { id: 'assets:read', label: 'Read Assets', description: 'Browse asset library, SVGs, audio, and textures' },
  { id: 'assets:write', label: 'Upload Assets', description: 'Upload and modify media assets in storage' },
  { id: 'ai:generate', label: 'AI Generation', description: 'Invoke generative animation models and motion synthesis' },
  { id: 'webhooks:manage', label: 'Manage Webhooks', description: 'Configure webhook endpoints and inspect delivery logs' },
  { id: 'usage:read', label: 'Read Usage', description: 'Access quota metrics, credit balance, and telemetry' },
];

// Supported webhook event registry
const SUPPORTED_EVENTS = [
  { event: 'project.created', category: 'Project', description: 'Emitted when a new animation project is initialized' },
  { event: 'project.updated', category: 'Project', description: 'Emitted when project scenes, tracks, or settings change' },
  { event: 'project.completed', category: 'Project', description: 'Emitted when a project is finalized and approved' },
  { event: 'render.started', category: 'Render Engine', description: 'Emitted when GPU rendering and video encoding begins' },
  { event: 'render.completed', category: 'Render Engine', description: 'Emitted when video rendering successfully completes' },
  { event: 'render.failed', category: 'Render Engine', description: 'Emitted if GPU encoding encounters an unrecoverable failure' },
  { event: 'ai.generation.started', category: 'AI Generation', description: 'Emitted when an AI animation prompt starts synthesizing' },
  { event: 'ai.generation.completed', category: 'AI Generation', description: 'Emitted when AI motion presets or keyframes finish generation' },
  { event: 'asset.uploaded', category: 'Asset Management', description: 'Emitted when a new media object is added to storage' },
  { event: 'asset.deleted', category: 'Asset Management', description: 'Emitted when an asset is removed from the catalog' },
  { event: 'subscription.updated', category: 'Billing', description: 'Emitted when an organization subscription or plan changes' },
  { event: 'invoice.paid', category: 'Billing', description: 'Emitted when a payment receipt is successfully settled' },
];

// =============================================================================
// 1. API KEYS & CREDENTIALS
// =============================================================================

async function getApiKeyStats(orgId) {
  const { rows } = await serviceQuery(`
    SELECT
      count(*)::int AS total_keys,
      count(*) FILTER (WHERE is_active = true AND (expires_at IS NULL OR expires_at > now()))::int AS active_keys,
      count(*) FILTER (WHERE is_active = false OR revoked_at IS NOT NULL)::int AS revoked_keys,
      count(*) FILTER (WHERE is_active = true AND expires_at <= now())::int AS expired_keys,
      MAX(last_used_at) AS last_activity_at
    FROM app.api_keys
    WHERE org_id = $1
  `, [orgId]);

  // Request logs today
  const { rows: logStats } = await serviceQuery(`
    SELECT
      count(*)::int AS requests_today,
      count(*) FILTER (WHERE status_code >= 400)::int AS failed_requests_today,
      COALESCE(AVG(duration_ms), 0)::int AS avg_duration_ms
    FROM app.api_request_logs
    WHERE org_id = $1 AND created_at >= date_trunc('day', now())
  `, [orgId]);

  const r = rows[0] || {};
  const ls = logStats[0] || {};

  return {
    totalKeys: r.total_keys || 0,
    activeKeys: r.active_keys || 0,
    revokedKeys: r.revoked_keys || 0,
    expiredKeys: r.expired_keys || 0,
    requestsToday: ls.requests_today || 0,
    failedRequestsToday: ls.failed_requests_today || 0,
    avgDurationMs: ls.avg_duration_ms || 0,
    lastActivityAt: r.last_activity_at || null,
  };
}

async function listApiKeys(orgId, filters = {}) {
  const { search, status, workspaceId, page = 1, limit = 50 } = filters;
  const conditions = ['k.org_id = $1'];
  const values = [orgId];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(k.name ILIKE $${values.length} OR k.key_prefix ILIKE $${values.length})`);
  }

  if (workspaceId && workspaceId !== 'all') {
    values.push(workspaceId);
    conditions.push(`k.workspace_id = $${values.length}`);
  }

  if (status === 'active') {
    conditions.push(`k.is_active = true AND (k.expires_at IS NULL OR k.expires_at > now())`);
  } else if (status === 'revoked') {
    conditions.push(`(k.is_active = false OR k.revoked_at IS NOT NULL)`);
  } else if (status === 'expired') {
    conditions.push(`k.expires_at <= now()`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countRes = await serviceQuery(`SELECT count(*)::int AS total FROM app.api_keys k ${whereClause}`, values);
  const total = countRes.rows[0]?.total || 0;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(`
    SELECT
      k.id, k.org_id, k.workspace_id, k.name, k.key_prefix, k.key_secret_prefix,
      k.scopes, k.rate_limit_rpm, k.last_used_at, k.last_used_ip, k.expires_at,
      k.is_active, k.revoked_at, k.revoked_reason, k.created_at, k.updated_at,
      u.display_name AS created_by_name,
      w.name AS workspace_name,
      (
        SELECT count(*)::int 
        FROM app.api_request_logs l 
        WHERE l.api_key_id = k.id AND l.created_at >= now() - INTERVAL '30 days'
      ) AS requests_30d
    FROM app.api_keys k
    LEFT JOIN app.users u ON u.id = k.created_by
    LEFT JOIN app.workspaces w ON w.id = k.workspace_id
    ${whereClause}
    ORDER BY k.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `, values);

  return {
    keys: rows,
    total,
    page: Number(page),
    limit: Number(limit),
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async function getApiKeyDetails(orgId, keyId) {
  const { rows } = await serviceQuery(`
    SELECT
      k.id, k.org_id, k.workspace_id, k.name, k.key_prefix, k.key_secret_prefix,
      k.scopes, k.rate_limit_rpm, k.last_used_at, k.last_used_ip, k.expires_at,
      k.is_active, k.revoked_at, k.revoked_reason, k.created_at, k.updated_at,
      u.display_name AS created_by_name,
      w.name AS workspace_name
    FROM app.api_keys k
    LEFT JOIN app.users u ON u.id = k.created_by
    LEFT JOIN app.workspaces w ON w.id = k.workspace_id
    WHERE k.id = $1 AND k.org_id = $2
  `, [keyId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('API Key credential not found.');

  // Fetch recent request history (last 25 calls)
  const { rows: history } = await serviceQuery(`
    SELECT id, endpoint, method, status_code, duration_ms, ip_address, user_agent, error_message, created_at
    FROM app.api_request_logs
    WHERE api_key_id = $1
    ORDER BY created_at DESC
    LIMIT 25
  `, [keyId]);

  return {
    key: rows[0],
    recentLogs: history,
  };
}

async function createApiKey(orgId, data, actorId) {
  const {
    name,
    environment = 'live', // 'live' or 'test'
    workspaceId = null,
    scopes = ['projects:read', 'assets:read'],
    expiresInDays = 365,
    rateLimitRpm = 120,
  } = data;

  if (!name || name.trim().length === 0) throw ApiError.badRequest('API Key name is required.');

  // Prefix: anp_live_ or anp_test_
  const prefixType = environment === 'test' ? 'anp_test_' : 'anp_live_';
  const randomSecretHex = crypto.randomBytes(24).toString('hex');
  const fullApiKey = `${prefixType}${randomSecretHex}`;
  const keyPrefixDisplay = fullApiKey.slice(0, 16);
  const keyHashStr = crypto.createHash('sha256').update(fullApiKey).digest('hex');
  const keyHashBytes = Buffer.from(keyHashStr, 'hex');

  const expiresAt = expiresInDays && expiresInDays > 0
    ? new Date(Date.now() + expiresInDays * 86400000)
    : null;

  const { rows } = await serviceQuery(`
    INSERT INTO app.api_keys (
      org_id, workspace_id, created_by, name, key_prefix, key_secret_prefix,
      key_hash, key_hash_str, scopes, rate_limit_rpm, expires_at, is_active
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)
    RETURNING id, org_id, workspace_id, name, key_prefix, key_secret_prefix, scopes, rate_limit_rpm, expires_at, is_active, created_at
  `, [
    orgId,
    workspaceId,
    actorId,
    name.trim(),
    keyPrefixDisplay,
    prefixType,
    keyHashBytes,
    keyHashStr,
    scopes,
    rateLimitRpm || 120,
    expiresAt,
  ]);

  const createdKey = rows[0];

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.api_key_created',
    targetType: 'api_key',
    targetId: createdKey.id,
    metadata: { name: createdKey.name, keyPrefix: keyPrefixDisplay, scopes, expiresInDays },
  });

  return {
    ...createdKey,
    // The raw secret is returned ONLY ONCE upon creation!
    secret: fullApiKey,
  };
}

async function updateApiKey(orgId, keyId, data, actorId) {
  const { name, scopes, rateLimitRpm, workspaceId } = data;

  const updates = [];
  const values = [keyId, orgId];

  if (name !== undefined) {
    values.push(name.trim());
    updates.push(`name = $${values.length}`);
  }
  if (scopes !== undefined && Array.isArray(scopes)) {
    values.push(scopes);
    updates.push(`scopes = $${values.length}`);
  }
  if (rateLimitRpm !== undefined) {
    values.push(Number(rateLimitRpm));
    updates.push(`rate_limit_rpm = $${values.length}`);
  }
  if (workspaceId !== undefined) {
    values.push(workspaceId || null);
    updates.push(`workspace_id = $${values.length}`);
  }

  if (updates.length === 0) throw ApiError.badRequest('No update fields provided.');
  updates.push(`updated_at = now()`);

  const { rows } = await serviceQuery(`
    UPDATE app.api_keys
    SET ${updates.join(', ')}
    WHERE id = $1 AND org_id = $2
    RETURNING id, name, key_prefix, scopes, rate_limit_rpm, workspace_id, updated_at
  `, values);

  if (rows.length === 0) throw ApiError.notFound('API Key not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.api_key_updated',
    targetType: 'api_key',
    targetId: keyId,
    metadata: data,
  });

  return rows[0];
}

async function rotateApiKey(orgId, keyId, actorId) {
  const { rows: keyRows } = await serviceQuery(
    `SELECT * FROM app.api_keys WHERE id = $1 AND org_id = $2`,
    [keyId, orgId]
  );
  if (keyRows.length === 0) throw ApiError.notFound('API Key not found.');
  const oldKey = keyRows[0];

  const prefixType = oldKey.key_secret_prefix || 'anp_live_';
  const randomSecretHex = crypto.randomBytes(24).toString('hex');
  const fullApiKey = `${prefixType}${randomSecretHex}`;
  const keyPrefixDisplay = fullApiKey.slice(0, 16);
  const keyHashStr = crypto.createHash('sha256').update(fullApiKey).digest('hex');
  const keyHashBytes = Buffer.from(keyHashStr, 'hex');

  const { rows } = await serviceQuery(`
    UPDATE app.api_keys
    SET
      key_prefix = $1,
      key_hash = $2,
      key_hash_str = $3,
      is_active = true,
      revoked_at = NULL,
      revoked_reason = NULL,
      updated_at = now()
    WHERE id = $4 AND org_id = $5
    RETURNING id, name, key_prefix, scopes, updated_at
  `, [keyPrefixDisplay, keyHashBytes, keyHashStr, keyId, orgId]);

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.api_key_rotated',
    targetType: 'api_key',
    targetId: keyId,
    metadata: { keyPrefix: keyPrefixDisplay },
  });

  return {
    ...rows[0],
    secret: fullApiKey, // Returned only once!
  };
}

async function revokeApiKey(orgId, keyId, reason, actorId) {
  const { rows } = await serviceQuery(`
    UPDATE app.api_keys
    SET
      is_active = false,
      revoked_at = now(),
      revoked_reason = $3,
      updated_at = now()
    WHERE id = $1 AND org_id = $2
    RETURNING id, name, key_prefix, is_active, revoked_at, revoked_reason
  `, [keyId, orgId, reason || 'Revoked by administrator']);

  if (rows.length === 0) throw ApiError.notFound('API Key not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.api_key_revoked',
    targetType: 'api_key',
    targetId: keyId,
    metadata: { reason },
  });

  return rows[0];
}

async function deleteApiKey(orgId, keyId, actorId) {
  const { rows } = await serviceQuery(`
    DELETE FROM app.api_keys
    WHERE id = $1 AND org_id = $2
    RETURNING id, name
  `, [keyId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('API Key not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.api_key_deleted',
    targetType: 'api_key',
    targetId: keyId,
    metadata: { name: rows[0].name },
  });

  return { success: true, message: `API Key '${rows[0].name}' deleted permanently.` };
}

// =============================================================================
// 2. WEBHOOKS & DISPATCHER
// =============================================================================

async function getWebhookStats(orgId) {
  const { rows: epRows } = await serviceQuery(`
    SELECT
      count(*)::int AS total_endpoints,
      count(*) FILTER (WHERE is_active = true)::int AS active_endpoints,
      count(*) FILTER (WHERE is_active = false)::int AS disabled_endpoints
    FROM app.webhooks
    WHERE org_id = $1
  `, [orgId]);

  const { rows: deliveryRows } = await serviceQuery(`
    SELECT
      count(*)::int AS total_deliveries,
      count(*) FILTER (WHERE d.status = 'delivered')::int AS successful_deliveries,
      count(*) FILTER (WHERE d.status = 'failed')::int AS failed_deliveries,
      count(*) FILTER (WHERE d.status = 'pending' OR d.status = 'retrying')::int AS pending_deliveries,
      COALESCE(AVG(d.latency_ms), 0)::int AS avg_latency_ms
    FROM app.webhook_deliveries d
    JOIN app.webhooks w ON w.id = d.webhook_id
    WHERE w.org_id = $1
  `, [orgId]);

  const ep = epRows[0] || {};
  const del = deliveryRows[0] || {};

  return {
    totalEndpoints: ep.total_endpoints || 0,
    activeEndpoints: ep.active_endpoints || 0,
    disabledEndpoints: ep.disabled_endpoints || 0,
    totalDeliveries: del.total_deliveries || 0,
    successfulDeliveries: del.successful_deliveries || 0,
    failedDeliveries: del.failed_deliveries || 0,
    pendingDeliveries: del.pending_deliveries || 0,
    avgLatencyMs: del.avg_latency_ms || 0,
  };
}

async function listWebhooks(orgId) {
  const { rows } = await serviceQuery(`
    SELECT
      w.id, w.org_id, w.workspace_id, w.url, w.description,
      w.signing_secret, w.event_types, w.is_active, w.retry_limit,
      w.timeout_seconds, w.last_delivery_at, w.last_delivery_status,
      w.created_at, w.updated_at,
      ws.name AS workspace_name,
      (
        SELECT count(*)::int 
        FROM app.webhook_deliveries d 
        WHERE d.webhook_id = w.id
      ) AS total_deliveries,
      (
        SELECT count(*)::int 
        FROM app.webhook_deliveries d 
        WHERE d.webhook_id = w.id AND d.status = 'delivered'
      ) AS successful_deliveries
    FROM app.webhooks w
    LEFT JOIN app.workspaces ws ON ws.id = w.workspace_id
    WHERE w.org_id = $1
    ORDER BY w.created_at DESC
  `, [orgId]);

  return rows.map((r) => ({
    ...r,
    signingSecretMasked: r.signing_secret ? `${r.signing_secret.slice(0, 10)}...` : 'whsec_••••••••',
  }));
}

async function getWebhookDetails(orgId, webhookId) {
  const { rows } = await serviceQuery(`
    SELECT
      w.id, w.org_id, w.workspace_id, w.url, w.description,
      w.signing_secret, w.event_types, w.is_active, w.retry_limit,
      w.timeout_seconds, w.last_delivery_at, w.last_delivery_status,
      w.created_at, w.updated_at,
      ws.name AS workspace_name
    FROM app.webhooks w
    LEFT JOIN app.workspaces ws ON ws.id = w.workspace_id
    WHERE w.id = $1 AND w.org_id = $2
  `, [webhookId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('Webhook endpoint not found.');

  // Fetch last 20 deliveries
  const { rows: deliveries } = await serviceQuery(`
    SELECT id, event_type, status, response_status, latency_ms, attempt_count, max_attempts, error_message, delivered_at, created_at
    FROM app.webhook_deliveries
    WHERE webhook_id = $1
    ORDER BY created_at DESC
    LIMIT 20
  `, [webhookId]);

  return {
    endpoint: rows[0],
    deliveries,
  };
}

async function createWebhook(orgId, data, actorId) {
  const {
    url,
    description = '',
    workspaceId = null,
    eventTypes = ['project.created', 'render.completed'],
    retryLimit = 5,
    timeoutSeconds = 15,
  } = data;

  if (!url || !url.startsWith('http')) {
    throw ApiError.badRequest('A valid HTTP/HTTPS endpoint destination URL is required.');
  }

  // SSRF Protection: Prevent cloud metadata destinations
  if (url.includes('169.254.169.254') || url.includes('metadata.google.internal')) {
    throw ApiError.badRequest('Destination URL targets protected internal cloud metadata.');
  }

  const signingSecret = 'whsec_' + crypto.randomBytes(24).toString('hex');
  const secretHash = crypto.createHash('sha256').update(signingSecret).digest('hex');

  const { rows } = await serviceQuery(`
    INSERT INTO app.webhooks (
      org_id, workspace_id, url, description, signing_secret, signing_secret_hash,
      event_types, is_active, retry_limit, timeout_seconds
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8, $9)
    RETURNING id, org_id, workspace_id, url, description, signing_secret, event_types, is_active, retry_limit, timeout_seconds, created_at
  `, [
    orgId,
    workspaceId,
    url.trim(),
    description.trim(),
    signingSecret,
    Buffer.from(secretHash, 'hex'),
    eventTypes,
    retryLimit || 5,
    timeoutSeconds || 15,
  ]);

  const endpoint = rows[0];

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.webhook_created',
    targetType: 'webhook',
    targetId: endpoint.id,
    metadata: { url, eventTypes },
  });

  return endpoint;
}

async function updateWebhook(orgId, webhookId, data, actorId) {
  const { url, description, eventTypes, isActive, retryLimit, timeoutSeconds, workspaceId } = data;

  const updates = [];
  const values = [webhookId, orgId];

  if (url !== undefined) {
    if (url.includes('169.254.169.254')) throw ApiError.badRequest('Destination URL targets protected metadata.');
    values.push(url.trim());
    updates.push(`url = $${values.length}`);
  }
  if (description !== undefined) {
    values.push(description.trim());
    updates.push(`description = $${values.length}`);
  }
  if (eventTypes !== undefined && Array.isArray(eventTypes)) {
    values.push(eventTypes);
    updates.push(`event_types = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(Boolean(isActive));
    updates.push(`is_active = $${values.length}`);
  }
  if (retryLimit !== undefined) {
    values.push(Number(retryLimit));
    updates.push(`retry_limit = $${values.length}`);
  }
  if (timeoutSeconds !== undefined) {
    values.push(Number(timeoutSeconds));
    updates.push(`timeout_seconds = $${values.length}`);
  }
  if (workspaceId !== undefined) {
    values.push(workspaceId || null);
    updates.push(`workspace_id = $${values.length}`);
  }

  if (updates.length === 0) throw ApiError.badRequest('No update properties specified.');
  updates.push(`updated_at = now()`);

  const { rows } = await serviceQuery(`
    UPDATE app.webhooks
    SET ${updates.join(', ')}
    WHERE id = $1 AND org_id = $2
    RETURNING id, url, description, event_types, is_active, retry_limit, timeout_seconds, updated_at
  `, values);

  if (rows.length === 0) throw ApiError.notFound('Webhook endpoint not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.webhook_updated',
    targetType: 'webhook',
    targetId: webhookId,
    metadata: data,
  });

  return rows[0];
}

async function rotateWebhookSecret(orgId, webhookId, actorId) {
  const newSecret = 'whsec_' + crypto.randomBytes(24).toString('hex');
  const secretHash = crypto.createHash('sha256').update(newSecret).digest('hex');

  const { rows } = await serviceQuery(`
    UPDATE app.webhooks
    SET
      signing_secret = $1,
      signing_secret_hash = $2,
      updated_at = now()
    WHERE id = $3 AND org_id = $4
    RETURNING id, url, signing_secret, updated_at
  `, [newSecret, Buffer.from(secretHash, 'hex'), webhookId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('Webhook endpoint not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.webhook_secret_rotated',
    targetType: 'webhook',
    targetId: webhookId,
    metadata: { endpointUrl: rows[0].url },
  });

  return rows[0];
}

async function deleteWebhook(orgId, webhookId, actorId) {
  const { rows } = await serviceQuery(`
    DELETE FROM app.webhooks
    WHERE id = $1 AND org_id = $2
    RETURNING id, url
  `, [webhookId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('Webhook endpoint not found.');

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.webhook_deleted',
    targetType: 'webhook',
    targetId: webhookId,
    metadata: { url: rows[0].url },
  });

  return { success: true, message: `Webhook endpoint '${rows[0].url}' deleted successfully.` };
}

async function testWebhookEndpoint(orgId, webhookId, eventType = 'project.created', actorId) {
  const { rows } = await serviceQuery(`
    SELECT * FROM app.webhooks WHERE id = $1 AND org_id = $2
  `, [webhookId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('Webhook endpoint not found.');
  const webhook = rows[0];

  const syntheticPayload = {
    event: eventType || 'test.ping',
    timestamp: new Date().toISOString(),
    organizationId: orgId,
    test: true,
    data: {
      id: 'test_ev_' + crypto.randomBytes(6).toString('hex'),
      message: 'AnimatePro developer platform webhook ping test.',
      environment: 'production',
      triggeredByUserId: actorId,
    },
  };

  const payloadString = JSON.stringify(syntheticPayload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signaturePayload = `${timestamp}.${payloadString}`;
  const signature = crypto
    .createHmac('sha256', webhook.signing_secret || 'whsec_default')
    .update(signaturePayload)
    .digest('hex');

  const startTime = Date.now();
  let responseStatus = 200;
  let responseBody = '';
  let status = 'delivered';
  let errorMessage = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (webhook.timeout_seconds || 10) * 1000);

    const res = await fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AnimatePro-Webhook-Dispatcher/2.0',
        'X-AnimatePro-Signature': `t=${timestamp},v1=${signature}`,
        'X-AnimatePro-Timestamp': String(timestamp),
        'X-AnimatePro-Event-Id': `ev_${crypto.randomBytes(8).toString('hex')}`,
      },
      body: payloadString,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    responseStatus = res.status;
    responseBody = (await res.text()).slice(0, 1000);
    if (!res.ok) {
      status = 'failed';
      errorMessage = `Server responded with HTTP ${res.status}`;
    }
  } catch (err) {
    responseStatus = 504;
    status = 'failed';
    errorMessage = err.name === 'AbortError' ? 'Connection timed out' : (err.message || 'Network delivery failure');
    responseBody = JSON.stringify({ error: errorMessage });
  }

  const latencyMs = Date.now() - startTime;

  // Record test delivery in database
  const deliveryRes = await serviceQuery(`
    INSERT INTO app.webhook_deliveries (
      webhook_id, event_type, payload, status, response_status,
      response_body, error_message, latency_ms, attempt_count, delivered_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 1, now())
    RETURNING *
  `, [
    webhookId,
    eventType || 'test.ping',
    syntheticPayload,
    status,
    responseStatus,
    responseBody,
    errorMessage,
    latencyMs,
  ]);

  // Update endpoint last delivery status
  await serviceQuery(`
    UPDATE app.webhooks
    SET last_delivery_at = now(), last_delivery_status = $2
    WHERE id = $1
  `, [webhookId, status]);

  return {
    delivery: deliveryRes.rows[0],
    signatureHeader: `t=${timestamp},v1=${signature}`,
    latencyMs,
  };
}

async function listWebhookDeliveries(orgId, webhookId, filters = {}) {
  const { status, eventType, page = 1, limit = 50 } = filters;
  const conditions = ['w.org_id = $1'];
  const values = [orgId];

  if (webhookId && webhookId !== 'all') {
    values.push(webhookId);
    conditions.push(`d.webhook_id = $${values.length}`);
  }

  if (status && status !== 'all') {
    values.push(status);
    conditions.push(`d.status = $${values.length}`);
  }

  if (eventType && eventType !== 'all') {
    values.push(eventType);
    conditions.push(`d.event_type = $${values.length}`);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countRes = await serviceQuery(`
    SELECT count(*)::int AS total 
    FROM app.webhook_deliveries d
    JOIN app.webhooks w ON w.id = d.webhook_id
    ${whereClause}
  `, values);
  const total = countRes.rows[0]?.total || 0;

  const offset = (Math.max(1, page) - 1) * limit;
  values.push(limit, offset);

  const { rows } = await serviceQuery(`
    SELECT
      d.id, d.webhook_id, d.event_id, d.event_type, d.payload, d.status,
      d.response_status, d.response_body, d.error_message, d.latency_ms,
      d.attempt_count, d.max_attempts, d.delivered_at, d.created_at,
      w.url AS webhook_url, w.description AS webhook_description
    FROM app.webhook_deliveries d
    JOIN app.webhooks w ON w.id = d.webhook_id
    ${whereClause}
    ORDER BY d.created_at DESC
    LIMIT $${values.length - 1} OFFSET $${values.length}
  `, values);

  return {
    deliveries: rows,
    total,
    page: Number(page),
    limit: Number(limit),
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async function retryWebhookDelivery(orgId, deliveryId, actorId) {
  const { rows } = await serviceQuery(`
    SELECT d.*, w.url, w.signing_secret, w.timeout_seconds
    FROM app.webhook_deliveries d
    JOIN app.webhooks w ON w.id = d.webhook_id
    WHERE d.id = $1 AND w.org_id = $2
  `, [deliveryId, orgId]);

  if (rows.length === 0) throw ApiError.notFound('Webhook delivery record not found.');
  const delivery = rows[0];

  const payloadString = JSON.stringify(delivery.payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const signaturePayload = `${timestamp}.${payloadString}`;
  const signature = crypto
    .createHmac('sha256', delivery.signing_secret || 'whsec_default')
    .update(signaturePayload)
    .digest('hex');

  const startTime = Date.now();
  let responseStatus = 200;
  let responseBody = '';
  let status = 'delivered';
  let errorMessage = null;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), (delivery.timeout_seconds || 15) * 1000);

    const res = await fetch(delivery.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AnimatePro-Webhook-Dispatcher/2.0',
        'X-AnimatePro-Signature': `t=${timestamp},v1=${signature}`,
        'X-AnimatePro-Timestamp': String(timestamp),
        'X-AnimatePro-Delivery-Id': delivery.id,
      },
      body: payloadString,
      signal: controller.signal,
    });

    clearTimeout(timeout);
    responseStatus = res.status;
    responseBody = (await res.text()).slice(0, 1000);
    if (!res.ok) {
      status = 'failed';
      errorMessage = `Server responded with HTTP ${res.status}`;
    }
  } catch (err) {
    responseStatus = 504;
    status = 'failed';
    errorMessage = err.message || 'Delivery retry timeout or connection error';
    responseBody = JSON.stringify({ error: errorMessage });
  }

  const latencyMs = Date.now() - startTime;

  const { rows: updatedRows } = await serviceQuery(`
    UPDATE app.webhook_deliveries
    SET
      attempt_count = attempt_count + 1,
      status = $1,
      response_status = $2,
      response_body = $3,
      error_message = $4,
      latency_ms = $5,
      delivered_at = now()
    WHERE id = $6
    RETURNING *
  `, [status, responseStatus, responseBody, errorMessage, latencyMs, deliveryId]);

  await logAction({
    orgId,
    actorUserId: actorId,
    action: 'developer.webhook_delivery_retried',
    targetType: 'webhook_delivery',
    targetId: deliveryId,
    metadata: { status, responseStatus, latencyMs },
  });

  return updatedRows[0];
}

// =============================================================================
// 3. OPENAPI SPECIFICATION & API EXPLORER
// =============================================================================

function generateOpenApiSpec() {
  return {
    openapi: '3.0.3',
    info: {
      title: 'AnimatePro Enterprise API & Developer Platform',
      version: '1.2.0',
      description:
        'The comprehensive RESTful API for AnimatePro 2D Animation Studio. Programmatically create animation scenes, dispatch GPU cloud renders, manage asset media libraries, invoke generative AI keyframing, and stream real-time webhook telemetry.',
      contact: {
        name: 'AnimatePro Developer Support',
        url: 'https://animatepro.com/support',
        email: 'api-support@animatepro.com',
      },
    },
    servers: [
      {
        url: 'http://localhost:4000/api/v1',
        description: 'Local Active API Instance',
      },
      {
        url: 'https://api.animatepro.com/v1',
        description: 'Global Production Cloud Gateway',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'API Key (anp_live_... / anp_test_...)',
          description: 'Authenticate requests using an organization-scoped or workspace-scoped AnimatePro API Key.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'User authentication session token.',
        },
      },
    },
    paths: {
      '/projects': {
        get: {
          summary: 'List Workspace Projects',
          tags: ['Projects'],
          security: [{ ApiKeyAuth: ['projects:read'] }],
          parameters: [
            { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Fuzzy match on title or tags' },
            { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 }, description: 'Number of results per page' },
            { name: 'page', in: 'query', schema: { type: 'integer', default: 1 }, description: 'Page offset' },
          ],
          responses: {
            200: { description: 'Paginated list of animation projects' },
            401: { description: 'Invalid or missing API key' },
            403: { description: 'Missing projects:read permission scope' },
          },
        },
        post: {
          summary: 'Create New Project',
          tags: ['Projects'],
          security: [{ ApiKeyAuth: ['projects:write'] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['title'],
                  properties: {
                    title: { type: 'string', example: 'Product Launch Motion 2026' },
                    fps: { type: 'integer', default: 60 },
                    width: { type: 'integer', default: 1920 },
                    height: { type: 'integer', default: 1080 },
                    durationFrames: { type: 'integer', default: 300 },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: 'Project initialized successfully' },
            400: { description: 'Invalid project dimensions or missing title' },
          },
        },
      },
      '/render/jobs': {
        post: {
          summary: 'Submit Cloud Render & Export Job',
          tags: ['Render Engine'],
          security: [{ ApiKeyAuth: ['renders:write'] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['projectId', 'format'],
                  properties: {
                    projectId: { type: 'string', format: 'uuid' },
                    format: { type: 'string', enum: ['mp4', 'webm', 'gif', 'png_sequence'], default: 'mp4' },
                    resolution: { type: 'string', enum: ['720p', '1080p', '4K'], default: '1080p' },
                    quality: { type: 'string', enum: ['draft', 'standard', 'ultra'], default: 'standard' },
                  },
                },
              },
            },
          },
          responses: {
            202: { description: 'Render job queued for GPU worker cluster' },
            402: { description: 'Monthly render minute quota exhausted' },
          },
        },
      },
      '/assets': {
        get: {
          summary: 'Browse Media Asset Library',
          tags: ['Asset Management'],
          security: [{ ApiKeyAuth: ['assets:read'] }],
          parameters: [
            { name: 'category', in: 'query', schema: { type: 'string', enum: ['all', 'svg', 'audio', 'image'] } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
          ],
          responses: {
            200: { description: 'Asset metadata list and CDN URLs' },
          },
        },
      },
      '/ai/generate': {
        post: {
          summary: 'Invoke Generative Motion Synthesis',
          tags: ['AI Animate & Creative'],
          security: [{ ApiKeyAuth: ['ai:generate'] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['prompt'],
                  properties: {
                    prompt: { type: 'string', example: 'Fluid bouncing slime ball with anticipation and squash' },
                    model: { type: 'string', default: 'AnimateGen-v2' },
                    frameCount: { type: 'integer', default: 60 },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: 'Generated SVG keyframe sequence and easing curves' },
            402: { description: 'Insufficient AI generation credit balance' },
          },
        },
      },
      '/billing/usage/stats': {
        get: {
          summary: 'Retrieve Consumption & Quota Telemetry',
          tags: ['Usage & Billing'],
          security: [{ ApiKeyAuth: ['usage:read'] }],
          responses: {
            200: { description: 'Current quota utilization, AI credits, and render minutes' },
          },
        },
      },
      '/developer/keys': {
        get: {
          summary: 'List Registered API Credentials',
          tags: ['Developer Platform'],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'List of organization API keys' } },
        },
        post: {
          summary: 'Create API Credential',
          tags: ['Developer Platform'],
          security: [{ BearerAuth: [] }],
          responses: { 201: { description: 'Generated credential with one-time secret' } },
        },
      },
      '/developer/webhooks': {
        get: {
          summary: 'List Webhook Endpoints',
          tags: ['Developer Platform'],
          security: [{ BearerAuth: [] }],
          responses: { 200: { description: 'Active webhook subscriptions' } },
        },
      },
    },
  };
}

async function executeApiExplorerRequest(userOrKey, requestData) {
  const { endpoint, method = 'GET', headers = {}, body = null } = requestData;

  if (!endpoint || !endpoint.startsWith('/')) {
    throw ApiError.badRequest('Endpoint must begin with a relative API path like /api/v1/projects.');
  }

  // Security: only allow requests targeting local /api/v1 prefix
  const normalizedPath = endpoint.startsWith('/api/v1') ? endpoint : `/api/v1${endpoint}`;
  const targetUrl = `http://localhost:4000${normalizedPath}`;

  const startTime = Date.now();
  let responseStatus = 200;
  let responseHeaders = {};
  let responseBody = null;

  try {
    const fetchOptions = {
      method: method.toUpperCase(),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'AnimatePro-API-Explorer/1.0',
        ...headers,
      },
    };

    if (['POST', 'PUT', 'PATCH'].includes(method.toUpperCase()) && body) {
      fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const res = await fetch(targetUrl, fetchOptions);
    responseStatus = res.status;
    res.headers.forEach((val, key) => {
      responseHeaders[key] = val;
    });

    const text = await res.text();
    try {
      responseBody = JSON.parse(text);
    } catch {
      responseBody = text;
    }
  } catch (err) {
    responseStatus = 502;
    responseBody = { error: err.message || 'API Explorer execution error' };
  }

  const durationMs = Date.now() - startTime;

  return {
    status: responseStatus,
    durationMs,
    headers: responseHeaders,
    body: responseBody,
    endpoint: normalizedPath,
    method: method.toUpperCase(),
  };
}

// =============================================================================
// 4. RATE LIMITS & QUOTAS
// =============================================================================

async function getRateLimitStats(orgId) {
  // Aggregate from api_request_logs
  const { rows: todayStats } = await serviceQuery(`
    SELECT
      count(*)::int AS requests_today,
      count(*) FILTER (WHERE status_code < 400)::int AS allowed_today,
      count(*) FILTER (WHERE status_code = 429)::int AS rejected_today,
      count(*) FILTER (WHERE status_code >= 500)::int AS server_errors_today,
      count(DISTINCT api_key_id)::int AS active_keys_today
    FROM app.api_request_logs
    WHERE org_id = $1 AND created_at >= date_trunc('day', now())
  `, [orgId]);

  const { rows: monthStats } = await serviceQuery(`
    SELECT
      count(*)::int AS requests_month,
      count(*) FILTER (WHERE status_code = 429)::int AS rejected_month
    FROM app.api_request_logs
    WHERE org_id = $1 AND created_at >= date_trunc('month', now())
  `, [orgId]);

  // Current active plan policy
  const { rows: planPolicy } = await serviceQuery(`
    SELECT p.*
    FROM app.rate_limit_policies p
    WHERE p.scope_type = 'plan' AND p.target_id = 'starter'
    LIMIT 1
  `);

  const t = todayStats[0] || {};
  const m = monthStats[0] || {};
  const pol = planPolicy[0] || { requests_per_minute: 60, monthly_quota: 50000 };

  const quotaUsedPct = pol.monthly_quota > 0
    ? Math.min(100, Math.round(((m.requests_month || 0) / pol.monthly_quota) * 100))
    : 0;

  return {
    requestsToday: t.requests_today || 0,
    allowedToday: t.allowed_today || 0,
    rejectedToday: t.rejected_today || 0,
    serverErrorsToday: t.server_errors_today || 0,
    activeKeysToday: t.active_keys_today || 0,
    requestsThisMonth: m.requests_month || 0,
    rejectedThisMonth: m.rejected_month || 0,
    monthlyQuota: pol.monthly_quota || 50000,
    monthlyQuotaUsedPct: quotaUsedPct,
    currentRpmCeiling: pol.requests_per_minute || 60,
    currentBurstCeiling: pol.burst_limit || 20,
  };
}

async function listRateLimitPolicies() {
  const { rows } = await serviceQuery(`
    SELECT *
    FROM app.rate_limit_policies
    ORDER BY requests_per_minute ASC
  `);
  return rows;
}

async function updateRateLimitPolicy(policyId, data, actorId) {
  const { requestsPerMinute, requestsPerHour, requestsPerDay, monthlyQuota, burstLimit, isActive } = data;

  const updates = [];
  const values = [policyId];

  if (requestsPerMinute !== undefined) {
    values.push(Number(requestsPerMinute));
    updates.push(`requests_per_minute = $${values.length}`);
  }
  if (requestsPerHour !== undefined) {
    values.push(Number(requestsPerHour));
    updates.push(`requests_per_hour = $${values.length}`);
  }
  if (requestsPerDay !== undefined) {
    values.push(Number(requestsPerDay));
    updates.push(`requests_per_day = $${values.length}`);
  }
  if (monthlyQuota !== undefined) {
    values.push(Number(monthlyQuota));
    updates.push(`monthly_quota = $${values.length}`);
  }
  if (burstLimit !== undefined) {
    values.push(Number(burstLimit));
    updates.push(`burst_limit = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(Boolean(isActive));
    updates.push(`is_active = $${values.length}`);
  }

  if (updates.length === 0) throw ApiError.badRequest('No rate-limit properties provided to update.');
  updates.push(`updated_at = now()`);

  const { rows } = await serviceQuery(`
    UPDATE app.rate_limit_policies
    SET ${updates.join(', ')}
    WHERE id = $1
    RETURNING *
  `, values);

  if (rows.length === 0) throw ApiError.notFound('Rate-limit policy not found.');

  await logAction({
    actorUserId: actorId,
    action: 'developer.rate_limit_policy_updated',
    targetType: 'rate_limit_policy',
    targetId: policyId,
    metadata: data,
  });

  return rows[0];
}

async function getOrgRateLimitUsage(orgId, timeRange = '7d') {
  const interval = timeRange === '24h' ? '24 hours' : timeRange === '30d' ? '30 days' : '7 days';

  // Time-series breakdown
  const { rows: timeline } = await serviceQuery(`
    SELECT
      date_trunc('hour', created_at) AS time_bucket,
      count(*)::int AS total_requests,
      count(*) FILTER (WHERE status_code < 400)::int AS successful_requests,
      count(*) FILTER (WHERE status_code = 429)::int AS throttled_requests,
      COALESCE(AVG(duration_ms), 0)::int AS avg_duration_ms
    FROM app.api_request_logs
    WHERE org_id = $1 AND created_at >= now() - $2::interval
    GROUP BY date_trunc('hour', created_at)
    ORDER BY time_bucket ASC
  `, [orgId, interval]);

  // Breakdown by endpoint
  const { rows: topEndpoints } = await serviceQuery(`
    SELECT
      endpoint,
      method,
      count(*)::int AS request_count,
      count(*) FILTER (WHERE status_code = 429)::int AS throttled_count,
      COALESCE(AVG(duration_ms), 0)::int AS avg_latency_ms
    FROM app.api_request_logs
    WHERE org_id = $1 AND created_at >= now() - $2::interval
    GROUP BY endpoint, method
    ORDER BY request_count DESC
    LIMIT 10
  `, [orgId, interval]);

  // Breakdown by API key
  const { rows: topKeys } = await serviceQuery(`
    SELECT
      k.id, k.name, k.key_prefix,
      count(l.id)::int AS request_count,
      count(l.id) FILTER (WHERE l.status_code = 429)::int AS throttled_count
    FROM app.api_request_logs l
    JOIN app.api_keys k ON k.id = l.api_key_id
    WHERE l.org_id = $1 AND l.created_at >= now() - $2::interval
    GROUP BY k.id, k.name, k.key_prefix
    ORDER BY request_count DESC
    LIMIT 10
  `, [orgId, interval]);

  return {
    timeRange,
    timeline,
    topEndpoints,
    topKeys,
  };
}

module.exports = {
  SUPPORTED_SCOPES,
  SUPPORTED_EVENTS,

  // API Keys
  getApiKeyStats,
  listApiKeys,
  getApiKeyDetails,
  createApiKey,
  updateApiKey,
  rotateApiKey,
  revokeApiKey,
  deleteApiKey,

  // Webhooks
  getWebhookStats,
  listWebhooks,
  getWebhookDetails,
  createWebhook,
  updateWebhook,
  rotateWebhookSecret,
  deleteWebhook,
  testWebhookEndpoint,
  listWebhookDeliveries,
  retryWebhookDelivery,

  // OpenAPI & Docs
  generateOpenApiSpec,
  executeApiExplorerRequest,

  // Rate Limits & Quotas
  getRateLimitStats,
  listRateLimitPolicies,
  updateRateLimitPolicy,
  getOrgRateLimitUsage,
};
