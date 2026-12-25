import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api.js';
import { OrderDetails } from '../components/OrderDetails.jsx';
import { formatDate } from '../dates.js';

export function OrderPage() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.getOrder(id).then(setOrder).catch((err) => setError(err.message));
  }, [id]);

  async function cancelOrder() {
    setError(null);
    try {
      setOrder(await api.updateOrderStatus(order.id, 'cancelled'));
    } catch (err) {
      setError(err.message);
    }
  }

  if (!order) return error ? <p className="error">{error}</p> : <p>Loading…</p>;

  const canCancel = order.status === 'pending' || order.status === 'paid';

  return (
    <>
      <h1>Order #{order.id}</h1>
      <p>
        Thank you, {order.customerName}! Status: <strong>{order.status}</strong>
      </p>
      <p className="muted">Placed on {formatDate(order.createdAt)}</p>
      {error && <p className="error">{error}</p>}
      <OrderDetails order={order} />
      {canCancel && <button onClick={cancelOrder}>Cancel order</button>}
      <p>
        <Link to="/">Continue shopping</Link>
      </p>
    </>
  );
}
