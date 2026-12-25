import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { db } from '../src/db.js';
import { SHIPPING_CENTS } from '../src/services/pricing.js';
import { createProduct, resetDb } from './helpers.js';

const app = createApp();

beforeEach(resetDb);
afterAll(() => db.destroy());

const quote = (body) => request(app).post('/api/cart/quote').send(body);

describe('POST /api/cart/quote', () => {
  it('prices the cart using database prices', async () => {
    const mouse = await createProduct({ price_cents: 4599 });
    const cable = await createProduct({ price_cents: 999 });

    const res = await quote({
      items: [
        { productId: mouse.id, quantity: 1 },
        { productId: cable.id, quantity: 2 },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.quote).toMatchObject({
      subtotalCents: 4599 + 2 * 999,
      shippingCents: SHIPPING_CENTS,
      totalCents: 4599 + 2 * 999 + SHIPPING_CENTS,
      canCheckout: true,
    });
  });

  it('ignores any price sent by the client', async () => {
    const product = await createProduct({ price_cents: 5000 });

    const res = await quote({
      items: [{ productId: product.id, quantity: 1, priceCents: 1 }],
    });

    expect(res.status).toBe(200);
    expect(res.body.quote.subtotalCents).toBe(5000);
  });

  it('merges duplicate lines of the same product', async () => {
    const product = await createProduct({ price_cents: 1000 });

    const res = await quote({
      items: [
        { productId: product.id, quantity: 1 },
        { productId: product.id, quantity: 2 },
      ],
    });

    expect(res.body.quote.items).toHaveLength(1);
    expect(res.body.quote.items[0].quantity).toBe(3);
  });

  it('flags items with insufficient stock', async () => {
    const product = await createProduct({ stock: 2 });

    const res = await quote({ items: [{ productId: product.id, quantity: 3 }] });

    expect(res.status).toBe(200);
    expect(res.body.quote.canCheckout).toBe(false);
    expect(res.body.quote.items[0]).toMatchObject({ inStock: false, availableStock: 2 });
  });

  it('returns 404 for unknown products', async () => {
    const res = await quote({ items: [{ productId: 999, quantity: 1 }] });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('PRODUCT_NOT_FOUND');
    expect(res.body.error.details.productIds).toEqual([999]);
  });

  it.each([
    ['an empty cart', { items: [] }],
    ['a missing items field', {}],
    ['a zero quantity', { items: [{ productId: 1, quantity: 0 }] }],
    ['a negative quantity', { items: [{ productId: 1, quantity: -1 }] }],
    ['a fractional quantity', { items: [{ productId: 1, quantity: 1.5 }] }],
    ['a quantity as a string', { items: [{ productId: 1, quantity: '2' }] }],
    ['a quantity over the limit', { items: [{ productId: 1, quantity: 101 }] }],
  ])('rejects %s with 400', async (_label, body) => {
    const res = await quote(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await request(app)
      .post('/api/cart/quote')
      .set('Content-Type', 'application/json')
      .send('{"items": [');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
