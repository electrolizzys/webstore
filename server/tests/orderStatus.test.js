import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, canTransition } from '../src/services/orderStatus.js';

const ALLOWED = new Set([
  'pending->paid',
  'pending->cancelled',
  'paid->shipped',
  'paid->cancelled',
]);

describe('canTransition', () => {
  // Checks all 16 (from, to) pairs, so no transition is accidentally allowed.
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      const expected = ALLOWED.has(`${from}->${to}`);
      it(`${from} -> ${to} is ${expected ? 'allowed' : 'rejected'}`, () => {
        expect(canTransition(from, to)).toBe(expected);
      });
    }
  }

  it('rejects unknown statuses', () => {
    expect(canTransition('pending', 'refunded')).toBe(false);
    expect(canTransition('unknown', 'paid')).toBe(false);
  });
});
