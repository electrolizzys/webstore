import knex from 'knex';
import knexConfig from '../knexfile.js';

export async function setup() {
  const db = knex(knexConfig.test);
  try {
    await db.migrate.rollback(undefined, true);
    await db.migrate.latest();
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      throw new Error(
        'Cannot reach the test database. Start it with `docker compose up -d db` and try again.',
        { cause: err },
      );
    }
    throw err;
  } finally {
    await db.destroy();
  }
}
