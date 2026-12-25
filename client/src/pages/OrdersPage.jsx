import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api.js';
import { formatDate } from '../dates.js';
import { formatPrice } from '../money.js';

// Mirrors the server's rules, only to decide which buttons to show.
// The server still validates every change.
const ACTIONS = {
  pending: [
    { status: 'paid', label: 'Mark paid' },
    { status: 'cancelled', label: 'Cancel' },
  ],
  paid: [
    { status: 'shipped', label: 'Ship' },
    { status: 'cancelled', label: 'Cancel' },
  ],
};

export function OrdersPage() {
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.listOrders().then(setOrders).catch((err) => setError(err.message));
  }, []);

  async function changeStatus(orderId, status) {
    setError(null);
    try {
      const updated = await api.updateOrderStatus(orderId, status);
      setOrders((current) => current.map((o) => (o.id === updated.id ? updated : o)));
    } catch (err) {
      setError(err.message);
    }
  }

  if (!orders) return error ? <p className="error">{error}</p> : <p>Loading…</p>;

  return (
    <>
      <h1>Orders (admin)</h1>
      {error && <p className="error">{error}</p>}
      {orders.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Items</th>
              <th>Total</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>
                  <Link to={`/orders/${order.id}`}>#{order.id}</Link>
                </td>
                <td>{formatDate(order.createdAt)}</td>
                <td>{order.customerName}</td>
                <td>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                <td>{formatPrice(order.totalCents)}</td>
                <td>{order.status}</td>
                <td>
                  {(ACTIONS[order.status] ?? []).map((action) => (
                    <button key={action.status} onClick={() => changeStatus(order.id, action.status)}>
                      {action.label}
                    </button>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
