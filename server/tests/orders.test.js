import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { SHIPPING_CENTS } from '../src/services/pricing.js';
import { createProduct, resetDb } from './helpers.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => db.destroy());

const customer = { name: 'Jane Doe', email: 'jane@example.com' };

const placeOrder = (items, overrides = {}) =>
  request(app)
    .post('/api/orders')
    .send({ items, customer, ...overrides });

const stockOf = async (id) => (await db('products').where({ id }).first()).stock;
const countRows = async (table) => Number((await db(table).count({ n: '*' }))[0].n);

describe('POST /api/orders', () => {
  it('creates an order, saves its items and reduces stock', async () => {
    // Subtotal 61.97 stays below the free-shipping threshold, so shipping applies.
    const mouse = await createProduct({ price_cents: 2599, stock: 5 });
    const cable = await createProduct({ price_cents: 999, stock: 10 });

    const res = await placeOrder([
      { productId: mouse.id, quantity: 2 },
      { productId: cable.id, quantity: 1 },
    ]);

    expect(res.status).toBe(201);
    const subtotal = 2 * 2599 + 999;
    expect(res.body.order).toMatchObject({
      status: 'pending',
      customerName: 'Jane Doe',
      customerEmail: 'jane@example.com',
      subtotalCents: subtotal,
      shippingCents: SHIPPING_CENTS,
      totalCents: subtotal + SHIPPING_CENTS,
    });
    expect(res.body.order.items).toEqual([
      expect.objectContaining({ productId: mouse.id, quantity: 2, unitPriceCents: 2599, lineTotalCents: 5198 }),
      expect.objectContaining({ productId: cable.id, quantity: 1, unitPriceCents: 999, lineTotalCents: 999 }),
    ]);

    expect(await stockOf(mouse.id)).toBe(3);
    expect(await stockOf(cable.id)).toBe(9);
    expect(await countRows('order_items')).toBe(2);
  });

  it('ignores prices sent by the client', async () => {
    const product = await createProduct({ price_cents: 5000 });

    const res = await placeOrder([{ productId: product.id, quantity: 1, priceCents: 1 }], {
      totalCents: 1,
    });

    expect(res.status).toBe(201);
    expect(res.body.order.subtotalCents).toBe(5000);
  });

  it('keeps the purchase price even if the product price changes later', async () => {
    const product = await createProduct({ price_cents: 1000 });
    const res = await placeOrder([{ productId: product.id, quantity: 1 }]);

    await db('products').where({ id: product.id }).update({ price_cents: 9999 });

    const order = await request(app).get(`/api/orders/${res.body.order.id}`);
    expect(order.body.order.items[0].unitPriceCents).toBe(1000);
  });

  it('rejects an order larger than the available stock with 409', async () => {
    const product = await createProduct({ stock: 2 });

    const res = await placeOrder([{ productId: product.id, quantity: 3 }]);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'INSUFFICIENT_STOCK',
      details: { productId: product.id, requested: 3, available: 2 },
    });
    expect(await stockOf(product.id)).toBe(2);
    expect(await countRows('orders')).toBe(0);
  });

  it('rolls back everything when one item of the order is out of stock', async () => {
    const available = await createProduct({ stock: 10 });
    const scarce = await createProduct({ stock: 1 });

    const res = await placeOrder([
      { productId: available.id, quantity: 5 },
      { productId: scarce.id, quantity: 2 },
    ]);

    expect(res.status).toBe(409);
    // The first product's stock was reduced inside the transaction, then rolled back.
    expect(await stockOf(available.id)).toBe(10);
    expect(await stockOf(scarce.id)).toBe(1);
    expect(await countRows('orders')).toBe(0);
    expect(await countRows('order_items')).toBe(0);
  });

  it('checks stock against the merged quantity of duplicate lines', async () => {
    const product = await createProduct({ stock: 3 });

    const res = await placeOrder([
      { productId: product.id, quantity: 2 },
      { productId: product.id, quantity: 2 },
    ]);

    expect(res.status).toBe(409);
    expect(await stockOf(product.id)).toBe(3);
  });

  it('returns 404 for an unknown product and saves nothing', async () => {
    const product = await createProduct({ stock: 5 });

    const res = await placeOrder([
      { productId: product.id, quantity: 1 },
      { productId: 999, quantity: 1 },
    ]);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(await stockOf(product.id)).toBe(5);
    expect(await countRows('orders')).toBe(0);
  });

  it.each([
    ['a missing customer', { customer: undefined }],
    ['an empty name', { customer: { name: '  ', email: 'jane@example.com' } }],
    ['an invalid email', { customer: { name: 'Jane', email: 'not-an-email' } }],
  ])('rejects %s with 400', async (_label, overrides) => {
    const product = await createProduct();

    const res = await placeOrder([{ productId: product.id, quantity: 1 }], overrides);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects an empty cart with 400', async () => {
    const res = await placeOrder([]);

    expect(res.status).toBe(400);
  });
});

describe('concurrent checkouts', () => {
  it('never sells more units than are in stock', async () => {
    const product = await createProduct({ stock: 3 });

    // 10 customers try to buy 1 unit at the same moment.
    const results = await Promise.all(
      Array.from({ length: 10 }, () => placeOrder([{ productId: product.id, quantity: 1 }])),
    );

    const statuses = results.map((res) => res.status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(3);
    expect(statuses.filter((s) => s === 409)).toHaveLength(7);
    expect(await stockOf(product.id)).toBe(0);
    expect(await countRows('orders')).toBe(3);
  });

  it('does not deadlock when orders lock the same products in different order', async () => {
    const a = await createProduct({ stock: 100 });
    const b = await createProduct({ stock: 100 });

    // Half the orders list A then B, half list B then A.
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        placeOrder(
          i % 2 === 0
            ? [{ productId: a.id, quantity: 1 }, { productId: b.id, quantity: 1 }]
            : [{ productId: b.id, quantity: 1 }, { productId: a.id, quantity: 1 }],
        ),
      ),
    );

    expect(results.every((res) => res.status === 201)).toBe(true);
    expect(await stockOf(a.id)).toBe(90);
    expect(await stockOf(b.id)).toBe(90);
  });
});

describe('GET /api/orders/:id', () => {
  it('returns the order with its items', async () => {
    const product = await createProduct({ name: 'Webcam', price_cents: 5499 });
    const created = await placeOrder([{ productId: product.id, quantity: 2 }]);

    const res = await request(app).get(`/api/orders/${created.body.order.id}`);

    expect(res.status).toBe(200);
    expect(res.body.order.items).toEqual([
      expect.objectContaining({ name: 'Webcam', quantity: 2, lineTotalCents: 10998 }),
    ]);
  });

  it('returns 404 for an unknown order', async () => {
    const res = await request(app).get('/api/orders/999');

    expect(res.status).toBe(404);
  });
});
