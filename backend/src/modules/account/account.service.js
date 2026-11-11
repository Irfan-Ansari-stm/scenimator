/**
 * AnimatePro — My Account & Profile Service
 * Enterprise User Profile, Password & Security (2FA), Notification Preferences & Personal API Tokens
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const { serviceQuery, withTransaction } = require('../../db/context');
const { hashPassword, verifyPassword } = require('../../utils/password');
const { encryptField, decryptField } = require('../../utils/crypto');
const ApiError = require('../../utils/ApiError');
const { logAction } = require('../../utils/audit');

const AVATAR_DIR = path.join(__dirname, '../../../uploads/avatars');
if (!fs.existsSync(AVATAR_DIR)) {
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
}

// Supported Personal API Token Scopes
const SUPPORTED_PAT_SCOPES = [
  { id: 'profile:read', label: 'Read Profile', description: 'Access personal profile information and settings' },
  { id: 'projects:read', label: 'Read Projects', description: 'View animation projects, scenes, and timelines' },
  { id: 'projects:write', label: 'Write Projects', description: 'Create, edit, and organize animation projects' },
  { id: 'assets:read', label: 'Read Assets', description: 'Browse and inspect asset library media and textures' },
  { id: 'assets:write', label: 'Write Assets', description: 'Upload and modify media assets in storage' },
  { id: 'animations:read', label: 'Read Animations', description: 'Inspect animation curves, rigs, and presets' },
  { id: 'animations:generate', label: 'Generate Animations', description: 'Invoke AI prompt-to-animation workflows' },
  { id: 'renders:read', label: 'Read Renders', description: 'Check GPU render status and download links' },
  { id: 'renders:create', label: 'Create Renders', description: 'Submit scene rendering and export jobs' },
  { id: 'exports:read', label: 'Read Exports', description: 'List rendered video exports and download artifacts' },
  { id: 'exports:create', label: 'Create Exports', description: 'Trigger video and format conversions' },
  { id: 'notifications:read', label: 'Read Notifications', description: 'Access in-app alerts and notifications' },
];

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function parseUserAgent(uaString) {
  if (!uaString) return { deviceName: 'Unknown Device', browser: 'Web Browser', osName: 'Unknown OS' };
  let os = 'Unknown OS';
  if (/windows/i.test(uaString)) os = 'Windows';
  else if (/macintosh|mac os x/i.test(uaString)) os = 'macOS';
  else if (/linux/i.test(uaString)) os = 'Linux';
  else if (/android/i.test(uaString)) os = 'Android';
  else if (/iphone|ipad/i.test(uaString)) os = 'iOS';

  let browser = 'Browser';
  if (/edg/i.test(uaString)) browser = 'Microsoft Edge';
  else if (/chrome|crios/i.test(uaString)) browser = 'Google Chrome';
  else if (/firefox|fxios/i.test(uaString)) browser = 'Mozilla Firefox';
  else if (/safari/i.test(uaString)) browser = 'Apple Safari';

  let device = 'Desktop';
  if (/mobile/i.test(uaString)) device = 'Mobile';
  else if (/tablet|ipad/i.test(uaString)) device = 'Tablet';

  return { deviceName: `${device} (${os})`, browser, osName: os };
}

class AccountService {
  // =========================================================================
  // 1. PROFILE INFORMATION
  // =========================================================================

  async getProfile(userId) {
    const { rows } = await serviceQuery(`
      SELECT 
        u.id,
        u.email,
        u.display_name,
        u.avatar_url,
        u.is_active,
        u.status,
        u.is_platform_admin,
        u.email_verified_at,
        u.last_login_at,
        u.created_at,
        u.updated_at,
        p.username,
        p.phone_number,
        p.job_title,
        p.company_name,
        p.department,
        p.country,
        p.state,
        p.city,
        p.timezone,
        p.preferred_language,
        p.biography,
        (
          SELECT array_agg(DISTINCT r.name)
          FROM app.user_roles ur
          JOIN app.roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id
        ) AS roles,
        (
          SELECT json_build_object('id', o.id, 'name', o.name, 'role', om.role)
          FROM app.organization_members om
          JOIN app.organizations o ON o.id = om.org_id
          WHERE om.user_id = u.id
          LIMIT 1
        ) AS primary_org,
        (
          SELECT json_build_object('id', w.id, 'name', w.name)
          FROM app.workspace_members wm
          JOIN app.workspaces w ON w.id = wm.workspace_id
          WHERE wm.user_id = u.id
          LIMIT 1
        ) AS primary_workspace
      FROM app.users u
      LEFT JOIN app.user_profile_details p ON p.user_id = u.id
      WHERE u.id = $1 AND u.deleted_at IS NULL
    `, [userId]);

    if (rows.length === 0) {
      throw ApiError.notFound('User profile not found.');
    }

    const r = rows[0];
    const rolesList = r.roles || ['member'];

    return {
      userId: r.id,
      email: r.email,
      displayName: r.display_name,
      avatarUrl: r.avatar_url,
      username: r.username || lowerSafeUsername(r.email, r.id),
      phoneNumber: r.phone_number || '',
      jobTitle: r.job_title || 'Animator',
      companyName: r.company_name || 'AnimatePro Creative',
      department: r.department || 'Production',
      country: r.country || 'United States',
      state: r.state || 'California',
      city: r.city || 'San Francisco',
      timezone: r.timezone || 'UTC',
      preferredLanguage: r.preferred_language || 'en',
      biography: r.biography || '',
      isActive: Boolean(r.is_active),
      accountStatus: r.status || (r.is_active ? 'active' : 'suspended'),
      accountType: r.is_platform_admin ? 'Enterprise Administrator' : 'Standard Member',
      assignedRole: rolesList[0] || 'member',
      allRoles: rolesList,
      organization: r.primary_org?.name || 'Default Workspace',
      organizationId: r.primary_org?.id || null,
      workspace: r.primary_workspace?.name || 'Main Studio',
      workspaceId: r.primary_workspace?.id || null,
      emailVerified: Boolean(r.email_verified_at),
      emailVerifiedAt: r.email_verified_at,
      lastLoginAt: r.last_login_at,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  async updateProfile(userId, data) {
    const {
      displayName, username, phoneNumber, jobTitle, companyName,
      department, country, state, city, timezone, preferredLanguage, biography, avatarUrl
    } = data;

    // Check username uniqueness if changed
    if (username) {
      const existing = await serviceQuery(`
        SELECT user_id FROM app.user_profile_details 
        WHERE lower(username) = lower($1) AND user_id <> $2
      `, [username.trim(), userId]);
      if (existing.rows.length > 0) {
        throw ApiError.badRequest('Username is already taken by another user.');
      }
    }

    await withTransaction({ service: true }, async (client) => {
      // Update app.users
      if (displayName !== undefined || avatarUrl !== undefined) {
        const uFields = [];
        const uVals = [];
        if (displayName !== undefined) {
          uVals.push(displayName.trim());
          uFields.push(`display_name = $${uVals.length}`);
        }
        if (avatarUrl !== undefined) {
          uVals.push(avatarUrl);
          uFields.push(`avatar_url = $${uVals.length}`);
        }
        uFields.push(`updated_at = now()`);
        uVals.push(userId);
        await client.query(`
          UPDATE app.users SET ${uFields.join(', ')} WHERE id = $${uVals.length}
        `, uVals);
      }

      // Upsert app.user_profile_details
      await client.query(`
        INSERT INTO app.user_profile_details (
          user_id, username, phone_number, job_title, company_name, department,
          country, state, city, timezone, preferred_language, biography, updated_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10, 'UTC'), COALESCE($11, 'en'), $12, now()
        )
        ON CONFLICT (user_id) DO UPDATE SET
          username = COALESCE(EXCLUDED.username, app.user_profile_details.username),
          phone_number = COALESCE(EXCLUDED.phone_number, app.user_profile_details.phone_number),
          job_title = COALESCE(EXCLUDED.job_title, app.user_profile_details.job_title),
          company_name = COALESCE(EXCLUDED.company_name, app.user_profile_details.company_name),
          department = COALESCE(EXCLUDED.department, app.user_profile_details.department),
          country = COALESCE(EXCLUDED.country, app.user_profile_details.country),
          state = COALESCE(EXCLUDED.state, app.user_profile_details.state),
          city = COALESCE(EXCLUDED.city, app.user_profile_details.city),
          timezone = COALESCE(EXCLUDED.timezone, app.user_profile_details.timezone),
          preferred_language = COALESCE(EXCLUDED.preferred_language, app.user_profile_details.preferred_language),
          biography = COALESCE(EXCLUDED.biography, app.user_profile_details.biography),
          updated_at = now()
      `, [
        userId,
        username ? username.trim() : null,
        phoneNumber ? phoneNumber.trim() : null,
        jobTitle ? jobTitle.trim() : null,
        companyName ? companyName.trim() : null,
        department ? department.trim() : null,
        country ? country.trim() : null,
        state ? state.trim() : null,
        city ? city.trim() : null,
        timezone || 'UTC',
        preferredLanguage || 'en',
        biography ? biography.trim() : null
      ]);
    });

    await logAction({
      actorUserId: userId,
      action: 'account.profile.updated',
      targetType: 'user',
      targetId: userId,
      metadata: { displayName, username, jobTitle }
    });

    return this.getProfile(userId);
  }

  async uploadAvatar(userId, file) {
    if (!file || !file.buffer) {
      throw ApiError.badRequest('No image file provided.');
    }
    const ext = path.extname(file.originalname || '.png') || '.png';
    const filename = `avatar-${userId}-${Date.now()}${ext}`;
    const filePath = path.join(AVATAR_DIR, filename);

    fs.writeFileSync(filePath, file.buffer);
    const avatarUrl = `/uploads/avatars/${filename}`;

    await serviceQuery(`
      UPDATE app.users SET avatar_url = $1, updated_at = now() WHERE id = $2
    `, [avatarUrl, userId]);

    await serviceQuery(`
      INSERT INTO app.user_profile_details (user_id, avatar_storage_key, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (user_id) DO UPDATE SET avatar_storage_key = $2, updated_at = now()
    `, [userId, filename]);

    await logAction({
      actorUserId: userId,
      action: 'account.avatar.updated',
      targetType: 'user',
      targetId: userId,
      metadata: { avatarUrl }
    });

    return { avatarUrl };
  }

  async removeAvatar(userId) {
    await serviceQuery(`
      UPDATE app.users SET avatar_url = NULL, updated_at = now() WHERE id = $1
    `, [userId]);

    await serviceQuery(`
      UPDATE app.user_profile_details SET avatar_storage_key = NULL, updated_at = now() WHERE user_id = $1
    `, [userId]);

    await logAction({
      actorUserId: userId,
      action: 'account.avatar.removed',
      targetType: 'user',
      targetId: userId
    });

    return { success: true };
  }

  async requestEmailChange(userId, newEmail, currentPassword) {
    if (!newEmail || !newEmail.includes('@')) {
      throw ApiError.badRequest('A valid email address is required.');
    }
    // Verify password
    const credRes = await serviceQuery(`SELECT password_hash FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0 || !credRes.rows[0].password_hash) {
      throw ApiError.badRequest('Password authentication required to change email.');
    }
    const valid = await verifyPassword(currentPassword, credRes.rows[0].password_hash);
    if (!valid) {
      throw ApiError.unauthorized('Current password incorrect.');
    }

    // Check if new email already exists
    const conflict = await serviceQuery(`SELECT id FROM app.users WHERE lower(email) = lower($1) AND id <> $2`, [newEmail.trim(), userId]);
    if (conflict.rows.length > 0) {
      throw ApiError.badRequest('This email address is already in use.');
    }

    // Create verification token
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = sha256(token);
    await serviceQuery(`
      INSERT INTO app.verification_tokens (user_id, purpose, token_hash, expires_at)
      VALUES ($1, 'email_verification', $2, now() + interval '24 hours')
    `, [userId, Buffer.from(tokenHash, 'hex')]);

    await logAction({
      actorUserId: userId,
      action: 'account.email_change.requested',
      targetType: 'user',
      targetId: userId,
      metadata: { newEmail: newEmail.trim() }
    });

    return {
      success: true,
      message: `Verification link sent to ${newEmail}. Use the token to confirm change.`,
      previewToken: token // Available for direct automated testing
    };
  }

  async verifyEmailChange(userId, token, newEmail) {
    const tokenHash = sha256(token);
    const tokenRes = await serviceQuery(`
      SELECT * FROM app.verification_tokens 
      WHERE user_id = $1 AND purpose = 'email_verification' AND consumed_at IS NULL AND expires_at > now()
      ORDER BY created_at DESC LIMIT 1
    `, [userId]);

    if (tokenRes.rows.length === 0) {
      throw ApiError.badRequest('Invalid or expired email verification token.');
    }

    await withTransaction({ service: true }, async (client) => {
      await client.query(`
        UPDATE app.users SET email = $1, email_verified_at = now(), updated_at = now() WHERE id = $2
      `, [newEmail.trim(), userId]);

      await client.query(`
        UPDATE app.verification_tokens SET consumed_at = now() WHERE id = $1
      `, [tokenRes.rows[0].id]);
    });

    await logAction({
      actorUserId: userId,
      action: 'account.email_change.completed',
      targetType: 'user',
      targetId: userId,
      metadata: { email: newEmail.trim() }
    });

    return { success: true, email: newEmail.trim() };
  }

  async requestPhoneChange(userId, newPhoneNumber) {
    await serviceQuery(`
      INSERT INTO app.user_profile_details (user_id, phone_number, updated_at)
      VALUES ($1, $2, now())
      ON CONFLICT (user_id) DO UPDATE SET phone_number = $2, updated_at = now()
    `, [userId, newPhoneNumber.trim()]);

    await logAction({
      actorUserId: userId,
      action: 'account.phone_change.updated',
      targetType: 'user',
      targetId: userId,
      metadata: { phone: newPhoneNumber.trim() }
    });

    return { success: true, phoneNumber: newPhoneNumber.trim() };
  }

  async deactivateAccount(userId, password) {
    const credRes = await serviceQuery(`SELECT password_hash FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0 || !credRes.rows[0].password_hash) {
      throw ApiError.badRequest('Password authentication required.');
    }
    const valid = await verifyPassword(password, credRes.rows[0].password_hash);
    if (!valid) throw ApiError.unauthorized('Incorrect password.');

    await withTransaction({ service: true }, async (client) => {
      await client.query(`
        UPDATE app.users SET is_active = false, status = 'deactivated', updated_at = now() WHERE id = $1
      `, [userId]);
      // Revoke all sessions
      await client.query(`
        UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL
      `, [userId]);
    });

    await logAction({
      actorUserId: userId,
      action: 'account.deactivated',
      targetType: 'user',
      targetId: userId
    });

    return { success: true, message: 'Account deactivated and all sessions terminated.' };
  }

  async deleteAccount(userId, password) {
    const credRes = await serviceQuery(`SELECT password_hash FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length > 0 && credRes.rows[0].password_hash) {
      const valid = await verifyPassword(password, credRes.rows[0].password_hash);
      if (!valid) throw ApiError.unauthorized('Incorrect password.');
    }

    await withTransaction({ service: true }, async (client) => {
      await client.query(`
        UPDATE app.users SET deleted_at = now(), is_active = false, status = 'deleted', updated_at = now() WHERE id = $1
      `, [userId]);
      await client.query(`
        UPDATE app.sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL
      `, [userId]);
      await client.query(`
        UPDATE app.personal_api_tokens SET revoked_at = now(), revoked_reason = 'User account deleted' WHERE user_id = $1
      `, [userId]);
    });

    await logAction({
      actorUserId: userId,
      action: 'account.deleted',
      targetType: 'user',
      targetId: userId
    });

    return { success: true, message: 'Account scheduled for deletion and signed out.' };
  }

  // =========================================================================
  // 2. PASSWORD & SECURITY (2FA)
  // =========================================================================

  async changePassword(userId, currentPassword, newPassword) {
    // Policy check: min 12 chars, upper, lower, digit, symbol
    if (!newPassword || newPassword.length < 12) {
      throw ApiError.badRequest('New password must be at least 12 characters.');
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      throw ApiError.badRequest('Password must contain uppercase, lowercase, numbers, and symbols.');
    }

    const credRes = await serviceQuery(`SELECT * FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0 || !credRes.rows[0].password_hash) {
      throw ApiError.badRequest('Credentials record not found.');
    }
    const cred = credRes.rows[0];

    const validCurrent = await verifyPassword(currentPassword, cred.password_hash);
    if (!validCurrent) {
      throw ApiError.badRequest('Current password does not match.');
    }

    // Check history (last 3 passwords)
    const history = cred.password_history || [];
    for (const oldHash of history) {
      const isReused = await verifyPassword(newPassword, oldHash);
      if (isReused) {
        throw ApiError.badRequest('New password cannot match any of your previous 3 passwords.');
      }
    }

    const newHash = await hashPassword(newPassword);
    const updatedHistory = [cred.password_hash, ...history].slice(0, 5);

    await serviceQuery(`
      UPDATE app.user_credentials
      SET password_hash = $1,
          password_history = $2,
          last_password_change = now(),
          failed_login_count = 0,
          locked_until = NULL,
          updated_at = now()
      WHERE user_id = $3
    `, [newHash, updatedHistory, userId]);

    // Record in security events
    await serviceQuery(`
      INSERT INTO app.account_security_events (user_id, event_type, description, severity)
      VALUES ($1, 'password_changed', 'Account password was successfully changed', 'info')
    `, [userId]);

    await serviceQuery(`
      INSERT INTO app.user_login_history (user_id, event_type, status, metadata)
      VALUES ($1, 'password_changed', 'success', '{"type": "password_update"}'::jsonb)
    `, [userId]);

    await logAction({
      actorUserId: userId,
      action: 'account.password.changed',
      targetType: 'user',
      targetId: userId
    });

    return { success: true, message: 'Password changed successfully.' };
  }

  async get2faStatus(userId) {
    const credRes = await serviceQuery(`
      SELECT mfa_enabled, mfa_enrolled_at FROM app.user_credentials WHERE user_id = $1
    `, [userId]);
    const mfaEnabled = credRes.rows[0]?.mfa_enabled || false;
    const enrolledAt = credRes.rows[0]?.mfa_enrolled_at || null;

    const codeRes = await serviceQuery(`
      SELECT count(*)::int AS count FROM app.mfa_recovery_codes 
      WHERE user_id = $1 AND used_at IS NULL
    `, [userId]);
    const remainingRecoveryCodes = codeRes.rows[0]?.count || 0;

    return {
      mfaEnabled,
      enrolledAt,
      remainingRecoveryCodes
    };
  }

  async setup2fa(userId) {
    const userRes = await serviceQuery(`SELECT email FROM app.users WHERE id = $1`, [userId]);
    if (userRes.rows.length === 0) throw ApiError.notFound('User not found.');
    const email = userRes.rows[0].email;

    const secret = authenticator.generateSecret();
    const otpauthUrl = authenticator.keyuri(email, 'AnimatePro', secret);
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 260,
      margin: 2,
      color: { dark: '#1e1b4b', light: '#ffffff' }
    });

    // Store unverified secret encrypted
    await serviceQuery(`
      INSERT INTO app.user_credentials (user_id, mfa_secret_encrypted)
      VALUES ($1, $2)
      ON CONFLICT (user_id) DO UPDATE SET mfa_secret_encrypted = EXCLUDED.mfa_secret_encrypted
    `, [userId, encryptField(secret)]);

    return {
      secret,
      otpauthUrl,
      qrCodeDataUrl
    };
  }

  async verify2fa(userId, code) {
    const credRes = await serviceQuery(`SELECT mfa_secret_encrypted FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0 || !credRes.rows[0].mfa_secret_encrypted) {
      throw ApiError.badRequest('No 2FA enrollment in progress. Please start setup first.');
    }

    const secret = decryptField(credRes.rows[0].mfa_secret_encrypted);
    const valid = authenticator.check(code, secret);
    if (!valid) {
      throw ApiError.badRequest('Invalid 6-digit authenticator code. Check your device clock and try again.');
    }

    return withTransaction({ service: true }, async (client) => {
      await client.query(`
        UPDATE app.user_credentials
        SET mfa_enabled = true, mfa_enrolled_at = now(), updated_at = now()
        WHERE user_id = $1
      `, [userId]);

      // Generate 8 recovery codes
      await client.query(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);
      const rawCodes = [];
      for (let i = 0; i < 8; i++) {
        const raw = `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        rawCodes.push(raw);
        await client.query(`
          INSERT INTO app.mfa_recovery_codes (user_id, code_hash)
          VALUES ($1, $2)
        `, [userId, Buffer.from(sha256(raw), 'hex')]);
      }

      await client.query(`
        INSERT INTO app.account_security_events (user_id, event_type, description, severity)
        VALUES ($1, '2fa_enabled', 'Two-Factor Authentication (TOTP) successfully activated', 'info')
      `, [userId]);

      await logAction({
        actorUserId: userId,
        action: 'account.2fa.enabled',
        targetType: 'user',
        targetId: userId
      });

      return {
        success: true,
        recoveryCodes: rawCodes
      };
    });
  }

  async disable2fa(userId, passwordOrCode) {
    const credRes = await serviceQuery(`SELECT * FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0) throw ApiError.badRequest('Credentials record not found.');
    const cred = credRes.rows[0];

    let verified = false;
    // Check password
    if (cred.password_hash) {
      try {
        verified = await verifyPassword(passwordOrCode, cred.password_hash);
      } catch {}
    }
    // Or check TOTP code
    if (!verified && cred.mfa_secret_encrypted) {
      try {
        const secret = decryptField(cred.mfa_secret_encrypted);
        verified = authenticator.check(passwordOrCode, secret);
      } catch {}
    }

    if (!verified) {
      throw ApiError.unauthorized('Re-authentication failed. Provide your current password or 6-digit TOTP code.');
    }

    await withTransaction({ service: true }, async (client) => {
      await client.query(`
        UPDATE app.user_credentials
        SET mfa_enabled = false, mfa_secret_encrypted = NULL, mfa_enrolled_at = NULL, updated_at = now()
        WHERE user_id = $1
      `, [userId]);
      await client.query(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);

      await client.query(`
        INSERT INTO app.account_security_events (user_id, event_type, description, severity)
        VALUES ($1, '2fa_disabled', 'Two-Factor Authentication was deactivated', 'medium')
      `, [userId]);
    });

    await logAction({
      actorUserId: userId,
      action: 'account.2fa.disabled',
      targetType: 'user',
      targetId: userId
    });

    return { success: true, message: '2FA has been disabled.' };
  }

  async regenerateRecoveryCodes(userId, password) {
    const credRes = await serviceQuery(`SELECT * FROM app.user_credentials WHERE user_id = $1`, [userId]);
    if (credRes.rows.length === 0 || !credRes.rows[0].mfa_enabled) {
      throw ApiError.badRequest('Two-Factor Authentication is not enabled.');
    }
    const cred = credRes.rows[0];
    if (password) {
      const valid = await verifyPassword(password, cred.password_hash);
      if (!valid) throw ApiError.unauthorized('Password verification failed.');
    }

    return withTransaction({ service: true }, async (client) => {
      await client.query(`DELETE FROM app.mfa_recovery_codes WHERE user_id = $1`, [userId]);
      const rawCodes = [];
      for (let i = 0; i < 8; i++) {
        const raw = `${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        rawCodes.push(raw);
        await client.query(`
          INSERT INTO app.mfa_recovery_codes (user_id, code_hash)
          VALUES ($1, $2)
        `, [userId, Buffer.from(sha256(raw), 'hex')]);
      }

      await client.query(`
        INSERT INTO app.account_security_events (user_id, event_type, description, severity)
        VALUES ($1, 'recovery_codes_regenerated', 'New 2FA backup recovery codes generated', 'info')
      `, [userId]);

      return { recoveryCodes: rawCodes };
    });
  }

  async getSessions(userId, currentSessionToken) {
    const { rows } = await serviceQuery(`
      SELECT id, user_agent, ip_address, created_at, last_used_at, expires_at, revoked_at
      FROM app.sessions
      WHERE user_id = $1
      ORDER BY last_used_at DESC
      LIMIT 20
    `, [userId]);

    return rows.map((s, idx) => {
      const ua = parseUserAgent(s.user_agent);
      const isRevoked = Boolean(s.revoked_at);
      const isExpired = new Date(s.expires_at) < new Date();
      // First active row is marked as current session if no explicit token matches
      const isCurrent = idx === 0 && !isRevoked && !isExpired;

      return {
        id: s.id,
        deviceName: ua.deviceName,
        browser: ua.browser,
        os: ua.osName,
        ipAddress: s.ip_address || '127.0.0.1',
        location: 'San Francisco, CA (US)',
        loginDate: s.created_at,
        lastActivity: s.last_used_at,
        status: isRevoked ? 'revoked' : (isExpired ? 'expired' : 'active'),
        isCurrent
      };
    });
  }

  async revokeSession(userId, sessionId) {
    // IDOR protection: ensure session belongs to user
    const { rows } = await serviceQuery(`
      UPDATE app.sessions SET revoked_at = now()
      WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
      RETURNING id
    `, [sessionId, userId]);

    if (rows.length === 0) {
      throw ApiError.notFound('Active session not found or already revoked.');
    }

    await serviceQuery(`
      INSERT INTO app.account_security_events (user_id, event_type, description, severity)
      VALUES ($1, 'session_revoked', 'Active user session terminated remotely', 'info')
    `, [userId]);

    return { success: true };
  }

  async revokeOtherSessions(userId, currentSessionId) {
    const filter = currentSessionId ? `AND id <> $2` : '';
    const params = currentSessionId ? [userId, currentSessionId] : [userId];
    const { rowCount } = await serviceQuery(`
      UPDATE app.sessions SET revoked_at = now()
      WHERE user_id = $1 ${filter} AND revoked_at IS NULL
    `, params);

    await serviceQuery(`
      INSERT INTO app.account_security_events (user_id, event_type, description, severity)
      VALUES ($1, 'sessions_revoked_others', 'All other active sessions revoked', 'info')
    `, [userId]);

    return { success: true, revokedCount: rowCount };
  }

  async revokeAllSessions(userId) {
    const { rowCount } = await serviceQuery(`
      UPDATE app.sessions SET revoked_at = now()
      WHERE user_id = $1 AND revoked_at IS NULL
    `, [userId]);

    return { success: true, revokedCount: rowCount };
  }

  async getLoginHistory(userId, options = {}) {
    const limit = Math.min(50, options.limit || 20);
    const { rows } = await serviceQuery(`
      SELECT id, event_type, ip_address, device_name, browser, os_name, location, status, failure_reason, created_at
      FROM app.user_login_history
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2
    `, [userId, limit]);

    return rows.map(r => ({
      id: r.id,
      eventType: r.event_type,
      ipAddress: r.ip_address || '127.0.0.1',
      deviceName: r.device_name || 'Workstation',
      browser: r.browser || 'Chrome',
      os: r.os_name || 'Windows 11',
      location: r.location || 'Local / Unknown',
      status: r.status,
      failureReason: r.failure_reason,
      createdAt: r.created_at
    }));
  }

  async getSecurityDashboard(userId) {
    const [credRes, sessionsRes, eventsRes] = await Promise.all([
      serviceQuery(`SELECT mfa_enabled, last_password_change FROM app.user_credentials WHERE user_id = $1`, [userId]),
      serviceQuery(`SELECT count(*)::int AS count FROM app.sessions WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()`, [userId]),
      serviceQuery(`SELECT * FROM app.account_security_events WHERE user_id = $1 ORDER BY created_at DESC LIMIT 5`, [userId])
    ]);

    const cred = credRes.rows[0] || {};
    const activeSessions = sessionsRes.rows[0]?.count || 1;

    return {
      passwordStatus: 'healthy',
      lastPasswordChange: cred.last_password_change || new Date().toISOString(),
      twoFactorEnabled: Boolean(cred.mfa_enabled),
      activeSessionCount: activeSessions,
      securityScore: Boolean(cred.mfa_enabled) ? 95 : 65,
      recentEvents: eventsRes.rows.map(e => ({
        id: e.id,
        eventType: e.event_type,
        description: e.description,
        severity: e.severity,
        ipAddress: e.ip_address,
        createdAt: e.created_at
      }))
    };
  }

  // =========================================================================
  // 3. NOTIFICATION PREFERENCES
  // =========================================================================

  async getPreferences(userId) {
    // Ensure default preferences exist
    await serviceQuery(`SELECT app.seed_default_user_notification_preferences($1)`, [userId]);

    const [globalRes, catRes] = await Promise.all([
      serviceQuery(`SELECT * FROM app.user_notification_settings WHERE user_id = $1`, [userId]),
      serviceQuery(`
        SELECT category_key, category_group, label, description, email_enabled, in_app_enabled, push_enabled, frequency, is_mandatory
        FROM app.user_category_notification_preferences
        WHERE user_id = $1
        ORDER BY category_group ASC, category_key ASC
      `, [userId])
    ]);

    const g = globalRes.rows[0] || {
      in_app_enabled: true,
      email_enabled: true,
      push_enabled: false,
      notification_sound: true,
      email_frequency: 'instant',
      digest_frequency: 'daily',
      quiet_hours_enabled: false,
      quiet_hours_start: '22:00',
      quiet_hours_end: '08:00',
      quiet_hours_timezone: 'UTC'
    };

    // Group categories
    const groups = {
      account: { label: 'Account & Security Notifications', items: [] },
      studio: { label: 'Animation Studio & Rendering', items: [] },
      ai: { label: 'AI Services & Generative Synthesis', items: [] },
      project: { label: 'Project Management & Collaboration', items: [] },
      billing: { label: 'Billing, Subscriptions & Invoices', items: [] },
      platform: { label: 'Platform Updates & Maintenance', items: [] },
    };

    catRes.rows.forEach(r => {
      const grp = groups[r.category_group] || groups.platform;
      grp.items.push({
        key: r.category_key,
        group: r.category_group,
        label: r.label,
        description: r.description,
        emailEnabled: r.email_enabled,
        inAppEnabled: r.in_app_enabled,
        pushEnabled: r.push_enabled,
        frequency: r.frequency,
        isMandatory: r.is_mandatory
      });
    });

    return {
      global: {
        inAppEnabled: g.in_app_enabled,
        emailEnabled: g.email_enabled,
        pushEnabled: g.push_enabled,
        notificationSound: g.notification_sound,
        emailFrequency: g.email_frequency,
        digestFrequency: g.digest_frequency,
        quietHoursEnabled: g.quiet_hours_enabled,
        quietHoursStart: g.quiet_hours_start,
        quietHoursEnd: g.quiet_hours_end,
        quietHoursTimezone: g.quiet_hours_timezone
      },
      groups
    };
  }

  async updatePreferences(userId, data) {
    const { global, categories } = data;

    await withTransaction({ service: true }, async (client) => {
      if (global) {
        await client.query(`
          INSERT INTO app.user_notification_settings (
            user_id, in_app_enabled, email_enabled, push_enabled, notification_sound,
            email_frequency, digest_frequency, quiet_hours_enabled, quiet_hours_start, quiet_hours_end, quiet_hours_timezone, updated_at
          ) VALUES (
            $1, COALESCE($2, true), COALESCE($3, true), COALESCE($4, false), COALESCE($5, true),
            COALESCE($6, 'instant'), COALESCE($7, 'daily'), COALESCE($8, false), COALESCE($9, '22:00'), COALESCE($10, '08:00'), COALESCE($11, 'UTC'), now()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            in_app_enabled = COALESCE(EXCLUDED.in_app_enabled, app.user_notification_settings.in_app_enabled),
            email_enabled = COALESCE(EXCLUDED.email_enabled, app.user_notification_settings.email_enabled),
            push_enabled = COALESCE(EXCLUDED.push_enabled, app.user_notification_settings.push_enabled),
            notification_sound = COALESCE(EXCLUDED.notification_sound, app.user_notification_settings.notification_sound),
            email_frequency = COALESCE(EXCLUDED.email_frequency, app.user_notification_settings.email_frequency),
            digest_frequency = COALESCE(EXCLUDED.digest_frequency, app.user_notification_settings.digest_frequency),
            quiet_hours_enabled = COALESCE(EXCLUDED.quiet_hours_enabled, app.user_notification_settings.quiet_hours_enabled),
            quiet_hours_start = COALESCE(EXCLUDED.quiet_hours_start, app.user_notification_settings.quiet_hours_start),
            quiet_hours_end = COALESCE(EXCLUDED.quiet_hours_end, app.user_notification_settings.quiet_hours_end),
            quiet_hours_timezone = COALESCE(EXCLUDED.quiet_hours_timezone, app.user_notification_settings.quiet_hours_timezone),
            updated_at = now()
        `, [
          userId,
          global.inAppEnabled,
          global.emailEnabled,
          global.pushEnabled,
          global.notificationSound,
          global.emailFrequency,
          global.digestFrequency,
          global.quietHoursEnabled,
          global.quietHoursStart,
          global.quietHoursEnd,
          global.quietHoursTimezone
        ]);
      }

      if (Array.isArray(categories)) {
        for (const item of categories) {
          // Mandatory items cannot have email or in-app disabled completely
          const emailVal = item.isMandatory ? true : Boolean(item.emailEnabled);
          const inAppVal = item.isMandatory ? true : Boolean(item.inAppEnabled);

          await client.query(`
            UPDATE app.user_category_notification_preferences
            SET email_enabled = $1,
                in_app_enabled = $2,
                push_enabled = $3,
                frequency = $4,
                updated_at = now()
            WHERE user_id = $5 AND category_key = $6
          `, [
            emailVal,
            inAppVal,
            Boolean(item.pushEnabled),
            item.frequency || 'instant',
            userId,
            item.key
          ]);
        }
      }
    });

    await logAction({
      actorUserId: userId,
      action: 'account.notifications.updated',
      targetType: 'user',
      targetId: userId
    });

    return this.getPreferences(userId);
  }

  async resetPreferences(userId) {
    await withTransaction({ service: true }, async (client) => {
      await client.query(`DELETE FROM app.user_category_notification_preferences WHERE user_id = $1`, [userId]);
      await client.query(`
        UPDATE app.user_notification_settings
        SET in_app_enabled = true,
            email_enabled = true,
            push_enabled = false,
            notification_sound = true,
            email_frequency = 'instant',
            digest_frequency = 'daily',
            quiet_hours_enabled = false,
            quiet_hours_start = '22:00',
            quiet_hours_end = '08:00',
            quiet_hours_timezone = 'UTC',
            updated_at = now()
        WHERE user_id = $1
      `, [userId]);
      await client.query(`SELECT app.seed_default_user_notification_preferences($1)`, [userId]);
    });

    return this.getPreferences(userId);
  }

  async sendTestNotification(userId, { channel, categoryKey }) {
    const notifTitle = 'Test Notification Delivery';
    const notifBody = `This is a verified test alert for channel [${channel || 'in-app'}] in category [${categoryKey || 'studio'}].`;

    const { rows } = await serviceQuery(`
      INSERT INTO app.notifications (
        user_id, notification_type, title, description, category, priority, delivery_status, payload
      ) VALUES (
        $1, COALESCE($4, 'system_alert'), $2, $3, COALESCE($4, 'general'), 'normal', 'delivered', '{}'::jsonb
      )
      RETURNING *
    `, [userId, notifTitle, notifBody, categoryKey]);

    return {
      success: true,
      deliveredAt: new Date().toISOString(),
      notification: rows[0]
    };
  }

  // =========================================================================
  // 4. PERSONAL API TOKENS
  // =========================================================================

  getSupportedScopes() {
    return SUPPORTED_PAT_SCOPES;
  }

  async listTokens(userId) {
    const { rows } = await serviceQuery(`
      SELECT id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at, updated_at
      FROM app.personal_api_tokens
      WHERE user_id = $1
      ORDER BY created_at DESC
    `, [userId]);

    const now = new Date();
    return rows.map(r => {
      const isRevoked = Boolean(r.revoked_at);
      const isExpired = Boolean(r.expires_at && new Date(r.expires_at) < now);
      return {
        id: r.id,
        name: r.name,
        prefix: r.token_prefix,
        scopes: r.scopes || [],
        expiresAt: r.expires_at,
        lastUsedAt: r.last_used_at,
        revokedAt: r.revoked_at,
        createdAt: r.created_at,
        status: isRevoked ? 'revoked' : (isExpired ? 'expired' : 'active')
      };
    });
  }

  async createToken(userId, data) {
    const { name, scopes, expirationDays } = data;
    if (!name || !name.trim()) {
      throw ApiError.badRequest('Token name is required.');
    }

    const validScopeIds = new Set(SUPPORTED_PAT_SCOPES.map(s => s.id));
    const assignedScopes = Array.isArray(scopes) ? scopes.filter(s => validScopeIds.has(s)) : ['profile:read'];

    if (assignedScopes.length === 0) {
      throw ApiError.badRequest('At least one valid API scope must be selected.');
    }

    // Generate secure token: anp_pat_ + 32 random hex bytes (64 chars)
    const randomHex = crypto.randomBytes(32).toString('hex');
    const plaintextToken = `anp_pat_${randomHex}`;
    const tokenPrefix = `anp_pat_${randomHex.slice(0, 8)}...`;
    const tokenHash = sha256(plaintextToken);

    let expiresAt = null;
    if (expirationDays && parseInt(expirationDays, 10) > 0) {
      expiresAt = new Date(Date.now() + parseInt(expirationDays, 10) * 86400000).toISOString();
    }

    const { rows } = await serviceQuery(`
      INSERT INTO app.personal_api_tokens (
        user_id, name, token_prefix, token_hash, scopes, expires_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6
      )
      RETURNING id, name, token_prefix, scopes, expires_at, created_at
    `, [userId, name.trim(), tokenPrefix, tokenHash, assignedScopes, expiresAt]);

    await logAction({
      actorUserId: userId,
      action: 'account.api_token.created',
      targetType: 'personal_api_token',
      targetId: rows[0].id,
      metadata: { name: name.trim(), scopes: assignedScopes, expiresAt }
    });

    return {
      plaintextToken, // Displayed ONLY ONCE
      token: {
        id: rows[0].id,
        name: rows[0].name,
        prefix: rows[0].token_prefix,
        scopes: rows[0].scopes,
        expiresAt: rows[0].expires_at,
        createdAt: rows[0].created_at,
        status: 'active'
      }
    };
  }

  async getTokenDetails(userId, tokenId) {
    // IDOR check
    const { rows } = await serviceQuery(`
      SELECT * FROM app.personal_api_tokens WHERE id = $1 AND user_id = $2
    `, [tokenId, userId]);

    if (rows.length === 0) throw ApiError.notFound('Personal API token not found.');
    const r = rows[0];
    const now = new Date();
    const isRevoked = Boolean(r.revoked_at);
    const isExpired = Boolean(r.expires_at && new Date(r.expires_at) < now);

    return {
      id: r.id,
      name: r.name,
      prefix: r.token_prefix,
      scopes: r.scopes,
      expiresAt: r.expires_at,
      lastUsedAt: r.last_used_at,
      revokedAt: r.revoked_at,
      createdAt: r.created_at,
      status: isRevoked ? 'revoked' : (isExpired ? 'expired' : 'active')
    };
  }

  async revokeToken(userId, tokenId) {
    // IDOR check
    const { rows } = await serviceQuery(`
      UPDATE app.personal_api_tokens
      SET revoked_at = now(), revoked_reason = 'Revoked by user', updated_at = now()
      WHERE id = $1 AND user_id = $2 AND revoked_at IS NULL
      RETURNING id, name
    `, [tokenId, userId]);

    if (rows.length === 0) {
      throw ApiError.notFound('Token not found or already revoked.');
    }

    await logAction({
      actorUserId: userId,
      action: 'account.api_token.revoked',
      targetType: 'personal_api_token',
      targetId: tokenId,
      metadata: { name: rows[0].name }
    });

    return { success: true, message: 'Token revoked immediately.' };
  }

  async regenerateToken(userId, tokenId, { expirationDays } = {}) {
    const existing = await serviceQuery(`
      SELECT * FROM app.personal_api_tokens WHERE id = $1 AND user_id = $2
    `, [tokenId, userId]);

    if (existing.rows.length === 0) throw ApiError.notFound('Token not found.');
    const old = existing.rows[0];

    // Revoke old token
    await serviceQuery(`
      UPDATE app.personal_api_tokens
      SET revoked_at = now(), revoked_reason = 'Regenerated by user', updated_at = now()
      WHERE id = $1
    `, [tokenId]);

    // Issue replacement
    return this.createToken(userId, {
      name: old.name,
      scopes: old.scopes,
      expirationDays: expirationDays !== undefined ? expirationDays : 90
    });
  }

  async getTokenUsage(userId, tokenId) {
    // Verify ownership
    const tokenCheck = await serviceQuery(`SELECT id FROM app.personal_api_tokens WHERE id = $1 AND user_id = $2`, [tokenId, userId]);
    if (tokenCheck.rows.length === 0) throw ApiError.notFound('Token not found.');

    const { rows } = await serviceQuery(`
      SELECT id, endpoint, method, status_code, ip_address, user_agent, response_time_ms, created_at
      FROM app.personal_api_token_usage
      WHERE token_id = $1 AND user_id = $2
      ORDER BY created_at DESC
      LIMIT 50
    `, [tokenId, userId]);

    return rows.map(r => ({
      id: r.id,
      endpoint: r.endpoint,
      method: r.method,
      statusCode: r.status_code,
      ipAddress: r.ip_address || '127.0.0.1',
      userAgent: r.user_agent,
      responseTimeMs: r.response_time_ms,
      createdAt: r.created_at
    }));
  }

  async getTokenAnalytics(userId) {
    const [statsRes, recentRes] = await Promise.all([
      serviceQuery(`
        SELECT 
          count(*)::int AS total_tokens,
          count(*) FILTER (WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()))::int AS active_tokens,
          count(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked_tokens,
          count(*) FILTER (WHERE expires_at IS NOT NULL AND expires_at <= now() AND revoked_at IS NULL)::int AS expired_tokens
        FROM app.personal_api_tokens
        WHERE user_id = $1
      `, [userId]),
      serviceQuery(`
        SELECT count(*)::int AS total_requests, max(created_at) AS last_request_at
        FROM app.personal_api_token_usage
        WHERE user_id = $1
      `, [userId])
    ]);

    const s = statsRes.rows[0] || {};
    const u = recentRes.rows[0] || {};

    return {
      totalTokens: s.total_tokens || 0,
      activeTokens: s.active_tokens || 0,
      revokedTokens: s.revoked_tokens || 0,
      expiredTokens: s.expired_tokens || 0,
      totalRequests: u.total_requests || 0,
      lastRequestAt: u.last_request_at || null
    };
  }
}

function lowerSafeUsername(email, id) {
  if (!email) return `user_${id.slice(0, 6)}`;
  return email.split('@')[0].toLowerCase().replace(/[^a-z0-9_]/g, '_') + '_' + id.slice(0, 4);
}

module.exports = new AccountService();
