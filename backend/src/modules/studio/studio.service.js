const path = require('path');
const fs = require('fs');
const { withTransaction, serviceQuery } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const env = require('../../config/env');
const projectsService = require('../projects/projects.service');
const renderService = require('../render/render.service');
const exportJobsService = require('../exportJobs/exportJobs.service');

// =============================================================================
// 1. PROJECTS & CANVAS BUNDLE
// =============================================================================

async function getProjectBundle(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const projRes = await client.query(
      `SELECT p.*, u.display_name AS owner_name, u.email AS owner_email
       FROM app.projects p
       LEFT JOIN app.users u ON u.id = p.owner_id
       WHERE p.id = $1 AND p.org_id = $2 AND p.deleted_at IS NULL`,
      [projectId, orgId]
    );
    if (projRes.rows.length === 0) throw ApiError.notFound('Project not found');
    const project = projRes.rows[0];

    // Scenes
    const scenesRes = await client.query(
      `SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`,
      [projectId]
    );
    const scenes = scenesRes.rows;

    // Objects
    const sceneIds = scenes.map((s) => s.id);
    let objects = [];
    if (sceneIds.length > 0) {
      const objRes = await client.query(
        `SELECT * FROM app.objects WHERE scene_id = ANY($1) ORDER BY z_index ASC, created_at ASC`,
        [sceneIds]
      );
      objects = objRes.rows;
    }

    // Animation Tracks & Keyframes
    const objectIds = objects.map((o) => o.id);
    let tracks = [];
    let keyframes = [];
    if (objectIds.length > 0) {
      const trackRes = await client.query(
        `SELECT * FROM app.animation_tracks WHERE object_id = ANY($1) ORDER BY created_at ASC`,
        [objectIds]
      );
      tracks = trackRes.rows;
      const trackIds = tracks.map((t) => t.id);
      if (trackIds.length > 0) {
        const kfRes = await client.query(
          `SELECT * FROM app.keyframes WHERE track_id = ANY($1) ORDER BY time_ms ASC`,
          [trackIds]
        );
        keyframes = kfRes.rows;
      }
    }

    // Character Rigs
    const rigsRes = await client.query(
      `SELECT * FROM app.character_rigs WHERE project_id = $1 ORDER BY created_at ASC`,
      [projectId]
    );

    // Audio Tracks
    const audioRes = await client.query(
      `SELECT * FROM app.audio_tracks WHERE project_id = $1 ORDER BY created_at ASC`,
      [projectId]
    );

    // Recent Renders
    const rendersRes = await client.query(
      `SELECT ej.*, rw.name AS worker_name
       FROM app.export_jobs ej
       LEFT JOIN app.render_workers rw ON rw.id = ej.worker_id
       WHERE ej.project_id = $1
       ORDER BY ej.requested_at DESC LIMIT 10`,
      [projectId]
    );

    return {
      project,
      scenes,
      objects,
      tracks,
      keyframes,
      rigs: rigsRes.rows,
      audioTracks: audioRes.rows,
      renders: rendersRes.rows,
    };
  });
}

async function updateProject(userId, orgId, projectId, data) {
  return projectsService.updateProject(userId, orgId, projectId, data);
}

async function createProject(userId, orgId, data) {
  return projectsService.createProject(userId, orgId, data);
}

async function duplicateProject(userId, orgId, projectId, data) {
  return projectsService.duplicateProject(userId, orgId, projectId, data);
}

// =============================================================================
// 2. CANVAS OPERATIONS
// =============================================================================

async function getCanvasData(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const projRes = await client.query(
      `SELECT id, name, canvas_width, canvas_height, frame_rate, duration_ms, background_color
       FROM app.projects WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [projectId, orgId]
    );
    if (projRes.rows.length === 0) throw ApiError.notFound('Project not found');

    const scenesRes = await client.query(
      `SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`,
      [projectId]
    );
    const scene = scenesRes.rows[0] || null;

    let objects = [];
    if (scene) {
      const objRes = await client.query(
        `SELECT * FROM app.objects WHERE scene_id = $1 ORDER BY z_index ASC`,
        [scene.id]
      );
      objects = objRes.rows;
    }

    return {
      canvas: projRes.rows[0],
      activeScene: scene,
      objects,
    };
  });
}

async function updateCanvas(userId, orgId, projectId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const fields = [];
    const values = [];

    if (data.canvasWidth) {
      values.push(data.canvasWidth);
      fields.push(`canvas_width = $${values.length}`);
    }
    if (data.canvasHeight) {
      values.push(data.canvasHeight);
      fields.push(`canvas_height = $${values.length}`);
    }
    if (data.backgroundColor) {
      values.push(data.backgroundColor);
      fields.push(`background_color = $${values.length}`);
    }
    if (data.durationMs) {
      values.push(data.durationMs);
      fields.push(`duration_ms = $${values.length}`);
    }
    if (data.frameRate) {
      values.push(data.frameRate);
      fields.push(`frame_rate = $${values.length}`);
    }

    if (fields.length > 0) {
      values.push(projectId, orgId);
      await client.query(
        `UPDATE app.projects SET ${fields.join(', ')}, updated_at = now()
         WHERE id = $${values.length - 1} AND org_id = $${values.length}`,
        values
      );
    }

    // Return updated canvas
    const res = await client.query(
      `SELECT id, name, canvas_width, canvas_height, frame_rate, duration_ms, background_color
       FROM app.projects WHERE id = $1`,
      [projectId]
    );
    return res.rows[0];
  });
}

// =============================================================================
// 3. TIMELINE & KEYFRAME OPERATIONS
// =============================================================================

async function getTimelineData(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const projRes = await client.query(
      `SELECT id, name, frame_rate, duration_ms FROM app.projects WHERE id = $1 AND org_id = $2`,
      [projectId, orgId]
    );
    if (projRes.rows.length === 0) throw ApiError.notFound('Project not found');

    const scenesRes = await client.query(
      `SELECT id, name, position, duration_ms FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`,
      [projectId]
    );

    const sceneIds = scenesRes.rows.map((s) => s.id);
    let objects = [];
    let tracks = [];
    let keyframes = [];

    if (sceneIds.length > 0) {
      const objRes = await client.query(
        `SELECT id, scene_id, name, object_type, is_visible, is_locked, z_index FROM app.objects WHERE scene_id = ANY($1) ORDER BY z_index ASC`,
        [sceneIds]
      );
      objects = objRes.rows;

      const objIds = objects.map((o) => o.id);
      if (objIds.length > 0) {
        const trkRes = await client.query(
          `SELECT * FROM app.animation_tracks WHERE object_id = ANY($1) ORDER BY created_at ASC`,
          [objIds]
        );
        tracks = trkRes.rows;

        const trkIds = tracks.map((t) => t.id);
        if (trkIds.length > 0) {
          const kfRes = await client.query(
            `SELECT * FROM app.keyframes WHERE track_id = ANY($1) ORDER BY time_ms ASC`,
            [trkIds]
          );
          keyframes = kfRes.rows;
        }
      }
    }

    const audioRes = await client.query(
      `SELECT * FROM app.audio_tracks WHERE project_id = $1 ORDER BY start_time_ms ASC`,
      [projectId]
    );

    return {
      project: projRes.rows[0],
      scenes: scenesRes.rows,
      objects,
      tracks,
      keyframes,
      audioTracks: audioRes.rows,
    };
  });
}

async function updateTimeline(userId, orgId, projectId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    if (data.durationMs || data.frameRate) {
      const fields = [];
      const values = [];
      if (data.durationMs) {
        values.push(data.durationMs);
        fields.push(`duration_ms = $${values.length}`);
      }
      if (data.frameRate) {
        values.push(data.frameRate);
        fields.push(`frame_rate = $${values.length}`);
      }
      values.push(projectId, orgId);
      await client.query(
        `UPDATE app.projects SET ${fields.join(', ')} WHERE id = $${values.length - 1} AND org_id = $${values.length}`,
        values
      );
    }
    return getTimelineData(userId, orgId, projectId);
  });
}

async function batchUpsertKeyframes(userId, orgId, projectId, keyframes) {
  return withTransaction({ userId, orgId }, async (client) => {
    const results = [];
    for (const kf of keyframes) {
      const { trackId, timeMs, valueNumeric, valueExtra, easing, customEasingCurve } = kf;
      const res = await client.query(
        `INSERT INTO app.keyframes (track_id, time_ms, value_numeric, value_extra, easing, custom_easing_curve)
         VALUES ($1, $2, $3, $4, COALESCE($5, 'ease_in_out'), $6)
         ON CONFLICT (track_id, time_ms) DO UPDATE SET
           value_numeric = EXCLUDED.value_numeric,
           value_extra = EXCLUDED.value_extra,
           easing = EXCLUDED.easing,
           custom_easing_curve = EXCLUDED.custom_easing_curve
         RETURNING *`,
        [trackId, timeMs, valueNumeric ?? null, valueExtra ? JSON.stringify(valueExtra) : null, easing, customEasingCurve || null]
      );
      results.push(res.rows[0]);
    }
    return results;
  });
}

// =============================================================================
// 4. CHARACTER RIGGING LAB
// =============================================================================

async function getProjectRigs(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(
      `SELECT cr.*, o.name AS root_object_name
       FROM app.character_rigs cr
       LEFT JOIN app.objects o ON o.id = cr.root_object_id
       WHERE cr.project_id = $1
       ORDER BY cr.created_at ASC`,
      [projectId]
    );
    return res.rows;
  });
}

async function createProjectRig(userId, orgId, projectId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    // Validate project
    const proj = await client.query(
      `SELECT id FROM app.projects WHERE id = $1 AND org_id = $2`,
      [projectId, orgId]
    );
    if (proj.rows.length === 0) throw ApiError.notFound('Project not found');

    const name = data.name || 'Hero Character Rig';
    const rigType = data.rigType || 'humanoid';
    const bones = data.bones || [];
    const constraints = data.constraints || [];
    const poses = data.poses || {};
    const rootObjectId = data.rootObjectId || null;
    const sceneId = data.sceneId || null;

    // Rig validation
    const errors = [];
    const boneIds = new Set(bones.map((b) => b.id));
    for (const b of bones) {
      if (b.parentId && !boneIds.has(b.parentId)) {
        errors.push(`Bone "${b.name || b.id}" references missing parent "${b.parentId}"`);
      }
    }

    const validationStatus = {
      valid: errors.length === 0,
      errors,
      validatedAt: new Date().toISOString(),
    };

    const res = await client.query(
      `INSERT INTO app.character_rigs (project_id, scene_id, root_object_id, name, rig_type, bones, constraints, poses, validation_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [projectId, sceneId, rootObjectId, name, rigType, JSON.stringify(bones), JSON.stringify(constraints), JSON.stringify(poses), JSON.stringify(validationStatus)]
    );
    return res.rows[0];
  });
}

async function updateRig(userId, orgId, rigId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const existing = await client.query(
      `SELECT cr.* FROM app.character_rigs cr
       JOIN app.projects p ON p.id = cr.project_id
       WHERE cr.id = $1 AND p.org_id = $2`,
      [rigId, orgId]
    );
    if (existing.rows.length === 0) throw ApiError.notFound('Rig not found');

    const fields = [];
    const values = [];

    if (data.name !== undefined) {
      values.push(data.name);
      fields.push(`name = $${values.length}`);
    }
    if (data.rigType !== undefined) {
      values.push(data.rigType);
      fields.push(`rig_type = $${values.length}`);
    }
    if (data.bones !== undefined) {
      values.push(JSON.stringify(data.bones));
      fields.push(`bones = $${values.length}`);

      // Perform validation check on updated bones
      const errors = [];
      const boneIds = new Set(data.bones.map((b) => b.id));
      for (const b of data.bones) {
        if (b.parentId && !boneIds.has(b.parentId)) {
          errors.push(`Bone "${b.name || b.id}" references missing parent "${b.parentId}"`);
        }
      }
      values.push(JSON.stringify({ valid: errors.length === 0, errors, validatedAt: new Date().toISOString() }));
      fields.push(`validation_status = $${values.length}`);
    }
    if (data.constraints !== undefined) {
      values.push(JSON.stringify(data.constraints));
      fields.push(`constraints = $${values.length}`);
    }
    if (data.poses !== undefined) {
      values.push(JSON.stringify(data.poses));
      fields.push(`poses = $${values.length}`);
    }
    if (data.rootObjectId !== undefined) {
      values.push(data.rootObjectId);
      fields.push(`root_object_id = $${values.length}`);
    }

    if (fields.length === 0) return existing.rows[0];

    values.push(rigId);
    const res = await client.query(
      `UPDATE app.character_rigs SET ${fields.join(', ')}, updated_at = now()
       WHERE id = $${values.length} RETURNING *`,
      values
    );
    return res.rows[0];
  });
}

async function deleteRig(userId, orgId, rigId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(
      `DELETE FROM app.character_rigs cr
       USING app.projects p
       WHERE cr.project_id = p.id AND cr.id = $1 AND p.org_id = $2
       RETURNING cr.id`,
      [rigId, orgId]
    );
    if (res.rows.length === 0) throw ApiError.notFound('Rig not found');
    return { success: true };
  });
}

// =============================================================================
// 5. SCENE & CAMERA MANAGER
// =============================================================================

async function getProjectScenes(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(
      `SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position ASC`,
      [projectId]
    );
    return res.rows;
  });
}

async function createProjectScene(userId, orgId, projectId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const posRes = await client.query(
      `SELECT COALESCE(MAX(position), -1) + 1 AS next FROM app.scenes WHERE project_id = $1`,
      [projectId]
    );
    const position = data.position !== undefined ? data.position : posRes.rows[0].next;
    const name = data.name || `Scene ${position + 1}`;
    const durationMs = data.durationMs || 10000;
    const transitionType = data.transitionType || 'none';
    const transitionDurationMs = data.transitionDurationMs || 500;
    const backgroundColor = data.backgroundColor || '#0F172A';

    const res = await client.query(
      `INSERT INTO app.scenes (project_id, name, position, duration_ms, transition_type, transition_duration_ms, background_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [projectId, name, position, durationMs, transitionType, transitionDurationMs, backgroundColor]
    );
    return res.rows[0];
  });
}

async function updateScene(userId, orgId, sceneId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const fields = [];
    const values = [];

    if (data.name !== undefined) {
      values.push(data.name);
      fields.push(`name = $${values.length}`);
    }
    if (data.durationMs !== undefined) {
      values.push(data.durationMs);
      fields.push(`duration_ms = $${values.length}`);
    }
    if (data.transitionType !== undefined) {
      values.push(data.transitionType);
      fields.push(`transition_type = $${values.length}`);
    }
    if (data.transitionDurationMs !== undefined) {
      values.push(data.transitionDurationMs);
      fields.push(`transition_duration_ms = $${values.length}`);
    }
    if (data.backgroundColor !== undefined) {
      values.push(data.backgroundColor);
      fields.push(`background_color = $${values.length}`);
    }
    if (data.position !== undefined) {
      values.push(data.position);
      fields.push(`position = $${values.length}`);
    }

    if (fields.length === 0) throw ApiError.badRequest('No fields provided');

    values.push(sceneId);
    const res = await client.query(
      `UPDATE app.scenes SET ${fields.join(', ')}, updated_at = now()
       WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (res.rows.length === 0) throw ApiError.notFound('Scene not found');
    return res.rows[0];
  });
}

async function deleteScene(userId, orgId, sceneId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const scene = await client.query(`SELECT project_id FROM app.scenes WHERE id = $1`, [sceneId]);
    if (scene.rows.length === 0) throw ApiError.notFound('Scene not found');

    const total = await client.query(
      `SELECT count(*) FROM app.scenes WHERE project_id = $1`,
      [scene.rows[0].project_id]
    );
    if (parseInt(total.rows[0].count, 10) <= 1) {
      throw ApiError.badRequest('A project must contain at least one scene');
    }

    await client.query(`DELETE FROM app.scenes WHERE id = $1`, [sceneId]);
    return { success: true };
  });
}

// =============================================================================
// 6. AUDIO & VOICE TRACKS
// =============================================================================

async function getProjectAudio(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(
      `SELECT * FROM app.audio_tracks WHERE project_id = $1 ORDER BY start_time_ms ASC`,
      [projectId]
    );
    return res.rows;
  });
}

async function createProjectAudio(userId, orgId, projectId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const { name, trackType, src, startTimeMs, durationMs, trimStartMs, trimEndMs, volume, pan, muted, solo, effects, markers, ttsConfig, sceneId } = data;
    if (!src) throw ApiError.badRequest('Audio src required');

    const res = await client.query(
      `INSERT INTO app.audio_tracks (project_id, scene_id, name, track_type, src, start_time_ms, duration_ms, trim_start_ms, trim_end_ms, volume, pan, muted, solo, effects, markers, tts_config)
       VALUES ($1, $2, COALESCE($3, 'Audio Track'), COALESCE($4, 'voice'), $5, COALESCE($6, 0), COALESCE($7, 5000), COALESCE($8, 0), COALESCE($9, 0), COALESCE($10, 1.0), COALESCE($11, 0.0), COALESCE($12, false), COALESCE($13, false), COALESCE($14, '[]'::jsonb), COALESCE($15, '[]'::jsonb), $16)
       RETURNING *`,
      [
        projectId,
        sceneId || null,
        name,
        trackType,
        src,
        startTimeMs,
        durationMs,
        trimStartMs,
        trimEndMs,
        volume,
        pan,
        muted,
        solo,
        effects ? JSON.stringify(effects) : undefined,
        markers ? JSON.stringify(markers) : undefined,
        ttsConfig ? JSON.stringify(ttsConfig) : null,
      ]
    );
    return res.rows[0];
  });
}

async function updateAudio(userId, orgId, audioId, data) {
  return withTransaction({ userId, orgId }, async (client) => {
    const fields = [];
    const values = [];

    const allowed = ['name', 'track_type', 'src', 'start_time_ms', 'duration_ms', 'trim_start_ms', 'trim_end_ms', 'volume', 'pan', 'muted', 'solo', 'effects', 'markers', 'tts_config'];
    for (const [key, val] of Object.entries(data)) {
      const snake = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      if (allowed.includes(snake) && val !== undefined) {
        values.push(['effects', 'markers', 'tts_config'].includes(snake) ? JSON.stringify(val) : val);
        fields.push(`${snake} = $${values.length}`);
      }
    }

    if (fields.length === 0) throw ApiError.badRequest('No fields provided');

    values.push(audioId);
    const res = await client.query(
      `UPDATE app.audio_tracks SET ${fields.join(', ')}, updated_at = now()
       WHERE id = $${values.length} RETURNING *`,
      values
    );
    if (res.rows.length === 0) throw ApiError.notFound('Audio track not found');
    return res.rows[0];
  });
}

async function deleteAudio(userId, orgId, audioId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(`DELETE FROM app.audio_tracks WHERE id = $1 RETURNING id`, [audioId]);
    if (res.rows.length === 0) throw ApiError.notFound('Audio track not found');
    return { success: true };
  });
}

// =============================================================================
// 7. EXPORT & RENDER QUEUE
// =============================================================================

async function getProjectRenders(userId, orgId, projectId) {
  return withTransaction({ userId, orgId }, async (client) => {
    const res = await client.query(
      `SELECT ej.*, rw.name AS worker_name, p.name AS project_name
       FROM app.export_jobs ej
       JOIN app.projects p ON p.id = ej.project_id
       LEFT JOIN app.render_workers rw ON rw.id = ej.worker_id
       WHERE ej.project_id = $1
       ORDER BY ej.requested_at DESC`,
      [projectId]
    );
    return res.rows;
  });
}

async function submitRender(userId, orgId, projectId, data) {
  // Use production export / render engine
  return exportJobsService.createExportJob(userId, orgId, projectId, {
    format: data.format || 'mp4',
    resolutionWidth: data.resolutionWidth,
    resolutionHeight: data.resolutionHeight,
    quality: data.quality || 'high',
    idempotencyKey: data.idempotencyKey,
  });
}

async function getRenderDetail(userId, orgId, jobId) {
  return renderService.getJob(userId, orgId, jobId);
}

async function cancelRender(userId, orgId, jobId) {
  return renderService.cancelJob(userId, orgId, jobId);
}

async function retryRender(userId, orgId, jobId) {
  return renderService.retryJob(userId, orgId, jobId);
}

async function getRenderDownload(jobId) {
  return renderService.getJobDownload(jobId);
}

module.exports = {
  getProjectBundle,
  updateProject,
  createProject,
  duplicateProject,
  getCanvasData,
  updateCanvas,
  getTimelineData,
  updateTimeline,
  batchUpsertKeyframes,
  getProjectRigs,
  createProjectRig,
  updateRig,
  deleteRig,
  getProjectScenes,
  createProjectScene,
  updateScene,
  deleteScene,
  getProjectAudio,
  createProjectAudio,
  updateAudio,
  deleteAudio,
  getProjectRenders,
  submitRender,
  getRenderDetail,
  cancelRender,
  retryRender,
  getRenderDownload,
};
