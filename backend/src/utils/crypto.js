const crypto = require('crypto');
const env = require('../config/env');

const key = Buffer.from(env.encryptionKey, 'base64');
if (key.length !== 32) {
  throw new Error('ENCRYPTION_KEY must decode to exactly 32 bytes (base64-encoded).');
}

/** AES-256-GCM envelope encryption for small secrets at rest (MFA TOTP
 *  seed). Returns/accepts a single Buffer: [12-byte iv][16-byte authTag][ciphertext]. */
function encryptField(plainText) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return Buffer.concat([iv, authTag, ciphertext]);
}

function decryptField(buffer) {
  const iv = buffer.subarray(0, 12);
  const authTag = buffer.subarray(12, 28);
  const ciphertext = buffer.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

module.exports = { encryptField, decryptField };
