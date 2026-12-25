export const MAX_QUANTITY = 100;

export const initialCart = { items: [] };

export function cartReducer(state, action) {
  switch (action.type) {
    case 'add': {
      const { product } = action;
      const existing = state.items.find((item) => item.productId === product.id);
      if (existing) {
        return cartReducer(state, {
          type: 'setQuantity',
          productId: product.id,
          quantity: existing.quantity + 1,
        });
      }
      return {
        items: [...state.items, { productId: product.id, name: product.name, quantity: 1 }],
      };
    }

    case 'setQuantity': {
      if (action.quantity <= 0) {
        return cartReducer(state, { type: 'remove', productId: action.productId });
      }
      const quantity = Math.min(action.quantity, MAX_QUANTITY);
      return {
        items: state.items.map((item) =>
          item.productId === action.productId ? { ...item, quantity } : item,
        ),
      };
    }

    case 'remove':
      return { items: state.items.filter((item) => item.productId !== action.productId) };

    case 'clear':
      return initialCart;

    default:
      throw new Error(`Unknown cart action: ${action.type}`);
  }
}
