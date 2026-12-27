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
      idempotency_key: order.idempotencyKey ?? null,
      request_hash: order.requestHash ?? null,
    })
    .returning('id');
  return row.id;
}

export function findOrderByIdempotencyKey(key, conn = db) {
  return conn('orders').where({ idempotency_key: key }).first('id', 'request_hash');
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

function findItemsForOrders(orderIds, conn) {
  return conn('order_items')
    .join('products', 'products.id', 'order_items.product_id')
    .whereIn('order_items.order_id', orderIds)
    .select('order_items.*', 'products.name')
    .orderBy('order_items.id');
}

export async function findOrderById(id, conn = db) {
  const order = await conn('orders').where({ id }).first();
  if (!order) return null;

  const items = await findItemsForOrders([id], conn);
  return toOrderDto(order, items);
}

export async function listOrders({ limit = 50 } = {}, conn = db) {
  const orders = await conn('orders').orderBy('id', 'desc').limit(limit);
  if (orders.length === 0) return [];

  const items = await findItemsForOrders(
    orders.map((order) => order.id),
    conn,
  );
  return orders.map((order) =>
    toOrderDto(
      order,
      items.filter((item) => item.order_id === order.id),
    ),
  );
}

export function lockOrder(id, trx) {
  return trx('orders').where({ id }).forUpdate().first();
}

export async function setOrderStatus(id, status, conn = db) {
  await conn('orders').where({ id }).update({ status, updated_at: conn.fn.now() });
}
