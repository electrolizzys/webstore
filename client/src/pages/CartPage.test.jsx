import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../api.js';
import { CartProvider } from '../cart/CartContext.jsx';
import { CartPage } from './CartPage.jsx';

vi.mock('../api.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, api: { quote: vi.fn(), createOrder: vi.fn() } };
});

function renderCart(items) {
  localStorage.setItem('webstore-cart', JSON.stringify({ items }));
  return render(
    <MemoryRouter initialEntries={['/cart']}>
      <CartProvider>
        <Routes>
          <Route path="/cart" element={<CartPage />} />
          <Route path="/orders/:id" element={<p>Order page</p>} />
        </Routes>
      </CartProvider>
    </MemoryRouter>,
  );
}

const quoteFor = (overrides = {}) => ({
  items: [
    {
      productId: 1,
      name: 'Mouse',
      quantity: 2,
      unitPriceCents: 1000,
      lineTotalCents: 2000,
      availableStock: 5,
      inStock: true,
    },
  ],
  subtotalCents: 2000,
  shippingCents: 500,
  totalCents: 2500,
  canCheckout: true,
  ...overrides,
});

beforeEach(() => vi.resetAllMocks());

describe('CartPage', () => {
  it('shows an empty message when the cart is empty', () => {
    renderCart([]);
    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument();
  });

  it('shows the totals calculated by the server', async () => {
    api.quote.mockResolvedValue(quoteFor());
    renderCart([{ productId: 1, name: 'Mouse', quantity: 2 }]);

    expect(await screen.findByText('$25.00')).toBeInTheDocument();
    expect(screen.getByText('$5.00')).toBeInTheDocument();
  });

  it('disables checkout when an item exceeds the stock', async () => {
    api.quote.mockResolvedValue(
      quoteFor({
        canCheckout: false,
        items: [{ ...quoteFor().items[0], quantity: 7, inStock: false }],
      }),
    );
    renderCart([{ productId: 1, name: 'Mouse', quantity: 7 }]);

    expect(await screen.findByText('Only 5 in stock')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Place order' })).toBeDisabled();
  });

  it('places the order and goes to the order page', async () => {
    api.quote.mockResolvedValue(quoteFor());
    api.createOrder.mockResolvedValue({ id: 42 });
    renderCart([{ productId: 1, name: 'Mouse', quantity: 2 }]);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    expect(api.createOrder).toHaveBeenCalledWith(
      [{ productId: 1, name: 'Mouse', quantity: 2 }],
      { name: 'Jane', email: 'jane@example.com' },
      expect.stringMatching(/^[0-9a-f-]{36}$/),
    );
    expect(await screen.findByText('Order page')).toBeInTheDocument();
  });

  it('retries a failed order with the same idempotency key', async () => {
    api.quote.mockResolvedValue(quoteFor());
    api.createOrder
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ id: 42 });
    renderCart([{ productId: 1, name: 'Mouse', quantity: 2 }]);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText('Failed to fetch');
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    const [firstKey, secondKey] = api.createOrder.mock.calls.map((call) => call[2]);
    expect(secondKey).toBe(firstKey);
  });

  it('uses a new idempotency key when the order details change', async () => {
    api.quote.mockResolvedValue(quoteFor());
    api.createOrder.mockRejectedValue(new TypeError('Failed to fetch'));
    renderCart([{ productId: 1, name: 'Mouse', quantity: 2 }]);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Place order' }));
    await screen.findByText('Failed to fetch');
    await user.type(screen.getByLabelText('Name'), ' Doe');
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    const [firstKey, secondKey] = api.createOrder.mock.calls.map((call) => call[2]);
    expect(secondKey).not.toBe(firstKey);
  });

  it('shows a clear message when stock ran out during checkout', async () => {
    api.quote.mockResolvedValue(quoteFor());
    api.createOrder.mockRejectedValue(
      new ApiError(409, {
        code: 'INSUFFICIENT_STOCK',
        message: 'Not enough stock',
        details: { productId: 1, requested: 2, available: 1 },
      }),
    );
    renderCart([{ productId: 1, name: 'Mouse', quantity: 2 }]);
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Name'), 'Jane');
    await user.type(screen.getByLabelText('Email'), 'jane@example.com');
    await user.click(screen.getByRole('button', { name: 'Place order' }));

    expect(
      await screen.findByText('Only 1 of "Mouse" left. Please update your cart.'),
    ).toBeInTheDocument();
  });
});
