const router = require('express').Router();
const { z } = require('zod');
const validate = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const { parsePagination } = require('../../utils/pagination');
const svc = require('./render.service');

// -----------------------------------------------------------------------------
// Public / Semi-public download endpoint (standard browser GET)
// -----------------------------------------------------------------------------
router.get('/jobs/:jobId/download', async (req, res, next) => {
  try {
    const download = await svc.getJobDownload(req.params.jobId);
    res.download(download.filePath, download.downloadName);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// Dedicated Worker Node Heartbeat (Worker Key Auth)
// -----------------------------------------------------------------------------
router.post('/workers/heartbeat', async (req, res, next) => {
  try {
    const workerKey = req.headers['x-worker-key'] || req.body.workerKey;
    if (!workerKey) {
      return res.status(401).json({ error: 'Worker authentication header (X-Worker-Key) required' });
    }
    const result = await svc.recordHeartbeat(workerKey, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// Guarded Application Endpoints (User Auth + Org Scoping)
// -----------------------------------------------------------------------------
router.use(requireAuth);
router.use(requireOrgContext);

// 1. Overview Summary Metrics
router.get('/summary', async (req, res, next) => {
  try {
    const summary = await svc.getSummary(req.user.id, req.orgId);
    res.json(summary);
  } catch (err) {
    next(err);
  }
});

// 2. Active Render Jobs Endpoints
router.get('/jobs', async (req, res, next) => {
  try {
    const { limit, offset } = parsePagination(req.query);
    const { status, format, search } = req.query;
    const result = await svc.listJobs(req.user.id, req.orgId, { status, format, search, limit, offset });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/jobs', async (req, res, next) => {
  try {
    const job = await svc.createJob(req.user.id, req.orgId, req.body);
    res.status(201).json(job);
  } catch (err) {
    next(err);
  }
});

router.get('/jobs/:jobId', async (req, res, next) => {
  try {
    const job = await svc.getJob(req.user.id, req.orgId, req.params.jobId);
    res.json(job);
  } catch (err) {
    next(err);
  }
});

router.post('/jobs/:jobId/cancel', async (req, res, next) => {
  try {
    const result = await svc.cancelJob(req.user.id, req.orgId, req.params.jobId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/jobs/:jobId/retry', async (req, res, next) => {
  try {
    const result = await svc.retryJob(req.user.id, req.orgId, req.params.jobId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.delete('/jobs/:jobId', async (req, res, next) => {
  try {
    const result = await svc.deleteJob(req.user.id, req.orgId, req.params.jobId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 3. Render Farm & Workers Endpoints
router.get('/workers', async (req, res, next) => {
  try {
    const workers = await svc.listWorkers();
    res.json(workers);
  } catch (err) {
    next(err);
  }
});

router.post('/workers/register', async (req, res, next) => {
  try {
    const worker = await svc.registerWorker(req.body);
    res.status(201).json(worker);
  } catch (err) {
    next(err);
  }
});

router.get('/workers/:workerId', async (req, res, next) => {
  try {
    const worker = await svc.getWorker(req.params.workerId);
    res.json(worker);
  } catch (err) {
    next(err);
  }
});

router.put('/workers/:workerId', async (req, res, next) => {
  try {
    const worker = await svc.updateWorker(req.params.workerId, req.body);
    res.json(worker);
  } catch (err) {
    next(err);
  }
});

router.delete('/workers/:workerId', async (req, res, next) => {
  try {
    const result = await svc.deleteWorker(req.params.workerId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 4. Export Codecs & Presets Endpoints
router.get('/codecs', async (req, res, next) => {
  try {
    const codecs = svc.probeHostCodecs();
    res.json(codecs);
  } catch (err) {
    next(err);
  }
});

router.get('/export-presets', async (req, res, next) => {
  try {
    const presets = await svc.listPresets(req.orgId, req.query);
    res.json(presets);
  } catch (err) {
    next(err);
  }
});

router.get('/export-presets/:presetId', async (req, res, next) => {
  try {
    const preset = await svc.getPreset(req.params.presetId);
    res.json(preset);
  } catch (err) {
    next(err);
  }
});

router.post('/export-presets', async (req, res, next) => {
  try {
    const preset = await svc.createPreset(req.user.id, req.orgId, req.body);
    res.status(201).json(preset);
  } catch (err) {
    next(err);
  }
});

router.put('/export-presets/:presetId', async (req, res, next) => {
  try {
    const preset = await svc.updatePreset(req.user.id, req.orgId, req.params.presetId, req.body);
    res.json(preset);
  } catch (err) {
    next(err);
  }
});

router.post('/export-presets/:presetId/duplicate', async (req, res, next) => {
  try {
    const preset = await svc.duplicatePreset(req.user.id, req.orgId, req.params.presetId);
    res.status(201).json(preset);
  } catch (err) {
    next(err);
  }
});

router.delete('/export-presets/:presetId', async (req, res, next) => {
  try {
    const result = await svc.deletePreset(req.user.id, req.orgId, req.params.presetId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// 5. Storage & CDN Delivery Endpoints
router.get('/storage/usage', async (req, res, next) => {
  try {
    const usage = await svc.getStorageUsage(req.orgId);
    res.json(usage);
  } catch (err) {
    next(err);
  }
});

router.get('/storage/objects', async (req, res, next) => {
  try {
    const { limit, offset } = parsePagination(req.query);
    const { search } = req.query;
    const objects = await svc.listStorageObjects(req.orgId, { search, limit, offset });
    res.json(objects);
  } catch (err) {
    next(err);
  }
});

router.delete('/storage/objects/:objectId', async (req, res, next) => {
  try {
    const result = await svc.deleteStorageObject(req.user.id, req.orgId, req.params.objectId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/storage/providers', async (req, res, next) => {
  try {
    const providers = await svc.listStorageProviders(req.orgId);
    res.json(providers);
  } catch (err) {
    next(err);
  }
});

router.post('/storage/providers', async (req, res, next) => {
  try {
    const provider = await svc.createStorageProvider(req.orgId, req.body);
    res.status(201).json(provider);
  } catch (err) {
    next(err);
  }
});

router.put('/storage/providers/:providerId', async (req, res, next) => {
  try {
    const provider = await svc.updateStorageProvider(req.orgId, req.params.providerId, req.body);
    res.json(provider);
  } catch (err) {
    next(err);
  }
});

router.get('/cdn/config', async (req, res, next) => {
  try {
    const config = await svc.getCdnConfig(req.orgId);
    res.json(config);
  } catch (err) {
    next(err);
  }
});

router.post('/cdn/invalidate', async (req, res, next) => {
  try {
    const result = await svc.createCdnInvalidation(req.user.id, req.orgId, req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
