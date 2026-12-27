import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from '../api.js';
import { useCart } from '../cart/CartContext.jsx';
import { formatPrice } from '../money.js';

function orderErrorMessage(err, items) {
  if (err.code === 'INSUFFICIENT_STOCK') {
    const name = items.find((item) => item.productId === err.details.productId)?.name;
    return `Only ${err.details.available} of "${name}" left. Please update your cart.`;
  }
  return err.message;
}

function newIdempotencyKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function CartPage() {
  const { items, setQuantity, remove, clear } = useCart();
  const navigate = useNavigate();
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState(null);
  const [customer, setCustomer] = useState({ name: '', email: '' });
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const idempotencyKey = useRef(null);

  useEffect(() => {
    idempotencyKey.current = null;
  }, [items, customer]);

  useEffect(() => {
    if (items.length === 0) return;
    let cancelled = false;
    api
      .quote(items)
      .then((result) => {
        if (cancelled) return;
        setQuote(result);
        setQuoteError(null);
      })
      .catch((err) => !cancelled && setQuoteError(err.message));
    return () => {
      cancelled = true;
    };
  }, [items, refreshKey]);

  if (items.length === 0) return <p>Your cart is empty.</p>;

  const lineFor = (productId) => quote?.items.find((line) => line.productId === productId);

  async function placeOrder(event) {
    event.preventDefault();
    setSubmitting(true);
    setOrderError(null);
    try {
      idempotencyKey.current ??= newIdempotencyKey();
      const order = await api.createOrder(items, customer, idempotencyKey.current);
      clear();
      navigate(`/orders/${order.id}`);
    } catch (err) {
      setOrderError(orderErrorMessage(err, items));
      setRefreshKey((key) => key + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <h1>Cart</h1>
      {quoteError && <p className="error">{quoteError}</p>}
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Price</th>
            <th>Quantity</th>
            <th>Total</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const line = lineFor(item.productId);
            return (
              <tr key={item.productId}>
                <td>
                  {item.name}
                  {line && !line.inStock && (
                    <div className="error">Only {line.availableStock} in stock</div>
                  )}
                </td>
                <td>{line ? formatPrice(line.unitPriceCents) : '…'}</td>
                <td>
                  <button
                    aria-label={`Decrease ${item.name}`}
                    onClick={() => setQuantity(item.productId, item.quantity - 1)}
                  >
                    −
                  </button>{' '}
                  {item.quantity}{' '}
                  <button
                    aria-label={`Increase ${item.name}`}
                    onClick={() => setQuantity(item.productId, item.quantity + 1)}
                    disabled={line && item.quantity >= line.availableStock}
                  >
                    +
                  </button>
                </td>
                <td>{line ? formatPrice(line.lineTotalCents) : '…'}</td>
                <td>
                  <button onClick={() => remove(item.productId)}>Remove</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {quote && (
        <dl className="totals">
          <dt>Subtotal</dt>
          <dd>{formatPrice(quote.subtotalCents)}</dd>
          <dt>Shipping</dt>
          <dd>{quote.shippingCents === 0 ? 'Free' : formatPrice(quote.shippingCents)}</dd>
          <dt>Total</dt>
          <dd>
            <strong>{formatPrice(quote.totalCents)}</strong>
          </dd>
        </dl>
      )}

      <h2>Checkout</h2>
      <form onSubmit={placeOrder}>
        <label>
          Name
          <input
            required
            value={customer.name}
            onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
          />
        </label>
        <label>
          Email
          <input
            required
            type="email"
            value={customer.email}
            onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
          />
        </label>
        {orderError && <p className="error">{orderError}</p>}
        <button type="submit" disabled={!quote?.canCheckout || submitting}>
          {submitting ? 'Placing order…' : 'Place order'}
        </button>
      </form>
    </>
  );
}
