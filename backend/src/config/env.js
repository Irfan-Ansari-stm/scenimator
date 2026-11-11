const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config();

function required(name, fallback) {
  const v = process.env[name] ?? fallback;
  if (v === undefined) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return v;
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),
  // Comma-separated list of allowed browser origins, or '*' for any (dev only).
  corsOrigins: (process.env.CORS_ORIGIN || '*').split(',').map((o) => o.trim()).filter(Boolean),
  apiRateLimitMax: parseInt(process.env.API_RATE_LIMIT_MAX || '600', 10),
  authRateLimitMax: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '30', 10),

  databaseUrl: required('DATABASE_URL'),
  databaseSsl: process.env.DATABASE_SSL === 'true',
  databasePoolMax: parseInt(process.env.DATABASE_POOL_MAX || '10', 10),

  jwtAccessSecret: required('JWT_ACCESS_SECRET'),
  jwtRefreshSecret: required('JWT_REFRESH_SECRET'),
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  jwtRefreshTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS || '30', 10),

  adminBootstrapToken: process.env.ADMIN_BOOTSTRAP_TOKEN || null,

  uploadDir: process.env.UPLOAD_DIR || './uploads',
  maxUploadMb: parseInt(process.env.MAX_UPLOAD_MB || '25', 10),

  encryptionKey: required('ENCRYPTION_KEY'),
};
