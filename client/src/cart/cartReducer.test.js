import { describe, expect, it } from 'vitest';
import { MAX_QUANTITY, cartReducer, initialCart } from './cartReducer.js';

const mouse = { id: 1, name: 'Mouse' };
const keyboard = { id: 2, name: 'Keyboard' };

const run = (...actions) => actions.reduce(cartReducer, initialCart);

describe('cartReducer', () => {
  it('adds a new product with quantity 1', () => {
    expect(run({ type: 'add', product: mouse }).items).toEqual([
      { productId: 1, name: 'Mouse', quantity: 1 },
    ]);
  });

  it('increases the quantity when the same product is added again', () => {
    const state = run({ type: 'add', product: mouse }, { type: 'add', product: mouse });
    expect(state.items).toEqual([{ productId: 1, name: 'Mouse', quantity: 2 }]);
  });

  it('updates the quantity of one product only', () => {
    const state = run(
      { type: 'add', product: mouse },
      { type: 'add', product: keyboard },
      { type: 'setQuantity', productId: 2, quantity: 5 },
    );
    expect(state.items.map((item) => item.quantity)).toEqual([1, 5]);
  });

  it('removes the product when quantity drops to 0', () => {
    const state = run(
      { type: 'add', product: mouse },
      { type: 'setQuantity', productId: 1, quantity: 0 },
    );
    expect(state.items).toEqual([]);
  });

  it('caps the quantity at the maximum', () => {
    const state = run(
      { type: 'add', product: mouse },
      { type: 'setQuantity', productId: 1, quantity: 500 },
    );
    expect(state.items[0].quantity).toBe(MAX_QUANTITY);
  });

  it('removes a product', () => {
    const state = run(
      { type: 'add', product: mouse },
      { type: 'add', product: keyboard },
      { type: 'remove', productId: 1 },
    );
    expect(state.items.map((item) => item.productId)).toEqual([2]);
  });

  it('clears the cart', () => {
    const state = run({ type: 'add', product: mouse }, { type: 'clear' });
    expect(state).toEqual(initialCart);
  });
});
