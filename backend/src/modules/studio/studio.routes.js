const router = require('express').Router();
const { requireAuth } = require('../../middleware/auth');
const { requireOrgContext } = require('../../middleware/orgContext');
const svc = require('./studio.service');

// Public or Semi-public download
router.get('/renders/:jobId/download', async (req, res, next) => {
  try {
    const download = await svc.getRenderDownload(req.params.jobId);
    res.download(download.filePath, download.downloadName);
  } catch (err) {
    next(err);
  }
});

// Guarded by Auth & OrgContext
router.use(requireAuth);
router.use(requireOrgContext);

// -----------------------------------------------------------------------------
// 1. PROJECTS
// -----------------------------------------------------------------------------
router.get('/projects/:projectId', async (req, res, next) => {
  try {
    res.json(await svc.getProjectBundle(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:projectId', async (req, res, next) => {
  try {
    res.json(await svc.updateProject(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/projects', async (req, res, next) => {
  try {
    res.status(201).json(await svc.createProject(req.user.id, req.orgId, req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/duplicate', async (req, res, next) => {
  try {
    res.status(201).json(await svc.duplicateProject(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 2. CANVAS
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/canvas', async (req, res, next) => {
  try {
    res.json(await svc.getCanvasData(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:projectId/canvas', async (req, res, next) => {
  try {
    res.json(await svc.updateCanvas(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 3. TIMELINE & KEYFRAMES
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/timeline', async (req, res, next) => {
  try {
    res.json(await svc.getTimelineData(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.put('/projects/:projectId/timeline', async (req, res, next) => {
  try {
    res.json(await svc.updateTimeline(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/keyframes', async (req, res, next) => {
  try {
    const keyframes = Array.isArray(req.body.keyframes) ? req.body.keyframes : [req.body];
    res.status(201).json(await svc.batchUpsertKeyframes(req.user.id, req.orgId, req.params.projectId, keyframes));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 4. CHARACTER RIGGING LAB
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/rigs', async (req, res, next) => {
  try {
    res.json(await svc.getProjectRigs(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/rigs', async (req, res, next) => {
  try {
    res.status(201).json(await svc.createProjectRig(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.put('/rigs/:rigId', async (req, res, next) => {
  try {
    res.json(await svc.updateRig(req.user.id, req.orgId, req.params.rigId, req.body));
  } catch (err) {
    next(err);
  }
});

router.delete('/rigs/:rigId', async (req, res, next) => {
  try {
    res.json(await svc.deleteRig(req.user.id, req.orgId, req.params.rigId));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 5. SCENE & CAMERA MANAGER
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/scenes', async (req, res, next) => {
  try {
    res.json(await svc.getProjectScenes(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/scenes', async (req, res, next) => {
  try {
    res.status(201).json(await svc.createProjectScene(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.put('/scenes/:sceneId', async (req, res, next) => {
  try {
    res.json(await svc.updateScene(req.user.id, req.orgId, req.params.sceneId, req.body));
  } catch (err) {
    next(err);
  }
});

router.delete('/scenes/:sceneId', async (req, res, next) => {
  try {
    res.json(await svc.deleteScene(req.user.id, req.orgId, req.params.sceneId));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 6. AUDIO & VOICE TRACKS
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/audio', async (req, res, next) => {
  try {
    res.json(await svc.getProjectAudio(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/audio', async (req, res, next) => {
  try {
    res.status(201).json(await svc.createProjectAudio(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.put('/audio/:audioId', async (req, res, next) => {
  try {
    res.json(await svc.updateAudio(req.user.id, req.orgId, req.params.audioId, req.body));
  } catch (err) {
    next(err);
  }
});

router.delete('/audio/:audioId', async (req, res, next) => {
  try {
    res.json(await svc.deleteAudio(req.user.id, req.orgId, req.params.audioId));
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 7. EXPORT & RENDER QUEUE
// -----------------------------------------------------------------------------
router.get('/projects/:projectId/renders', async (req, res, next) => {
  try {
    res.json(await svc.getProjectRenders(req.user.id, req.orgId, req.params.projectId));
  } catch (err) {
    next(err);
  }
});

router.post('/projects/:projectId/renders', async (req, res, next) => {
  try {
    res.status(201).json(await svc.submitRender(req.user.id, req.orgId, req.params.projectId, req.body));
  } catch (err) {
    next(err);
  }
});

router.get('/renders/:jobId', async (req, res, next) => {
  try {
    res.json(await svc.getRenderDetail(req.user.id, req.orgId, req.params.jobId));
  } catch (err) {
    next(err);
  }
});

router.post('/renders/:jobId/cancel', async (req, res, next) => {
  try {
    res.json(await svc.cancelRender(req.user.id, req.orgId, req.params.jobId));
  } catch (err) {
    next(err);
  }
});

router.post('/renders/:jobId/retry', async (req, res, next) => {
  try {
    res.json(await svc.retryRender(req.user.id, req.orgId, req.params.jobId));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
