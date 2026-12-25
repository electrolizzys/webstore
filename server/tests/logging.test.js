import { afterAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { listProducts } from '../src/repositories/products.js';

vi.mock('../src/repositories/products.js', async (importOriginal) => ({
  ...(await importOriginal()),
  listProducts: vi.fn(),
}));

const app = createApp();

afterAll(() => db.destroy());

describe('request ids', () => {
  it('adds a generated X-Request-Id header to every response', async () => {
    const res = await request(app).get('/api/health');

    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reuses a valid X-Request-Id sent by the caller', async () => {
    const res = await request(app).get('/api/health').set('X-Request-Id', 'abc-123');

    expect(res.headers['x-request-id']).toBe('abc-123');
  });

  it('ignores an invalid X-Request-Id and generates a new one', async () => {
    const res = await request(app)
      .get('/api/health')
      .set('X-Request-Id', 'bad id with spaces');

    expect(res.headers['x-request-id']).not.toBe('bad id with spaces');
  });

  it('includes the request id in error responses', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body.error.requestId).toBe(res.headers['x-request-id']);
  });
});

describe('unexpected errors', () => {
  it('return a generic 500 with the request id and no internal details', async () => {
    listProducts.mockRejectedValueOnce(new Error('connection to database lost'));

    const res = await request(app).get('/api/products');

    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong',
      requestId: res.headers['x-request-id'],
    });
  });
});
