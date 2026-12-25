import { describe, expect, it } from 'vitest';
import {
  FREE_SHIPPING_THRESHOLD_CENTS,
  SHIPPING_CENTS,
  calculateShipping,
  calculateTotals,
  mergeCartItems,
} from '../src/services/pricing.js';

describe('mergeCartItems', () => {
  it('combines quantities of the same product', () => {
    const merged = mergeCartItems([
      { productId: 1, quantity: 2 },
      { productId: 2, quantity: 1 },
      { productId: 1, quantity: 3 },
    ]);

    expect(merged).toEqual([
      { productId: 1, quantity: 5 },
      { productId: 2, quantity: 1 },
    ]);
  });
});

describe('calculateShipping', () => {
  it('charges flat shipping below the threshold', () => {
    expect(calculateShipping(FREE_SHIPPING_THRESHOLD_CENTS - 1)).toBe(SHIPPING_CENTS);
  });

  it('is free at or above the threshold', () => {
    expect(calculateShipping(FREE_SHIPPING_THRESHOLD_CENTS)).toBe(0);
  });

  it('is zero for an empty subtotal', () => {
    expect(calculateShipping(0)).toBe(0);
  });
});

describe('calculateTotals', () => {
  it('calculates line totals, subtotal, shipping and total in cents', () => {
    const totals = calculateTotals([
      { productId: 1, unitPriceCents: 1999, quantity: 2 },
      { productId: 2, unitPriceCents: 350, quantity: 3 },
    ]);

    expect(totals.items.map((item) => item.lineTotalCents)).toEqual([3998, 1050]);
    expect(totals.subtotalCents).toBe(5048);
    expect(totals.shippingCents).toBe(SHIPPING_CENTS);
    expect(totals.totalCents).toBe(5048 + SHIPPING_CENTS);
  });

  it('avoids floating point errors', () => {
    // 0.10 + 0.20 in floats is 0.30000000000000004; in cents it is exact.
    const totals = calculateTotals([
      { productId: 1, unitPriceCents: 10, quantity: 1 },
      { productId: 2, unitPriceCents: 20, quantity: 1 },
    ]);
    expect(totals.subtotalCents).toBe(30);
  });

  it('gives free shipping for large orders', () => {
    const totals = calculateTotals([{ productId: 1, unitPriceCents: 12999, quantity: 1 }]);
    expect(totals.shippingCents).toBe(0);
    expect(totals.totalCents).toBe(12999);
  });
});
