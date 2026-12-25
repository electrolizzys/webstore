import pino from 'pino';
import { config } from './config.js';

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'customerEmail',
      '*.customerEmail',
      'customer.email',
    ],
    censor: '[redacted]',
  },
  transport: config.env === 'development' ? { target: 'pino-pretty' } : undefined,
});
