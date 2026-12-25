import { formatPrice } from '../money.js';

export function OrderDetails({ order }) {
  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Price</th>
            <th>Quantity</th>
            <th>Total</th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => (
            <tr key={item.productId}>
              <td>{item.name}</td>
              <td>{formatPrice(item.unitPriceCents)}</td>
              <td>{item.quantity}</td>
              <td>{formatPrice(item.lineTotalCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="totals">
        <dt>Subtotal</dt>
        <dd>{formatPrice(order.subtotalCents)}</dd>
        <dt>Shipping</dt>
        <dd>{order.shippingCents === 0 ? 'Free' : formatPrice(order.shippingCents)}</dd>
        <dt>Total</dt>
        <dd>
          <strong>{formatPrice(order.totalCents)}</strong>
        </dd>
      </dl>
    </>
  );
}
