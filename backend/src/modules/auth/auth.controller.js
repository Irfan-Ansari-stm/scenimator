const authService = require('./auth.service');
const { serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

function reqMeta(req) {
  return { userAgent: req.headers['user-agent'], ip: req.ip };
}

async function signup(req, res) {
  const result = await authService.signup(req.body);
  res.status(201).json(result);
}

async function login(req, res) {
  const result = await authService.login(req.body, reqMeta(req));
  res.status(200).json(result);
}

async function refresh(req, res) {
  const result = await authService.refresh(req.body.refreshToken, reqMeta(req));
  res.status(200).json(result);
}

async function logout(req, res) {
  await authService.logout(req.body.refreshToken);
  res.status(204).send();
}

async function forgotPassword(req, res) {
  const result = await authService.forgotPassword(req.body.email);
  res.status(200).json(result);
}

async function resetPassword(req, res) {
  const result = await authService.resetPassword(req.body.token, req.body.newPassword);
  res.status(200).json(result);
}

async function verifyEmail(req, res) {
  const result = await authService.verifyEmail(req.body.token);
  res.status(200).json(result);
}

async function me(req, res) {
  const { rows } = await serviceQuery(
    `SELECT u.*, 
       (SELECT json_agg(json_build_object('orgId', m.org_id, 'orgName', o.name, 'role', m.role))
        FROM app.organization_members m JOIN app.organizations o ON o.id = m.org_id
        WHERE m.user_id = u.id) AS memberships
     FROM app.users u WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [req.user.id]
  );
  if (rows.length === 0) throw ApiError.notFound('User not found.');
  const user = authService.sanitizeUser(rows[0]);
  user.memberships = rows[0].memberships || [];
  user.roles = req.user.roles || [];
  user.permissions = req.user.permissions || [];
  user.isSuperAdmin = req.user.isSuperAdmin || false;
  res.status(200).json(user);
}

async function changePassword(req, res) {
  const result = await authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword);
  res.status(200).json(result);
}

async function mfaEnrollStart(req, res) {
  const result = await authService.mfaEnrollStart(req.user.id, req.user.email);
  res.status(200).json(result);
}

async function mfaEnrollVerify(req, res) {
  const result = await authService.mfaEnrollVerify(req.user.id, req.body.code);
  res.status(200).json(result);
}

async function mfaDisable(req, res) {
  await authService.mfaDisable(req.user.id);
  res.status(204).send();
}

module.exports = {
  signup, login, refresh, logout, forgotPassword, resetPassword, verifyEmail,
  me, mfaEnrollStart, mfaEnrollVerify, mfaDisable, changePassword,
};
