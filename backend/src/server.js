const app = require('./app');
const env = require('./config/env');
const logger = require('./config/logger');
const { pool, healthCheck } = require('./db/pool');
const { startMaintenanceScheduler, stopMaintenanceScheduler } = require('./jobs/maintenance');

const server = app.listen(env.port, async () => {
  logger.info(`AnimatePro backend listening on port ${env.port} [${env.nodeEnv}]`);
  try {
    const ok = await healthCheck();
    if (ok) {
      logger.info('Connected to PostgreSQL database "animatepro" successfully');
    }
  } catch (err) {
    logger.error('Database connection failed', { error: err.message });
  }
  if (process.env.DISABLE_SCHEDULER !== 'true') startMaintenanceScheduler();
});

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down gracefully...`);
  stopMaintenanceScheduler();
  server.close(async () => {
    await pool.end();
    logger.info('Shutdown complete.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason: reason?.message || reason });
});
