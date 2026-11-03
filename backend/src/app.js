require('express-async-errors');
const express = require('express');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const cookieParser = require('cookie-parser');

const env = require('./config/env');
const logger = require('./config/logger');
const requestId = require('./middleware/requestId');
const { apiLimiter } = require('./middleware/rateLimit');
const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');
const { healthCheck } = require('./db/pool');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(requestId);
app.use(helmet());
const allowAnyOrigin = env.corsOrigins.includes('*');
app.use(
  cors({
    origin: allowAnyOrigin ? '*' : env.corsOrigins,
    // Browsers reject 'Access-Control-Allow-Origin: *' together with
    // credentials, so credentials are only enabled for an explicit allow-list.
    credentials: !allowAnyOrigin,
  })
);
app.use(compression());
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(
  morgan(env.nodeEnv === 'production' ? 'combined' : 'dev', {
    stream: { write: (msg) => logger.http ? logger.http(msg.trim()) : logger.info(msg.trim()) },
  })
);
app.use('/api', apiLimiter);

app.get('/health', async (req, res) => {
  try {
    const dbOk = await healthCheck();
    res.status(dbOk ? 200 : 503).json({ status: dbOk ? 'ok' : 'degraded', database: dbOk });
  } catch (err) {
    res.status(503).json({ status: 'degraded', database: false, error: err.message });
  }
});

app.use('/uploads', express.static(path.resolve(env.uploadDir)));
app.use('/api/v1', require('./routes'));
app.use('/api', require('./routes'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
