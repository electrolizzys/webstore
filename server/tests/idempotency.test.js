import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { createProduct, resetDb } from './helpers.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => db.destroy());

const customer = { name: 'Jane Doe', email: 'jane@example.com' };

const placeOrder = (items, key, body = {}) => {
  const req = request(app).post('/api/orders');
  if (key) req.set('Idempotency-Key', key);
  return req.send({ items, customer, ...body });
};

const stockOf = async (id) => (await db('products').where({ id }).first()).stock;
const orderCount = async () => Number((await db('orders').count({ n: '*' }))[0].n);

describe('Idempotency-Key on POST /api/orders', () => {
  it('returns the same order when the same request is repeated', async () => {
    const product = await createProduct({ stock: 10 });
    const items = [{ productId: product.id, quantity: 2 }];

    const first = await placeOrder(items, 'key-12345678');
    const second = await placeOrder(items, 'key-12345678');

    expect(first.status).toBe(201);
    expect(second.status).toBe(200);
    expect(second.body.order.id).toBe(first.body.order.id);
    expect(await orderCount()).toBe(1);
    expect(await stockOf(product.id)).toBe(8);
  });

  it('creates separate orders for different keys', async () => {
    const product = await createProduct({ stock: 10 });
    const items = [{ productId: product.id, quantity: 1 }];

    await placeOrder(items, 'key-aaaaaaaa');
    await placeOrder(items, 'key-bbbbbbbb');

    expect(await orderCount()).toBe(2);
  });

  it('creates separate orders when no key is sent', async () => {
    const product = await createProduct({ stock: 10 });
    const items = [{ productId: product.id, quantity: 1 }];

    await placeOrder(items);
    await placeOrder(items);

    expect(await orderCount()).toBe(2);
  });

  it('rejects the same key with a different cart with 422', async () => {
    const product = await createProduct({ stock: 10 });

    await placeOrder([{ productId: product.id, quantity: 1 }], 'key-12345678');
    const res = await placeOrder([{ productId: product.id, quantity: 5 }], 'key-12345678');

    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await stockOf(product.id)).toBe(9);
  });

  it('treats the same cart written differently as the same request', async () => {
    const a = await createProduct();
    const b = await createProduct();

    const first = await placeOrder(
      [
        { productId: a.id, quantity: 1 },
        { productId: b.id, quantity: 1 },
        { productId: a.id, quantity: 1 },
      ],
      'key-12345678',
    );
    const second = await placeOrder(
      [
        { productId: b.id, quantity: 1 },
        { productId: a.id, quantity: 2 },
      ],
      'key-12345678',
      { customer: { name: ' Jane Doe ', email: 'JANE@example.com' } },
    );

    expect(second.status).toBe(200);
    expect(second.body.order.id).toBe(first.body.order.id);
  });

  it('lets a key be used again after its request failed', async () => {
    const product = await createProduct({ stock: 1 });

    const failed = await placeOrder([{ productId: product.id, quantity: 2 }], 'key-12345678');
    expect(failed.status).toBe(409);

    const retried = await placeOrder([{ productId: product.id, quantity: 1 }], 'key-12345678');
    expect(retried.status).toBe(201);
  });

  it('creates only one order when duplicates arrive at the same moment', async () => {
    const product = await createProduct({ stock: 1 });
    const items = [{ productId: product.id, quantity: 1 }];

    const results = await Promise.all(
      Array.from({ length: 5 }, () => placeOrder(items, 'key-12345678')),
    );

    const ids = new Set(results.map((res) => res.body.order?.id));
    expect(results.every((res) => res.status === 200 || res.status === 201)).toBe(true);
    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(ids.size).toBe(1);
    expect(await orderCount()).toBe(1);
    expect(await stockOf(product.id)).toBe(0);
  });

  it.each([
    ['too short', 'abc'],
    ['with spaces', 'not a valid key'],
  ])('rejects a key that is %s with 400', async (_label, key) => {
    const product = await createProduct();

    const res = await placeOrder([{ productId: product.id, quantity: 1 }], key);

    expect(res.status).toBe(400);
  });
});
