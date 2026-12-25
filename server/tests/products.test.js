import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { createProduct, resetDb } from './helpers.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => db.destroy());

describe('GET /api/products', () => {
  it('returns all products in API format', async () => {
    await createProduct({ name: 'Mouse', price_cents: 4599, stock: 3 });
    await createProduct({ name: 'Keyboard', price_cents: 8950, stock: 0 });

    const res = await request(app).get('/api/products');

    expect(res.status).toBe(200);
    expect(res.body.products).toHaveLength(2);
    expect(res.body.products[0]).toMatchObject({
      name: 'Mouse',
      priceCents: 4599,
      stock: 3,
    });
  });

  it('returns an empty list when there are no products', async () => {
    const res = await request(app).get('/api/products');

    expect(res.status).toBe(200);
    expect(res.body.products).toEqual([]);
  });
});

describe('GET /api/products/:id', () => {
  it('returns one product', async () => {
    const product = await createProduct({ name: 'Monitor' });

    const res = await request(app).get(`/api/products/${product.id}`);

    expect(res.status).toBe(200);
    expect(res.body.product.name).toBe('Monitor');
  });

  it('returns 404 for a product that does not exist', async () => {
    const res = await request(app).get('/api/products/999');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 for an invalid id', async () => {
    const res = await request(app).get('/api/products/abc');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
