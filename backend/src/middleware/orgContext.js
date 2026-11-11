const ApiError = require('../utils/ApiError');
const { serviceQuery } = require('../db/context');

const ROLE_RANK = { viewer: 0, editor: 1, admin: 2, owner: 3 };

/**
 * Resolves the organization a request operates on (from the X-Org-Id header
 * or an :orgId route param) and confirms req.user is a member of it. On
 * success attaches req.orgId and req.role. This runs as a service-context
 * query deliberately -- it is the ONE query allowed to look across the
 * membership table without an org scope already established, since
 * establishing that scope is exactly its job.
 */
function requireOrgContext(req, res, next) {
  // If request is authenticated via an API Key, the organization context is pre-established
  if (req.apiKey && req.orgId) {
    req.role = 'admin';
    return next();
  }

  const orgId = req.params.orgId || req.headers['x-org-id'];
  if (!orgId) {
    throw ApiError.badRequest('An organization id is required (X-Org-Id header or :orgId route param).');
  }

  serviceQuery(
    `SELECT role FROM app.organization_members WHERE org_id = $1 AND user_id = $2`,
    [orgId, req.user.id]
  )
    .then((result) => {
      if (result.rows.length === 0) {
        throw ApiError.forbidden('You are not a member of this organization.');
      }
      req.orgId = orgId;
      req.role = result.rows[0].role;
      next();
    })
    .catch(next);
}

/** Route-level guard: requires the caller's role in the current org to be
 *  at least `minRole` (owner > admin > editor > viewer). */
function requireRole(minRole) {
  return (req, res, next) => {
    if (!req.role || ROLE_RANK[req.role] < ROLE_RANK[minRole]) {
      throw ApiError.forbidden(`This action requires the '${minRole}' role or higher.`);
    }
    next();
  };
}

module.exports = { requireOrgContext, requireRole };
