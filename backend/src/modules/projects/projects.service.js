const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');

async function listProjects(userId, orgId, { isTemplate, isArchived, limit, offset }) {
  const conditions = ['org_id = $1', 'deleted_at IS NULL'];
  const values = [orgId];
  if (isTemplate !== undefined) { values.push(isTemplate); conditions.push(`is_template = $${values.length}`); }
  if (isArchived !== undefined) { values.push(isArchived); conditions.push(`is_archived = $${values.length}`); }
  values.push(limit, offset);

  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.projects WHERE ${conditions.join(' AND ')}
       ORDER BY last_opened_at DESC NULLS LAST, created_at DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    )
  );
  return rows;
}

async function createProject(userId, orgId, data) {
  const { rows } = await withTransaction({ userId, orgId }, async (client) => {
    const project = await client.query(
      `INSERT INTO app.projects (org_id, owner_id, name, canvas_width, canvas_height, frame_rate, duration_ms, background_color)
       VALUES ($1, $2, COALESCE($3, 'Untitled Project'), COALESCE($4, 1920), COALESCE($5, 1080), COALESCE($6, 30), COALESCE($7, 10000), COALESCE($8, '#FFFFFF'))
       RETURNING *`,
      [orgId, userId, data.name, data.canvasWidth, data.canvasHeight, data.frameRate, data.durationMs, data.backgroundColor]
    );
    await client.query(`INSERT INTO app.scenes (project_id, name, position) VALUES ($1, 'Scene 1', 0)`, [project.rows[0].id]);
    return project;
  });
  return rows[0];
}

async function getProject(userId, orgId, id) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.projects WHERE id = $1 AND deleted_at IS NULL`, [id])
  );
  if (rows.length === 0) throw ApiError.notFound('Project not found.');
  return rows[0];
}

async function touchLastOpened(userId, orgId, id) {
  await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.projects SET last_opened_at = now() WHERE id = $1`, [id])
  );
}

const UPDATABLE = {
  name: 'name', canvasWidth: 'canvas_width', canvasHeight: 'canvas_height', frameRate: 'frame_rate',
  durationMs: 'duration_ms', backgroundColor: 'background_color', thumbnailUrl: 'thumbnail_url',
  isArchived: 'is_archived',
};

async function updateProject(userId, orgId, id, data) {
  const fields = [];
  const values = [];
  for (const [key, column] of Object.entries(UPDATABLE)) {
    if (data[key] !== undefined) { values.push(data[key]); fields.push(`${column} = $${values.length}`); }
  }
  if (fields.length === 0) throw ApiError.badRequest('No fields to update.');
  values.push(id);
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.projects SET ${fields.join(', ')} WHERE id = $${values.length} RETURNING *`, values)
  );
  if (rows.length === 0) throw ApiError.notFound('Project not found.');
  return rows[0];
}

async function deleteProject(userId, orgId, id) {
  const { rowCount } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`UPDATE app.projects SET deleted_at = now() WHERE id = $1`, [id])
  );
  if (rowCount === 0) throw ApiError.notFound('Project not found.');
}

/** Deep-copies a project: canvas settings, scenes, the full object tree
 *  (including character rig parent/child relationships), animation tracks,
 *  keyframes, and effects. Used both for "Duplicate project" and for
 *  "Use this template" (PRD Section 7.17, FR-17.2). */
async function duplicateProject(userId, orgId, sourceId, { name } = {}) {
  return withTransaction({ userId, orgId }, async (client) => {
    const source = await client.query(`SELECT * FROM app.projects WHERE id = $1 AND deleted_at IS NULL`, [sourceId]);
    if (source.rows.length === 0) throw ApiError.notFound('Source project not found.');
    const src = source.rows[0];

    const newProject = await client.query(
      `INSERT INTO app.projects (org_id, owner_id, name, canvas_width, canvas_height, frame_rate, duration_ms, background_color)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [orgId, userId, name || `${src.name} (copy)`, src.canvas_width, src.canvas_height, src.frame_rate, src.duration_ms, src.background_color]
    );
    const newProjectId = newProject.rows[0].id;

    const scenes = await client.query(`SELECT * FROM app.scenes WHERE project_id = $1 ORDER BY position`, [sourceId]);
    for (const scene of scenes.rows) {
      const newScene = await client.query(
        `INSERT INTO app.scenes (project_id, name, position, duration_ms) VALUES ($1, $2, $3, $4) RETURNING id`,
        [newProjectId, scene.name, scene.position, scene.duration_ms]
      );
      const newSceneId = newScene.rows[0].id;

      // Copy objects preserving parent/child rig structure: first pass
      // creates every object with no parent, remembering old->new id
      // mapping; second pass re-parents using that mapping.
      const objects = await client.query(`SELECT * FROM app.objects WHERE scene_id = $1 ORDER BY created_at`, [scene.id]);
      const idMap = new Map();
      for (const obj of objects.rows) {
        const inserted = await client.query(
          `INSERT INTO app.objects
             (scene_id, asset_id, object_type, name, z_index, is_visible, is_locked,
              position_x, position_y, width, height, rotation_deg, scale_x, scale_y, opacity,
              fill_color, stroke_color, stroke_width, properties)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
           RETURNING id`,
          [newSceneId, obj.asset_id, obj.object_type, obj.name, obj.z_index, obj.is_visible, obj.is_locked,
           obj.position_x, obj.position_y, obj.width, obj.height, obj.rotation_deg, obj.scale_x, obj.scale_y, obj.opacity,
           obj.fill_color, obj.stroke_color, obj.stroke_width, obj.properties]
        );
        idMap.set(obj.id, inserted.rows[0].id);

        // Copy this object's animation tracks + keyframes.
        const tracks = await client.query(`SELECT * FROM app.animation_tracks WHERE object_id = $1`, [obj.id]);
        for (const track of tracks.rows) {
          const newTrack = await client.query(
            `INSERT INTO app.animation_tracks (object_id, property, loop_mode, playback_speed, source)
             VALUES ($1, $2, $3, $4, $5) RETURNING id`,
            [inserted.rows[0].id, track.property, track.loop_mode, track.playback_speed, track.source]
          );
          const keyframes = await client.query(`SELECT * FROM app.keyframes WHERE track_id = $1 ORDER BY time_ms`, [track.id]);
          for (const kf of keyframes.rows) {
            await client.query(
              `INSERT INTO app.keyframes (track_id, time_ms, value_numeric, value_extra, easing, custom_easing_curve)
               VALUES ($1, $2, $3, $4, $5, $6)`,
              [newTrack.rows[0].id, kf.time_ms, kf.value_numeric, kf.value_extra, kf.easing, kf.custom_easing_curve]
            );
          }
        }

        // Copy per-object effects.
        const effects = await client.query(`SELECT * FROM app.effect_configs WHERE object_id = $1`, [obj.id]);
        for (const fx of effects.rows) {
          await client.query(
            `INSERT INTO app.effect_configs (object_id, effect_type, is_enabled, params) VALUES ($1, $2, $3, $4)`,
            [inserted.rows[0].id, fx.effect_type, fx.is_enabled, fx.params]
          );
        }
      }
      // Re-parent using the id map now that every object in the scene exists.
      for (const obj of objects.rows) {
        if (obj.parent_object_id) {
          await client.query(`UPDATE app.objects SET parent_object_id = $1 WHERE id = $2`, [idMap.get(obj.parent_object_id), idMap.get(obj.id)]);
        }
      }

      // Scene-level effects.
      const sceneEffects = await client.query(`SELECT * FROM app.effect_configs WHERE scene_id = $1`, [scene.id]);
      for (const fx of sceneEffects.rows) {
        await client.query(`INSERT INTO app.effect_configs (scene_id, effect_type, is_enabled, params) VALUES ($1, $2, $3, $4)`, [newSceneId, fx.effect_type, fx.is_enabled, fx.params]);
      }
    }

    return newProject.rows[0];
  });
}

// ------------------------------------------------------------- versions ---
async function createVersion(userId, orgId, projectId, label) {
  return withTransaction({ userId, orgId }, async (client) => {
    const project = await client.query(`SELECT * FROM app.projects WHERE id = $1 AND deleted_at IS NULL`, [projectId]);
    if (project.rows.length === 0) throw ApiError.notFound('Project not found.');

    const scenes = await client.query(`SELECT * FROM app.scenes WHERE project_id = $1`, [projectId]);
    const snapshot = { project: project.rows[0], scenes: [] };
    for (const scene of scenes.rows) {
      const objects = await client.query(`SELECT * FROM app.objects WHERE scene_id = $1`, [scene.id]);
      snapshot.scenes.push({ scene, objects: objects.rows });
    }

    const { rows } = await client.query(
      `INSERT INTO app.project_versions (project_id, label, snapshot, created_by) VALUES ($1, $2, $3, $4) RETURNING id, project_id, label, created_at`,
      [projectId, label || null, JSON.stringify(snapshot), userId]
    );
    return rows[0];
  });
}

async function listVersions(userId, orgId, projectId) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT id, project_id, label, created_by, created_at FROM app.project_versions WHERE project_id = $1 ORDER BY created_at DESC`, [projectId])
  );
  return rows;
}

// ------------------------------------------------------------- templates --
async function publishTemplate(userId, orgId, projectId, { category, description, isPublic }) {
  return withTransaction({ userId, orgId }, async (client) => {
    const project = await client.query(`UPDATE app.projects SET is_template = true WHERE id = $1 RETURNING id`, [projectId]);
    if (project.rows.length === 0) throw ApiError.notFound('Project not found.');
    const { rows } = await client.query(
      `INSERT INTO app.template_details (project_id, category, description, is_public, published_at)
       VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() ELSE NULL END)
       ON CONFLICT (project_id) DO UPDATE SET category = EXCLUDED.category, description = EXCLUDED.description,
         is_public = EXCLUDED.is_public, published_at = CASE WHEN EXCLUDED.is_public THEN now() ELSE app.template_details.published_at END
       RETURNING *`,
      [projectId, category, description || null, !!isPublic]
    );
    return rows[0];
  });
}

/** Public template gallery: visible to any authenticated user via the
 *  template_details RLS policy (is_public rows are visible cross-tenant). */
async function listPublicTemplates(userId, { category, limit, offset }) {
  const conditions = ['td.is_public = true'];
  const values = [];
  if (category) { values.push(category); conditions.push(`td.category = $${values.length}`); }
  values.push(limit, offset);
  const ctx = userId ? { userId } : { service: true };
  const { rows } = await withTransaction(ctx, (client) =>
    client.query(
      `SELECT p.id, p.name, p.canvas_width, p.canvas_height, p.thumbnail_url, td.category, td.description, td.usage_count
       FROM app.template_details td JOIN app.projects p ON p.id = td.project_id
       WHERE ${conditions.join(' AND ')} AND p.deleted_at IS NULL
       ORDER BY td.usage_count DESC LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    )
  );
  return rows;
}

module.exports = {
  listProjects, createProject, getProject, touchLastOpened, updateProject, deleteProject, duplicateProject,
  createVersion, listVersions, publishTemplate, listPublicTemplates,
};
