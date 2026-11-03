const { withTransaction } = require('../../db/context');
const ApiError = require('../../utils/ApiError');
const { incrementUsage, reserveUsage } = require('../usage/usage.service');
const { notifyUser } = require('../notifications/notifications.service');
const { enqueueWebhookEvent } = require('../webhooks/webhooks.dispatcher');

/**
 * Stands in for the real AI Orchestration Service described in the
 * tech-stack document (Section 12), which would call the Claude API with a
 * schema-constrained prompt. This deterministic mock produces the SAME
 * shape of output (a track + keyframes) so every downstream consumer
 * (timeline, undo/redo, export) is exercised identically to production —
 * only the source of the keyframe values differs. Swapping this function
 * out for a real @anthropic-ai/sdk call does not change the API contract.
 */
function generateMockAnimationPlan({ animationType, motionStyle, durationMs, motionIntensity }) {
  const duration = durationMs || 5000;
  const intensity = (motionIntensity ?? 70) / 100;
  const distance = Math.round(400 * intensity);
  const easing = motionStyle === 'robotic' ? 'linear' : motionStyle === 'bouncy' ? 'bounce' : motionStyle === 'elastic' ? 'elastic' : 'ease_in_out';

  if (animationType === 'camera_motion') {
    return { property: 'camera_zoom', keyframes: [{ timeMs: 0, value: 1 }, { timeMs: duration, value: 1 + 0.3 * intensity }], easing };
  }
  // character_motion / object_motion default: a simple left-to-right traverse.
  return {
    property: 'position_x',
    keyframes: [
      { timeMs: 0, value: 0 },
      { timeMs: Math.round(duration / 2), value: distance / 2 },
      { timeMs: duration, value: distance },
    ],
    easing,
  };
}

/**
 * Three short transactions instead of one long one, on purpose:
 *   1. RESERVE  - lock the org's subscription row, enforce the quota, count
 *                 the generation immediately, record the request as 'processing'.
 *   2. GENERATE - write the tracks/keyframes and mark the request 'succeeded'.
 *   3. FAIL     - only if (2) throws: mark the request 'failed' and refund the
 *                 reserved unit, in a NEW transaction. (Doing this inside (2)
 *                 would be useless -- the rethrow rolls it back and the failure
 *                 record would vanish.)
 */
async function createGenerationRequest(userId, orgId, projectId, input) {
  const reqRow = await withTransaction({ userId, orgId }, async (client) => {
    await reserveUsage(
      client, orgId, 'ai_generation', 1,
      'AI Animate generation quota exceeded for this billing cycle. Upgrade your plan or wait for the next cycle.'
    );
    const request = await client.query(
      `INSERT INTO app.ai_generation_requests
         (project_id, object_id, requested_by, prompt, animation_type, motion_style, motion_intensity, duration_ms, preserve_proportions, loop_requested, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, COALESCE($9, true), COALESCE($10, false), 'processing')
       RETURNING *`,
      [projectId, input.objectId || null, userId, input.prompt, input.animationType || null, input.motionStyle || null,
       input.motionIntensity ?? null, input.durationMs || null, input.preserveProportions, input.loopRequested]
    );
    return request.rows[0];
  });

  let completed;
  try {
    completed = await withTransaction({ userId, orgId }, async (client) => {
      const plan = generateMockAnimationPlan(input);
      let createdTrackId = null;

      if (input.objectId) {
        const track = await client.query(
          `INSERT INTO app.animation_tracks (object_id, property, source, ai_generation_id, loop_mode)
           VALUES ($1, $2, 'ai_generated', $3, $4)
           ON CONFLICT (object_id, property) DO UPDATE SET source = 'ai_generated', ai_generation_id = EXCLUDED.ai_generation_id
           RETURNING id`,
          [input.objectId, plan.property, reqRow.id, input.loopRequested ? 'loop' : 'none']
        );
        createdTrackId = track.rows[0].id;
        // Replace any existing keyframes on this track with the freshly generated plan.
        await client.query(`DELETE FROM app.keyframes WHERE track_id = $1`, [createdTrackId]);
        for (const kf of plan.keyframes) {
          await client.query(
            `INSERT INTO app.keyframes (track_id, time_ms, value_numeric, easing) VALUES ($1, $2, $3, $4)`,
            [createdTrackId, kf.timeMs, kf.value, plan.easing]
          );
        }
      }

      const done = await client.query(
        `UPDATE app.ai_generation_requests
         SET status = 'succeeded', result_payload = $1, tokens_used = $2, completed_at = now()
         WHERE id = $3 RETURNING *`,
        [JSON.stringify({ ...plan, trackId: createdTrackId }), 128, reqRow.id]
      );
      return done.rows[0];
    });
  } catch (err) {
    await withTransaction({ userId, orgId }, async (client) => {
      await client.query(
        `UPDATE app.ai_generation_requests SET status = 'failed', error_message = $1, completed_at = now() WHERE id = $2`,
        [String(err.message).slice(0, 500), reqRow.id]
      );
      await incrementUsage(client, orgId, 'ai_generation', -1); // refund the reserved unit
    }).catch(() => {});
    throw err;
  }

  await notifyUser(userId, 'ai_generation_ready', { requestId: completed.id, projectId });
  await enqueueWebhookEvent(orgId, 'ai.generation.completed', { requestId: completed.id, projectId, status: completed.status });
  return completed;
}

async function getGenerationRequest(userId, orgId, id) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(`SELECT * FROM app.ai_generation_requests WHERE id = $1`, [id])
  );
  if (rows.length === 0) throw ApiError.notFound('Generation request not found.');
  return rows[0];
}

async function listGenerationRequests(userId, orgId, projectId, { limit, offset }) {
  const { rows } = await withTransaction({ userId, orgId }, (client) =>
    client.query(
      `SELECT * FROM app.ai_generation_requests WHERE project_id = $1 ORDER BY requested_at DESC LIMIT $2 OFFSET $3`,
      [projectId, limit, offset]
    )
  );
  return rows;
}

module.exports = { createGenerationRequest, getGenerationRequest, listGenerationRequests };
