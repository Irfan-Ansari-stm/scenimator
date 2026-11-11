/**
 * API Key Authentication & Rate Limiting Middleware
 * Authenticates requests carrying Bearer anp_live_... or anp_test_...
 * Enforces key-specific RPM quotas and logs API requests.
 */

const crypto = require('crypto');
const { serviceQuery } = require('../db/context');

async function apiKeyAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const xApiKey = req.headers['x-api-key'];

  let token = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (xApiKey) {
    token = String(xApiKey).trim();
  }

  // If no API Key token provided or it's a standard JWT token, pass through to next auth middleware
  if (!token || (!token.startsWith('anp_live_') && !token.startsWith('anp_test_') && !token.startsWith('anp_pat_'))) {
    return next();
  }

  const startTime = Date.now();
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

  // Handle Personal API Tokens (anp_pat_...)
  if (token.startsWith('anp_pat_')) {
    try {
      const { rows } = await serviceQuery(`
        SELECT p.*, u.email, u.display_name, u.is_platform_admin, u.is_active
        FROM app.personal_api_tokens p
        JOIN app.users u ON u.id = p.user_id
        WHERE p.token_hash = $1
        LIMIT 1
      `, [tokenHash]);

      if (rows.length === 0) {
        return res.status(401).json({
          error: { message: 'Invalid Personal API Token provided.', code: 'INVALID_API_TOKEN' },
        });
      }

      const pat = rows[0];

      if (pat.revoked_at) {
        return res.status(401).json({
          error: { message: `Personal API Token has been revoked: ${pat.revoked_reason || 'Access terminated by user'}`, code: 'API_TOKEN_REVOKED' },
        });
      }

      if (pat.expires_at && new Date(pat.expires_at) < new Date()) {
        return res.status(401).json({
          error: { message: 'Personal API Token has expired.', code: 'API_TOKEN_EXPIRED' },
        });
      }

      if (!pat.is_active) {
        return res.status(403).json({
          error: { message: 'User account is deactivated.', code: 'USER_DEACTIVATED' },
        });
      }

      // Resolve user's organization context
      const { rows: memRows } = await serviceQuery(
        `SELECT org_id FROM app.organization_members WHERE user_id = $1 LIMIT 1`,
        [pat.user_id]
      );
      const orgId = memRows[0]?.org_id || null;

      req.user = {
        id: pat.user_id,
        email: pat.email,
        displayName: pat.display_name,
        isPlatformAdmin: Boolean(pat.is_platform_admin),
        scopes: pat.scopes || [],
        isPersonalApiToken: true,
        tokenId: pat.id,
        orgId
      };

      // Asynchronously update last_used_at and log telemetry
      serviceQuery(`UPDATE app.personal_api_tokens SET last_used_at = now() WHERE id = $1`, [pat.id]).catch(() => {});

      res.on('finish', () => {
        serviceQuery(`
          INSERT INTO app.personal_api_token_usage (
            token_id, user_id, endpoint, method, status_code, ip_address, user_agent, response_time_ms
          ) VALUES ($1, $2, $3, $4, $5, $6::inet, $7, $8)
        `, [
          pat.id,
          pat.user_id,
          req.originalUrl || req.url,
          req.method,
          res.statusCode,
          req.ip && req.ip !== '::1' ? req.ip : '127.0.0.1',
          req.headers['user-agent'] || 'Unknown Client',
          Date.now() - startTime
        ]).catch(() => {});
      });

      return next();
    } catch (err) {
      console.error('Personal API Token authentication error:', err);
      return res.status(500).json({ error: { message: 'Authentication processing failed.' } });
    }
  }

  try {
    const { rows } = await serviceQuery(`
      SELECT k.*, o.name AS org_name
      FROM app.api_keys k
      JOIN app.organizations o ON o.id = k.org_id
      WHERE k.key_hash_str = $1 OR k.key_hash = $2
      LIMIT 1
    `, [tokenHash, Buffer.from(tokenHash, 'hex')]);

    if (rows.length === 0) {
      return res.status(401).json({
        error: { message: 'Invalid API Key credential provided.', code: 'INVALID_API_KEY' },
      });
    }

    const key = rows[0];

    // Check revocation
    if (!key.is_active || key.revoked_at) {
      return res.status(401).json({
        error: {
          message: `API Key revoked: ${key.revoked_reason || 'Access terminated by administrator'}`,
          code: 'API_KEY_REVOKED',
        },
      });
    }

    // Check expiration
    if (key.expires_at && new Date(key.expires_at) < new Date()) {
      return res.status(401).json({
        error: { message: 'API Key credential has expired.', code: 'API_KEY_EXPIRED' },
      });
    }

    // Rate limiting: count requests in last 60 seconds
    const rateLimitRpm = key.rate_limit_rpm || 120;
    const { rows: countRows } = await serviceQuery(`
      SELECT count(*)::int AS count_last_minute
      FROM app.api_request_logs
      WHERE api_key_id = $1 AND created_at >= now() - INTERVAL '1 minute'
    `, [key.id]);

    const requestsLastMinute = countRows[0]?.count_last_minute || 0;
    const remaining = Math.max(0, rateLimitRpm - requestsLastMinute);

    res.setHeader('RateLimit-Limit', rateLimitRpm);
    res.setHeader('RateLimit-Remaining', remaining);
    res.setHeader('RateLimit-Reset', 60);

    if (requestsLastMinute >= rateLimitRpm) {
      res.setHeader('Retry-After', 60);

      // Log throttled request
      await serviceQuery(`
        INSERT INTO app.api_request_logs (
          api_key_id, org_id, endpoint, method, status_code, duration_ms, ip_address, user_agent, error_message
        )
        VALUES ($1, $2, $3, $4, 429, $5, $6, $7, $8)
      `, [
        key.id,
        key.org_id,
        req.originalUrl || req.url,
        req.method,
        Date.now() - startTime,
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || '',
        `Rate limit ceiling exceeded (${rateLimitRpm} req/min)`,
      ]);

      return res.status(429).json({
        error: {
          message: `API rate limit of ${rateLimitRpm} requests per minute exceeded. Please retry after 60 seconds.`,
          code: 'RATE_LIMIT_EXCEEDED',
          retryAfter: 60,
        },
      });
    }

    // Update last_used timestamp asynchronously
    serviceQuery(`
      UPDATE app.api_keys
      SET last_used_at = now(), last_used_ip = $2
      WHERE id = $1
    `, [key.id, req.ip || '127.0.0.1']).catch(() => {});

    // Attach authenticated context
    req.apiKey = key;
    req.orgId = key.org_id;
    req.workspaceId = key.workspace_id;
    req.user = {
      id: key.created_by,
      orgId: key.org_id,
      isApiKey: true,
      apiKeyId: key.id,
      scopes: key.scopes || [],
      permissions: key.scopes || [],
    };
    req.permissions = key.scopes || [];

    // Intercept finish to record telemetry in app.api_request_logs
    res.on('finish', () => {
      const durationMs = Date.now() - startTime;
      const statusCode = res.statusCode;
      serviceQuery(`
        INSERT INTO app.api_request_logs (
          api_key_id, org_id, endpoint, method, status_code, duration_ms, ip_address, user_agent
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [
        key.id,
        key.org_id,
        req.originalUrl || req.url,
        req.method,
        statusCode,
        durationMs,
        req.ip || '127.0.0.1',
        req.headers['user-agent'] || '',
      ]).catch(() => {});
    });

    next();
  } catch (err) {
    console.error('API Key authentication error:', err);
    return res.status(500).json({
      error: { message: 'Internal API authentication error', code: 'AUTH_ERROR' },
    });
  }
}

function requireScope(requiredScope) {
  return (req, res, next) => {
    // Platform super admins and platform admins bypass key scope check
    if (req.user?.isSuperAdmin || req.user?.isPlatformAdmin) {
      return next();
    }

    // If request was authenticated via API Key, verify scope
    if (req.apiKey) {
      const scopes = req.apiKey.scopes || [];
      if (!scopes.includes(requiredScope) && !scopes.includes('*')) {
        return res.status(403).json({
          error: {
            message: `Forbidden: API Key lacks required permission scope '${requiredScope}'.`,
            code: 'INSUFFICIENT_SCOPE',
            requiredScope,
          },
        });
      }
    }

    next();
  };
}

module.exports = {
  apiKeyAuth,
  requireScope,
};
