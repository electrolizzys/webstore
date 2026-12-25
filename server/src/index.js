import { createApp } from './app.js';
import { config } from './config.js';
import { db } from './db.js';
import { logger } from './logger.js';

const server = createApp().listen(config.port, () => {
  logger.info(`API listening on http://localhost:${config.port}`);
});

async function shutdown(signal) {
  logger.info(`${signal} received, shutting down`);
  server.close(async () => {
    await db.destroy();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
