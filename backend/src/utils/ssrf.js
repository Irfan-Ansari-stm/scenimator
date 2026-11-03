const dns = require('dns').promises;
const net = require('net');
const ApiError = require('./ApiError');

/** True for loopback, private, link-local, CGNAT, multicast, reserved and
 *  IPv4-mapped-IPv6 addresses -- anything a webhook must never be allowed to
 *  reach (cloud metadata endpoints at 169.254.169.254, internal services...). */
function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe8') ||
      lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb') || lower.startsWith('ff');
  }
  return true; // unparseable -> treat as unsafe
}

/** Cheap synchronous check used when a webhook is REGISTERED (no DNS). */
function assertUrlLooksPublic(urlString) {
  let url;
  try { url = new URL(urlString); } catch { throw ApiError.badRequest('Invalid URL.'); }
  if (url.protocol !== 'https:') throw ApiError.badRequest('Webhook URLs must use https.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.internal') || host.endsWith('.local')) {
    throw ApiError.badRequest('Webhook URL must not point to a local or internal host.');
  }
  if (net.isIP(host) && isPrivateAddress(host)) {
    throw ApiError.badRequest('Webhook URL must not point to a private or reserved IP address.');
  }
}

/** Full check performed at DELIVERY time: resolves the hostname and rejects
 *  if ANY resolved address is private. Re-checking at send time (not just at
 *  registration) is what defends against DNS-rebinding style bypasses. */
async function assertResolvesPublic(urlString) {
  const url = new URL(urlString);
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new Error('Target resolves to a private address.');
    return;
  }
  const addresses = await dns.lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error('Target resolves to a private address.');
  }
}

module.exports = { isPrivateAddress, assertUrlLooksPublic, assertResolvesPublic };
