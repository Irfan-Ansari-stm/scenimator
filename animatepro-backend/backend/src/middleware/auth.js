const ApiError = require('../utils/ApiError');
const { verifyAccessToken } = require('../utils/jwt');

/** Requires a valid Bearer access token; attaches req.user = { id, email }. */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw ApiError.unauthorized('Missing or malformed Authorization header.');
  }
  const payload = verifyAccessToken(token); // throws JsonWebTokenError/TokenExpiredError -> handled globally
  req.user = { id: payload.sub, email: payload.email };
  next();
}

/** Like requireAuth, but does not fail if no token is present (used on
 *  public endpoints whose behavior can optionally be personalized). */
function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const payload = verifyAccessToken(token);
      req.user = { id: payload.sub, email: payload.email };
    } catch {
      // ignore invalid token on optional routes
    }
  }
  next();
}

module.exports = { requireAuth, optionalAuth };
