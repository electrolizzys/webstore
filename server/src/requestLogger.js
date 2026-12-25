import { randomUUID } from 'node:crypto';
import pinoHttp from 'pino-http';
import { logger } from './logger.js';

// Only accept simple ids from callers, so a header can't inject junk into the logs.
const VALID_REQUEST_ID = /^[\w-]{1,100}$/;

export const requestLogger = pinoHttp({
  logger,
  genReqId(req, res) {
    const incoming = req.headers['x-request-id'];
    const id = VALID_REQUEST_ID.test(incoming ?? '') ? incoming : randomUUID();
    res.setHeader('X-Request-Id', id);
    return id;
  },
  customLogLevel(req, res, err) {
    return err || res.statusCode >= 500 ? 'error' : 'info';
  },
  autoLogging: {
    ignore: (req) => req.url === '/api/health',
  },
});
