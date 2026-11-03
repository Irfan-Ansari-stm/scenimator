const { z } = require('zod');

const signup = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(120),
  organizationName: z.string().min(1).max(120).optional(),
});

const login = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  mfaCode: z.string().length(6).optional(),
});

const refresh = z.object({
  refreshToken: z.string().min(1),
});

const forgotPassword = z.object({ email: z.string().email() });

const resetPassword = z.object({
  token: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const verifyEmail = z.object({ token: z.string().min(1) });

const mfaVerify = z.object({ code: z.string().length(6) });

module.exports = { signup, login, refresh, forgotPassword, resetPassword, verifyEmail, mfaVerify };
