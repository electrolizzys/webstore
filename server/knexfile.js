import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirname = path.dirname(fileURLToPath(import.meta.url));

const base = {
  client: 'pg',
  migrations: { directory: path.join(dirname, 'migrations') },
  seeds: { directory: path.join(dirname, 'seeds') },
  pool: { min: 0, max: 10 },
};

export default {
  development: {
    ...base,
    connection:
      process.env.DATABASE_URL ?? 'postgres://webstore:webstore@localhost:5432/webstore',
  },
  test: {
    ...base,
    connection:
      process.env.TEST_DATABASE_URL ??
      'postgres://webstore:webstore@localhost:5432/webstore_test',
  },
  production: {
    ...base,
    connection: process.env.DATABASE_URL,
  },
};
