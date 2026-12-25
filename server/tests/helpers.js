import { db } from '../src/db.js';

/** Empties all tables and resets ids, so every test starts from a known state. */
export async function resetDb() {
  await db.raw('TRUNCATE order_items, orders, products RESTART IDENTITY CASCADE');
}

let counter = 0;

/** Inserts a product with sensible defaults; override any field you care about. */
export async function createProduct(overrides = {}) {
  counter += 1;
  const [row] = await db('products')
    .insert({
      name: `Test product ${counter}`,
      description: 'A product used in tests',
      price_cents: 1000,
      stock: 10,
      ...overrides,
    })
    .returning('*');
  return row;
}
