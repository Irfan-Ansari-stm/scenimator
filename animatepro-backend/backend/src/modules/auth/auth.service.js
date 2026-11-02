const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { signAccessToken } = require('../../utils/jwt');
const { generateRawToken, sha256 } = require('../../utils/tokens');
const { encryptField, decryptField } = require('../../utils/crypto');
const { authenticator } = require('otplib');
const env = require('../../config/env');

const REFRESH_TTL_MS = env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60) || 'org';
}

/** Creates a brand-new organization + user + credentials + owner membership
 *  + a Starter subscription, all inside one service-context transaction
 *  (org creation cannot be tenant-scoped to itself — see 001_core.sql RLS
 *  policy on app.organizations, and the smoke test that documents this). */
async function signup({ email, password, displayName, organizationName }) {
  return withTransaction({ service: true }, async (client) => {
    const existing = await client.query(`SELECT id FROM app.users WHERE email = $1 AND deleted_at IS NULL`, [email]);
    if (existing.rows.length > 0) throw ApiError.conflict('An account with this email already exists.');

    const orgName = organizationName || `${displayName}'s Workspace`;
    let slugBase = slugify(orgName);
    let slug = slugBase;
    for (let i = 1; i <= 5; i++) {
      const clash = await client.query(`SELECT 1 FROM app.organizations WHERE slug = $1 AND deleted_at IS NULL`, [slug]);
      if (clash.rows.length === 0) break;
      slug = `${slugBase}-${i}`;
    }

    const org = await client.query(
      `INSERT INTO app.organizations (name, slug) VALUES ($1, $2) RETURNING *`,
      [orgName, slug]
    );

    const user = await client.query(
      `INSERT INTO app.users (email, display_name) VALUES ($1, $2) RETURNING *`,
      [email, displayName]
    );

    const passwordHash = await hashPassword(password);
    await client.query(
      `INSERT INTO app.user_credentials (user_id, password_hash, password_updated_at) VALUES ($1, $2, now())`,
      [user.rows[0].id, passwordHash]
    );

    await client.query(
      `INSERT INTO app.organization_members (org_id, user_id, role, joined_at) VALUES ($1, $2, 'owner', now())`,
      [org.rows[0].id, user.rows[0].id]
    );

    const plan = await client.query(`SELECT id FROM app.plans WHERE key = 'starter'`);
    if (plan.rows.length > 0) {
      await client.query(
        `INSERT INTO app.subscriptions (org_id, plan_id, status, current_period_start, current_period_end)
         VALUES ($1, $2, 'active', now(), now() + interval '30 days')`,
        [org.rows[0].id, plan.rows[0].id]
      );
    }

    // Assign default 'user' role in RBAC
    const defaultRole = await client.query(`SELECT id FROM app.roles WHERE slug = 'user'`);
    if (defaultRole.rows.length > 0) {
      await client.query(
        `INSERT INTO app.user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [user.rows[0].id, defaultRole.rows[0].id]
      );
    }

    // Email verification token (in production this is emailed, not returned;
    // returned here so this reference backend is fully testable end-to-end
    // without a mail provider wired up).
    const rawToken = generateRawToken();
    await client.query(
      `INSERT INTO app.verification_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, 'email_verification', $2, now() + interval '24 hours')`,
      [user.rows[0].id, sha256(rawToken)]
    );

    return {
      user: sanitizeUser(user.rows[0]),
      organization: org.rows[0],
      emailVerificationToken: rawToken,
    };
  });
}

async function login({ email, password, mfaCode }, meta) {
  return withTransaction({ service: true }, async (client) => {
    const userResult = await client.query(`SELECT * FROM app.users WHERE email = $1 AND deleted_at IS NULL`, [email]);
    if (userResult.rows.length === 0) throw ApiError.unauthorized('Invalid email or password.');
    const user = userResult.rows[0];

    if (!user.is_active) throw ApiError.forbidden('This account has been deactivated.');

    const credResult = await client.query(`SELECT * FROM app.user_credentials WHERE user_id = $1`, [user.id]);
    const cred = credResult.rows[0];

    if (cred?.locked_until && new Date(cred.locked_until) > new Date()) {
      throw ApiError.forbidden('Account temporarily locked due to repeated failed login attempts. Try again later.');
    }

    const validPassword = await verifyPassword(password, cred?.password_hash);
    if (!validPassword) {
      if (cred) {
        const failedCount = cred.failed_login_count + 1;
        const lockUntil = failedCount >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCKOUT_MS) : null;
        await client.query(
          `UPDATE app.user_credentials SET failed_login_count = $1, locked_until = $2 WHERE user_id = $3`,
          [failedCount, lockUntil, user.id]
        );
      }
      throw ApiError.unauthorized('Invalid email or password.');
    }

    if (cred?.mfa_enabled) {
      if (!mfaCode) throw new ApiError(401, 'MFA code required.', { mfaRequired: true });
      const secret = decryptField(cred.mfa_secret_encrypted);
      const validCode = authenticator.check(mfaCode, secret);
      if (!validCode) throw ApiError.unauthorized('Invalid MFA code.');
    }

    await client.query(
      `UPDATE app.user_credentials SET failed_login_count = 0, locked_until = NULL WHERE user_id = $1`,
      [user.id]
    );
    await client.query(`UPDATE app.users SET last_login_at = now() WHERE id = $1`, [user.id]);

    const { accessToken, refreshToken } = await issueSession(client, user, meta);
    const { fetchUserRbac } = require('../../middleware/rbac');
    const rbac = await fetchUserRbac(user.id);
    return {
      user: {
        ...sanitizeUser(user),
        roles: rbac?.roles || [],
        permissions: rbac?.permissions || [],
        isSuperAdmin: rbac?.isSuperAdmin || false,
      },
      accessToken,
      refreshToken,
    };
  });
}

async function issueSession(client, user, meta = {}) {
  const rawRefresh = generateRawToken();
  await client.query(
    `INSERT INTO app.sessions (user_id, refresh_token_hash, user_agent, ip_address, expires_at)
     VALUES ($1, $2, $3, $4, now() + ($5 || ' milliseconds')::interval)`,
    [user.id, sha256(rawRefresh), meta.userAgent || null, meta.ip || null, REFRESH_TTL_MS]
  );
  const accessToken = signAccessToken({ sub: user.id, email: user.email });
  return { accessToken, refreshToken: rawRefresh };
}

async function refresh(rawRefreshToken, meta) {
  return withTransaction({ service: true }, async (client) => {
    const tokenHash = sha256(rawRefreshToken);
    const { rows } = await client.query(
      `SELECT s.*, u.email, u.is_active, u.deleted_at
       FROM app.sessions s JOIN app.users u ON u.id = s.user_id
       WHERE s.refresh_token_hash = $1`,
      [tokenHash]
    );
    if (rows.length === 0) throw ApiError.unauthorized('Invalid refresh token.');
    const session = rows[0];

    const ROTATION_GRACE_MS = 15000;
    const isRecentlyRevoked = session.revoked_at && (Date.now() - new Date(session.revoked_at).getTime() < ROTATION_GRACE_MS);

    if (new Date(session.expires_at) < new Date() || (session.revoked_at && !isRecentlyRevoked)) {
      throw ApiError.unauthorized('Refresh token expired or revoked. Please log in again.');
    }
    if (!session.is_active || session.deleted_at) {
      throw ApiError.forbidden('This account is no longer active.');
    }

    if (isRecentlyRevoked) {
      const accessToken = signAccessToken({ sub: session.user_id, email: session.email });
      return { accessToken, refreshToken: rawRefreshToken };
    }

    // Rotate: revoke the used token and issue a brand-new one, so a stolen
    // refresh token can only ever be replayed once before detection.
    await client.query(`UPDATE app.sessions SET revoked_at = now() WHERE id = $1`, [session.id]);

    const rawRefresh = generateRawToken();
    await client.query(
      `INSERT INTO app.sessions (user_id, refresh_token_hash, user_agent, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, now() + ($5 || ' milliseconds')::interval)`,
      [session.user_id, sha256(rawRefresh), meta.userAgent || null, meta.ip || null, REFRESH_TTL_MS]
    );

    const accessToken = signAccessToken({ sub: session.user_id, email: session.email });
    return { accessToken, refreshToken: rawRefresh };
  });
}

async function logout(rawRefreshToken) {
  await serviceQuery(
    `UPDATE app.sessions SET revoked_at = now() WHERE refresh_token_hash = $1 AND revoked_at IS NULL`,
    [sha256(rawRefreshToken)]
  );
}

async function forgotPassword(email) {
  return withTransaction({ service: true }, async (client) => {
    const { rows } = await client.query(`SELECT id FROM app.users WHERE email = $1 AND deleted_at IS NULL`, [email]);
    // Deliberately do not reveal whether the email exists.
    if (rows.length === 0) return { sent: true };

    const rawToken = generateRawToken();
    await client.query(
      `INSERT INTO app.verification_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, 'password_reset', $2, now() + ($3 || ' milliseconds')::interval)`,
      [rows[0].id, sha256(rawToken), RESET_TOKEN_TTL_MS]
    );
    // In production this token is emailed; returned here for testability.
    return { sent: true, resetToken: rawToken };
  });
}

async function resetPassword(rawToken, newPassword) {
  return withTransaction({ service: true }, async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM app.verification_tokens
       WHERE token_hash = $1 AND purpose = 'password_reset' AND consumed_at IS NULL AND expires_at > now()`,
      [sha256(rawToken)]
    );
    if (rows.length === 0) throw ApiError.badRequest('This reset link is invalid or has expired.');
    const tokenRow = rows[0];

    const passwordHash = await hashPassword(newPassword);
    await client.query(
      `UPDATE app.user_credentials SET password_hash = $1, password_updated_at = now(), failed_login_count = 0, locked_until = NULL
       WHERE user_id = $2`,
      [passwordHash, tokenRow.user_id]
    );
    await client.query(`UPDATE app.verification_tokens SET consumed_at = now() WHERE id = $1`, [tokenRow.id]);
    // Defense in depth: invalidate every existing session on password reset.
    await client.query(`UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [tokenRow.user_id]);
    return { success: true };
  });
}

async function verifyEmail(rawToken) {
  return withTransaction({ service: true }, async (client) => {
    const { rows } = await client.query(
      `SELECT * FROM app.verification_tokens
       WHERE token_hash = $1 AND purpose = 'email_verification' AND consumed_at IS NULL AND expires_at > now()`,
      [sha256(rawToken)]
    );
    if (rows.length === 0) throw ApiError.badRequest('This verification link is invalid or has expired.');
    await client.query(`UPDATE app.users SET email_verified_at = now() WHERE id = $1`, [rows[0].user_id]);
    await client.query(`UPDATE app.verification_tokens SET consumed_at = now() WHERE id = $1`, [rows[0].id]);
    return { success: true };
  });
}

async function mfaEnrollStart(userId, email) {
  const secret = authenticator.generateSecret();
  const otpauthUrl = authenticator.keyuri(email, 'AnimatePro', secret);
  // Stored immediately (encrypted) but mfa_enabled stays false until the
  // user proves possession via mfaEnrollVerify — otherwise a dropped
  // enrollment flow could lock a user in a half-enabled state.
  await serviceQuery(
    `INSERT INTO app.user_credentials (user_id, mfa_secret_encrypted)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET mfa_secret_encrypted = EXCLUDED.mfa_secret_encrypted`,
    [userId, encryptField(secret)]
  );
  return { secret, otpauthUrl };
}

async function mfaEnrollVerify(userId, code) {
  return withTransaction({ service: true }, async (client) => {
    const { rows } = await client.query(`SELECT mfa_secret_encrypted FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (rows.length === 0 || !rows[0].mfa_secret_encrypted) {
      throw ApiError.badRequest('No MFA enrollment in progress. Start enrollment first.');
    }
    const secret = decryptField(rows[0].mfa_secret_encrypted);
    if (!authenticator.check(code, secret)) throw ApiError.badRequest('Invalid code.');

    await client.query(
      `UPDATE app.user_credentials SET mfa_enabled = true, mfa_enrolled_at = now() WHERE user_id = $1`,
      [userId]
    );

    // Generate recovery codes, returned once in plaintext, stored hashed.
    const codes = Array.from({ length: 8 }, () => generateRawToken(5).toUpperCase().slice(0, 10));
    for (const code of codes) {
      await client.query(
        `INSERT INTO app.mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)`,
        [userId, sha256(code)]
      );
    }
    return { recoveryCodes: codes };
  });
}

async function mfaDisable(userId) {
  await withTransaction({ service: true }, async (client) => {
    await client.query(
      `UPDATE app.user_credentials SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL WHERE user_id = $1`,
      [userId]
    );
    await client.query(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);
  });
}

async function changePassword(userId, currentPassword, newPassword) {
  return withTransaction({ service: true }, async (client) => {
    const credRes = await client.query('SELECT password_hash FROM app.user_credentials WHERE user_id = $1', [userId]);
    if (credRes.rows.length === 0) throw ApiError.badRequest('User credentials not found.');
    const valid = await verifyPassword(currentPassword, credRes.rows[0].password_hash);
    if (!valid) throw ApiError.badRequest('Current password does not match.');

    const newHash = await hashPassword(newPassword);
    await client.query(
      `UPDATE app.user_credentials SET password_hash = $1, password_updated_at = now() WHERE user_id = $2`,
      [newHash, userId]
    );

    // Revoke old sessions except possibly current
    await client.query(
      `UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`,
      [userId]
    );

    return { success: true, message: 'Password changed successfully.' };
  });
}

function sanitizeUser(user) {
  const { id, email, display_name, avatar_url, email_verified_at, created_at } = user;
  return { id, email, displayName: display_name, avatarUrl: avatar_url, emailVerified: !!email_verified_at, createdAt: created_at };
}

module.exports = {
  signup, login, refresh, logout, forgotPassword, resetPassword, verifyEmail,
  mfaEnrollStart, mfaEnrollVerify, mfaDisable, sanitizeUser, changePassword,
};
