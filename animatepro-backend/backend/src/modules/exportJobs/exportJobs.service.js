const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { incrementUsage, reserveUsage } = require('../usage/usage.service');
const { notifyUser } = require('../notifications/notifications.service');
const { enqueueWebhookEvent } = require('../webhooks/webhooks.dispatcher');

/** Stands in for the real render-worker pipeline (Playwright + FFmpeg,
 *  tech-stack Section 14). Runs synchronously here so this reference
 *  backend is fully testable without a queue/worker deployment; a real
 *  implementation would enqueue this work via BullMQ and let a separate
 *  worker process update the row's status/progress over time, exactly the
 *  operations this function performs, just asynchronously. */
async function createExportJob(userId, orgId, projectId, { format, resolutionWidth, resolutionHeight, quality, idempotencyKey }) {
  // Phase 1: idempotency replay, quota reservation, record the job as 'processing'.
  const reserved = await withTransaction({ userId, orgId }, async (client) => {
    if (idempotencyKey) {
      const existing = await client.query(
        `SELECT * FROM app.export_jobs WHERE project_id = $1 AND idempotency_key = $2`,
        [projectId, idempotencyKey]
      );
      if (existing.rows.length > 0) return { job: existing.rows[0], replay: true }; // safe replay of the same request
    }

    const project = await client.query(`SELECT duration_ms FROM app.projects WHERE id = $1 AND deleted_at IS NULL`, [projectId]);
    if (project.rows.length === 0) throw ApiError.notFound('Project not found.');
    const minutes = Math.max(1, Math.ceil(project.rows[0].duration_ms / 60000));

    if (format !== 'project_file') {
      await reserveUsage(client, orgId, 'export_minutes', minutes, "This export would exceed your plan's export-minutes quota for this billing cycle.");
    }

    const job = await client.query(
      `INSERT INTO app.export_jobs (project_id, requested_by, format, resolution_width, resolution_height, quality, idempotency_key, status, progress_pct, started_at)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6, 'high'), $7, 'processing', 0, now()) RETURNING *`,
      [projectId, userId, format, resolutionWidth || null, resolutionHeight || null, quality, idempotencyKey || null]
    );
    return { job: job.rows[0], replay: false, minutes: format === 'project_file' ? 0 : minutes };
  });
  if (reserved.replay) return reserved.job;

  // Phase 2: "render". A failure here marks the job failed and refunds the
  // reserved minutes in its own transaction (see createGenerationRequest).
  let completed;
  try {
    completed = await withTransaction({ userId, orgId }, async (client) => {
      const outputKey = `exports/${projectId}/${reserved.job.id}.${format === 'project_file' ? 'json' : format}`;
      const done = await client.query(
        `UPDATE app.export_jobs
         SET status = 'succeeded', progress_pct = 100, output_storage_key = $1, output_url = $2,
             output_file_size_bytes = $3, completed_at = now()
         WHERE id = $4 RETURNING *`,
        [outputKey, `https://cdn.animatepro.example/${outputKey}`, 1024 * 1024 * 5, reserved.job.id]
      );
      return done.rows[0];
    });
  } catch (err) {
    await withTransaction({ userId, orgId }, async (client) => {
      await client.query(`UPDATE app.export_jobs SET status = 'failed', error_message = $1, completed_at = now() WHERE id = $2`, [String(err.message).slice(0, 500), reserved.job.id]);
      if (reserved.minutes) await incrementUsage(client, orgId, 'export_minutes', -reserved.minutes);
    }).catch(() => {});
    throw err;
  }

  await notifyUser(userId, 'export_finished', { exportJobId: completed.id, projectId, format });
  await enqueueWebhookEvent(orgId, 'export.completed', { exportJobId: completed.id, projectId, format, outputUrl: completed.output_url });
  return completed;
}

async function getExportJob(userId, orgId, id) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.export_jobs WHERE id = $1`, [id])
  );
  if (rows.length === 0) throw ApiError.notFound('Export job not found.');
  return rows[0];
}

async function listExportJobs(userId, orgId, projectId, { limit, offset }) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.export_jobs WHERE project_id = $1 ORDER BY requested_at DESC LIMIT $2 OFFSET $3`, [projectId, limit, offset])
  );
  return rows;
}

module.exports = { createExportJob, getExportJob, listExportJobs };
