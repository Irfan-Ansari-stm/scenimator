const logger = require('../config/logger');

// PostgreSQL error codes we translate into clean, predictable HTTP responses
// instead of leaking raw database errors to API clients.
const PG_ERROR_MAP = {
  '23505': { status: 409, message: 'A record with these values already exists.' },   // unique_violation
  '23503': { status: 409, message: 'This action references a record that does not exist.' }, // foreign_key_violation
  '23514': { status: 400, message: 'The provided values violate a data constraint.' }, // check_violation
  '22P02': { status: 400, message: 'One or more fields have an invalid format.' },   // invalid_text_representation
  '42501': { status: 403, message: 'You do not have permission to perform this action.' }, // insufficient_privilege (RLS)
};

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.isApiError) {
    if (err.statusCode >= 500) logger.error(err.message, { stack: err.stack, requestId: req.id });
    return res.status(err.statusCode).json({
      error: { message: err.message, details: err.details || undefined },
    });
  }

  if (err.code && PG_ERROR_MAP[err.code]) {
    const mapped = PG_ERROR_MAP[err.code];
    logger.warn('Database constraint error', { code: err.code, detail: err.detail, requestId: req.id });
    return res.status(mapped.status).json({ error: { message: mapped.message } });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Request body is not valid JSON.' } });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: { message: 'Request body is too large.' } });
  }
  if (err.name === 'MulterError') {
    const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({ error: { message: `Upload failed: ${err.message}` } });
  }

  if (err.name === 'ZodError') {
    return res.status(400).json({
      error: { message: 'Validation failed', details: err.issues },
    });
  }

  if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: { message: 'Invalid or expired token.' } });
  }

  logger.error('Unhandled error', { message: err.message, stack: err.stack, requestId: req.id });
  return res.status(500).json({ error: { message: 'Internal server error.' } });
}

module.exports = errorHandler;
