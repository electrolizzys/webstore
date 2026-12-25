import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { createProduct, resetDb } from './helpers.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => db.destroy());

const customer = { name: 'Jane Doe', email: 'jane@example.com' };

async function placeOrder(items) {
  const res = await request(app).post('/api/orders').send({ items, customer });
  expect(res.status).toBe(201);
  return res.body.order;
}

const setStatus = (orderId, status) =>
  request(app).patch(`/api/orders/${orderId}/status`).send({ status });

const stockOf = async (id) => (await db('products').where({ id }).first()).stock;

describe('PATCH /api/orders/:id/status', () => {
  it('moves an order through pending -> paid -> shipped', async () => {
    const product = await createProduct();
    const order = await placeOrder([{ productId: product.id, quantity: 1 }]);
    expect(order.status).toBe('pending');

    const paid = await setStatus(order.id, 'paid');
    expect(paid.status).toBe(200);
    expect(paid.body.order.status).toBe('paid');

    const shipped = await setStatus(order.id, 'shipped');
    expect(shipped.status).toBe(200);
    expect(shipped.body.order.status).toBe('shipped');
  });

  it('rejects a transition the lifecycle does not allow with 409', async () => {
    const product = await createProduct();
    const order = await placeOrder([{ productId: product.id, quantity: 1 }]);

    const res = await setStatus(order.id, 'shipped'); // pending -> shipped skips 'paid'

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'INVALID_STATUS_TRANSITION',
      details: { from: 'pending', to: 'shipped', allowed: ['paid', 'cancelled'] },
    });
  });

  it('rejects an unknown status with 400', async () => {
    const product = await createProduct();
    const order = await placeOrder([{ productId: product.id, quantity: 1 }]);

    const res = await setStatus(order.id, 'refunded');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for an unknown order', async () => {
    const res = await setStatus(999, 'paid');

    expect(res.status).toBe(404);
  });
});

describe('cancelling an order', () => {
  it('puts the stock back', async () => {
    const a = await createProduct({ stock: 5 });
    const b = await createProduct({ stock: 5 });
    const order = await placeOrder([
      { productId: a.id, quantity: 2 },
      { productId: b.id, quantity: 3 },
    ]);
    expect(await stockOf(a.id)).toBe(3);
    expect(await stockOf(b.id)).toBe(2);

    const res = await setStatus(order.id, 'cancelled');

    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('cancelled');
    expect(await stockOf(a.id)).toBe(5);
    expect(await stockOf(b.id)).toBe(5);
  });

  it('works for paid orders too', async () => {
    const product = await createProduct({ stock: 5 });
    const order = await placeOrder([{ productId: product.id, quantity: 2 }]);
    await setStatus(order.id, 'paid');

    const res = await setStatus(order.id, 'cancelled');

    expect(res.status).toBe(200);
    expect(await stockOf(product.id)).toBe(5);
  });

  it('is not allowed once the order has shipped, and stock stays the same', async () => {
    const product = await createProduct({ stock: 5 });
    const order = await placeOrder([{ productId: product.id, quantity: 2 }]);
    await setStatus(order.id, 'paid');
    await setStatus(order.id, 'shipped');

    const res = await setStatus(order.id, 'cancelled');

    expect(res.status).toBe(409);
    expect(await stockOf(product.id)).toBe(3);
  });

  it('restores stock only once when cancelled several times at the same moment', async () => {
    const product = await createProduct({ stock: 5 });
    const order = await placeOrder([{ productId: product.id, quantity: 2 }]);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => setStatus(order.id, 'cancelled')),
    );

    const statuses = results.map((res) => res.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    expect(await stockOf(product.id)).toBe(5); // not 7, 9, ...
  });

  it('makes cancelled stock available to new orders', async () => {
    const product = await createProduct({ stock: 1 });
    const first = await placeOrder([{ productId: product.id, quantity: 1 }]);

    const blocked = await request(app)
      .post('/api/orders')
      .send({ items: [{ productId: product.id, quantity: 1 }], customer });
    expect(blocked.status).toBe(409);

    await setStatus(first.id, 'cancelled');
    await placeOrder([{ productId: product.id, quantity: 1 }]);
    expect(await stockOf(product.id)).toBe(0);
  });
});

describe('GET /api/orders', () => {
  it('lists orders newest first, with their items', async () => {
    const product = await createProduct({ name: 'Mouse' });
    const first = await placeOrder([{ productId: product.id, quantity: 1 }]);
    const second = await placeOrder([{ productId: product.id, quantity: 2 }]);

    const res = await request(app).get('/api/orders');

    expect(res.status).toBe(200);
    expect(res.body.orders.map((o) => o.id)).toEqual([second.id, first.id]);
    expect(res.body.orders[0].items).toEqual([
      expect.objectContaining({ name: 'Mouse', quantity: 2 }),
    ]);
  });

  it('returns an empty list when there are no orders', async () => {
    const res = await request(app).get('/api/orders');

    expect(res.body.orders).toEqual([]);
  });
});
