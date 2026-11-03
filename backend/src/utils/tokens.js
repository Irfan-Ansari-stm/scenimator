const crypto = require('crypto');

/** Generates a high-entropy, URL-safe raw token (session refresh tokens,
 *  password reset links, API keys, SCIM tokens). The raw value is returned
 *  to the caller exactly once; only its SHA-256 digest is ever persisted,
 *  mirroring app.hash_token() in the database schema. */
function generateRawToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest(); // Buffer, matches bytea column
}

module.exports = { generateRawToken, sha256 };
