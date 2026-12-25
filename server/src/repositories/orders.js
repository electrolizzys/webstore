import { db } from '../db.js';

function toOrderDto(row, items) {
  return {
    id: row.id,
    status: row.status,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    subtotalCents: row.subtotal_cents,
    shippingCents: row.shipping_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at,
    items: items.map((item) => ({
      productId: item.product_id,
      name: item.name,
      quantity: item.quantity,
      unitPriceCents: item.unit_price_cents,
      lineTotalCents: item.line_total_cents,
    })),
  };
}

export async function insertOrder(order, conn = db) {
  const [row] = await conn('orders')
    .insert({
      customer_name: order.customerName,
      customer_email: order.customerEmail,
      subtotal_cents: order.subtotalCents,
      shipping_cents: order.shippingCents,
      total_cents: order.totalCents,
    })
    .returning('id');
  return row.id;
}

export async function insertOrderItems(orderId, items, conn = db) {
  await conn('order_items').insert(
    items.map((item) => ({
      order_id: orderId,
      product_id: item.productId,
      quantity: item.quantity,
      unit_price_cents: item.unitPriceCents,
      line_total_cents: item.lineTotalCents,
    })),
  );
}

/** Loads an order together with its items (and product names). */
export async function findOrderById(id, conn = db) {
  const order = await conn('orders').where({ id }).first();
  if (!order) return null;

  const items = await conn('order_items')
    .join('products', 'products.id', 'order_items.product_id')
    .where('order_items.order_id', id)
    .select('order_items.*', 'products.name')
    .orderBy('order_items.id');

  return toOrderDto(order, items);
}
