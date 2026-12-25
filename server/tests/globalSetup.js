import knex from 'knex';
import knexConfig from '../knexfile.js';

export async function setup() {
  const db = knex(knexConfig.test);
  try {
    await db.migrate.rollback(undefined, true);
    await db.migrate.latest();
  } finally {
    await db.destroy();
  }
}
