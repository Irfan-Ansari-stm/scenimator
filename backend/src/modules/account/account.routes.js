/**
 * AnimatePro — My Account & Profile Routes
 * Handles user profile, security, 2FA, notification preferences & personal API tokens
 */

const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../../middleware/auth');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const accountService = require('./account.service');

const router = express.Router();

// Memory upload for avatar processing
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    if (/image\/(jpeg|png|webp|gif)/.test(file.mimetype)) {
      cb(null, true);
    } else {
      cb(ApiError.badRequest('Only image files (JPEG, PNG, WebP, GIF) are allowed.'));
    }
  }
});

// All account routes require authenticated user context
router.use(requireAuth);

// Helper to resolve authenticated user id
function getAuthUserId(req) {
  if (!req.user || !req.user.id) {
    throw ApiError.unauthorized('User not authenticated.');
  }
  return req.user.id;
}

// =============================================================================
// 1. PROFILE INFORMATION
// =============================================================================

router.get('/profile', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const profile = await accountService.getProfile(userId);
  res.json(profile);
}));

router.put('/profile', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const updated = await accountService.updateProfile(userId, req.body || {});
  res.json(updated);
}));

router.post('/profile/avatar', upload.single('avatar'), asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.uploadAvatar(userId, req.file);
  res.json(result);
}));

router.delete('/profile/avatar', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.removeAvatar(userId);
  res.json(result);
}));

router.post('/email/change', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { newEmail, currentPassword } = req.body || {};
  const result = await accountService.requestEmailChange(userId, newEmail, currentPassword);
  res.json(result);
}));

router.post('/email/verify', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { token, newEmail } = req.body || {};
  const result = await accountService.verifyEmailChange(userId, token, newEmail);
  res.json(result);
}));

router.post('/phone/change', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { phoneNumber } = req.body || {};
  const result = await accountService.requestPhoneChange(userId, phoneNumber);
  res.json(result);
}));

router.post('/deactivate', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { password } = req.body || {};
  const result = await accountService.deactivateAccount(userId, password);
  res.json(result);
}));

router.delete('/delete', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { password } = req.body || {};
  const result = await accountService.deleteAccount(userId, password);
  res.json(result);
}));

// =============================================================================
// 2. PASSWORD & SECURITY (2FA)
// =============================================================================

router.post('/security/password', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { currentPassword, newPassword } = req.body || {};
  const result = await accountService.changePassword(userId, currentPassword, newPassword);
  res.json(result);
}));

router.get('/security/2fa', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const status = await accountService.get2faStatus(userId);
  res.json(status);
}));

router.post('/security/2fa/setup', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const setup = await accountService.setup2fa(userId);
  res.json(setup);
}));

router.post('/security/2fa/verify', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { code } = req.body || {};
  const result = await accountService.verify2fa(userId, code);
  res.json(result);
}));

router.post('/security/2fa/disable', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { passwordOrCode } = req.body || {};
  const result = await accountService.disable2fa(userId, passwordOrCode);
  res.json(result);
}));

router.post('/security/2fa/recovery-codes', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { password } = req.body || {};
  const result = await accountService.regenerateRecoveryCodes(userId, password);
  res.json(result);
}));

router.get('/security/sessions', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const sessions = await accountService.getSessions(userId);
  res.json(sessions);
}));

router.delete('/security/sessions/:id', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.revokeSession(userId, req.params.id);
  res.json(result);
}));

router.post('/security/sessions/revoke-others', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const { currentSessionId } = req.body || {};
  const result = await accountService.revokeOtherSessions(userId, currentSessionId);
  res.json(result);
}));

router.post('/security/sessions/revoke-all', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.revokeAllSessions(userId);
  res.json(result);
}));

router.get('/security/login-history', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;
  const history = await accountService.getLoginHistory(userId, { limit });
  res.json(history);
}));

router.get('/security/dashboard', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const dashboard = await accountService.getSecurityDashboard(userId);
  res.json(dashboard);
}));

// =============================================================================
// 3. NOTIFICATION PREFERENCES
// =============================================================================

router.get('/notifications/preferences', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const prefs = await accountService.getPreferences(userId);
  res.json(prefs);
}));

router.put('/notifications/preferences', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const updated = await accountService.updatePreferences(userId, req.body || {});
  res.json(updated);
}));

router.post('/notifications/preferences/reset', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const reset = await accountService.resetPreferences(userId);
  res.json(reset);
}));

router.post('/notifications/test', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.sendTestNotification(userId, req.body || {});
  res.json(result);
}));

// =============================================================================
// 4. PERSONAL API TOKENS
// =============================================================================

router.get('/api-tokens/scopes', (req, res) => {
  res.json(accountService.getSupportedScopes());
});

router.get('/api-tokens/analytics', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const analytics = await accountService.getTokenAnalytics(userId);
  res.json(analytics);
}));

router.get('/api-tokens', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const tokens = await accountService.listTokens(userId);
  res.json(tokens);
}));

router.post('/api-tokens', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const created = await accountService.createToken(userId, req.body || {});
  res.status(201).json(created);
}));

router.get('/api-tokens/:id', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const token = await accountService.getTokenDetails(userId, req.params.id);
  res.json(token);
}));

router.delete('/api-tokens/:id', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.revokeToken(userId, req.params.id);
  res.json(result);
}));

router.post('/api-tokens/:id/regenerate', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const result = await accountService.regenerateToken(userId, req.params.id, req.body || {});
  res.json(result);
}));

router.get('/api-tokens/:id/usage', asyncHandler(async (req, res) => {
  const userId = getAuthUserId(req);
  const usage = await accountService.getTokenUsage(userId, req.params.id);
  res.json(usage);
}));

module.exports = router;
