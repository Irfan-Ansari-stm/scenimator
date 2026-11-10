const router = require('express').Router();
const svc = require('./organizations.service');
const ApiError = require('../../utils/ApiError');

// Middleware to authenticate SCIM Bearer token
async function requireScimBearer(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    req.scimOrgId = await svc.resolveScimOrgByBearer(authHeader);
    next();
  } catch (err) {
    res.status(err.status || 401).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 401),
      detail: err.message || 'SCIM 2.0 Bearer authentication failed'
    });
  }
}

// ------------------------------------------------ SCIM Discovery Endpoints
router.get('/ServiceProviderConfig', (req, res) => {
  res.json({
    schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],
    documentationUri: 'https://animatepro.studio/docs/scim',
    patch: { supported: true },
    bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
    filter: { supported: true, maxResults: 100 },
    changePassword: { supported: false },
    sort: { supported: true },
    etag: { supported: false },
    authenticationSchemes: [
      {
        name: 'OAuth Bearer Token',
        description: 'Authentication scheme using the OAuth Bearer Token Standard',
        specUri: 'http://www.rfc-editor.org/info/rfc6750',
        type: 'oauthbearertoken',
        primary: true
      }
    ]
  });
});

router.get('/ResourceTypes', (req, res) => {
  res.json({
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: 2,
    Resources: [
      {
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:ResourceType'],
        id: 'User',
        name: 'User',
        endpoint: '/Users',
        description: 'User Account Resource',
        schema: 'urn:ietf:params:scim:schemas:core:2.0:User'
      },
      {
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:ResourceType'],
        id: 'Group',
        name: 'Group',
        endpoint: '/Groups',
        description: 'Group / Team Resource',
        schema: 'urn:ietf:params:scim:schemas:core:2.0:Group'
      }
    ]
  });
});

router.get('/Schemas', (req, res) => {
  res.json({
    schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
    totalResults: 1,
    Resources: [
      {
        id: 'urn:ietf:params:scim:schemas:core:2.0:User',
        name: 'User',
        description: 'Core User Schema'
      }
    ]
  });
});

// ---------------------------------------------------- SCIM User Operations
router.get('/Users', requireScimBearer, async (req, res) => {
  try {
    const list = await svc.scimListUsers(req.scimOrgId, req.query);
    res.json(list);
  } catch (err) {
    res.status(err.status || 500).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 500),
      detail: err.message
    });
  }
});

router.post('/Users', requireScimBearer, async (req, res) => {
  try {
    const user = await svc.scimCreateUser(req.scimOrgId, req.body);
    res.status(201).json(user);
  } catch (err) {
    res.status(err.status || 400).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 400),
      detail: err.message
    });
  }
});

router.get('/Users/:id', requireScimBearer, async (req, res) => {
  try {
    const user = await svc.scimGetUser(req.scimOrgId, req.params.id);
    res.json(user);
  } catch (err) {
    res.status(err.status || 404).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 404),
      detail: err.message
    });
  }
});

router.put('/Users/:id', requireScimBearer, async (req, res) => {
  try {
    const user = await svc.scimCreateUser(req.scimOrgId, { ...req.body, id: req.params.id });
    res.json(user);
  } catch (err) {
    res.status(err.status || 400).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 400),
      detail: err.message
    });
  }
});

router.delete('/Users/:id', requireScimBearer, async (req, res) => {
  try {
    await svc.scimDeleteUser(req.scimOrgId, req.params.id);
    res.status(204).send();
  } catch (err) {
    res.status(err.status || 500).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 500),
      detail: err.message
    });
  }
});

// --------------------------------------------------- SCIM Group Operations
router.get('/Groups', requireScimBearer, async (req, res) => {
  try {
    const teams = await svc.listTeams(req.scimOrgId, '00000000-0000-0000-0000-000000000000');
    res.json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
      totalResults: teams.length,
      itemsPerPage: teams.length,
      startIndex: 1,
      Resources: teams.map(t => ({
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
        id: t.id,
        displayName: t.name,
        members: []
      }))
    });
  } catch (err) {
    res.status(err.status || 500).json({
      schemas: ['urn:ietf:params:scim:api:messages:2.0:Error'],
      status: String(err.status || 500),
      detail: err.message
    });
  }
});

module.exports = router;
