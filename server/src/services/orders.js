import { createHash } from 'node:crypto';
import { db } from '../db.js';
import { HttpError, notFound } from '../errors.js';
import { logger } from '../logger.js';
import { findProductsByIds } from '../repositories/products.js';
import {
  findOrderById,
  findOrderByIdempotencyKey,
  insertOrder,
  insertOrderItems,
  lockOrder,
  setOrderStatus,
} from '../repositories/orders.js';
import { allowedTransitions, canTransition } from './orderStatus.js';
import { calculateTotals, mergeCartItems } from './pricing.js';

/**
 * Atomically takes `quantity` units of a product out of stock.
 *
 * The check and the update are ONE statement: Postgres locks the row, and a
 * concurrent checkout waits, then re-checks `stock >= quantity` against the new
 * value. So two buyers can never both take the last unit.
 */
async function reserveStock(trx, productId, quantity) {
  const updatedRows = await trx('products')
    .where('id', productId)
    .andWhere('stock', '>=', quantity)
    .update({ stock: trx.raw('stock - ?', [quantity]), updated_at: trx.fn.now() });

  if (updatedRows === 1) return;

  const product = await trx('products').where('id', productId).first('stock');
  if (!product) {
    throw new HttpError(404, 'PRODUCT_NOT_FOUND', `Product ${productId} not found`, {
      productIds: [productId],
    });
  }
  throw new HttpError(409, 'INSUFFICIENT_STOCK', `Not enough stock for product ${productId}`, {
    productId,
    requested: quantity,
    available: product.stock,
  });
}

function hashOrderRequest(items, customer) {
  const cart = mergeCartItems(items).sort((a, b) => a.productId - b.productId);
  return createHash('sha256').update(JSON.stringify({ cart, customer })).digest('hex');
}


async function findReplay(idempotencyKey, requestHash, log) {
  const existing = await findOrderByIdempotencyKey(idempotencyKey);
  if (!existing) return null;

  if (existing.request_hash !== requestHash) {
    throw new HttpError(
      422,
      'IDEMPOTENCY_KEY_REUSED',
      'This Idempotency-Key was already used for a different order',
    );
  }
  log.info({ orderId: existing.id }, 'order request replayed');
  return { order: await findOrderById(existing.id), replayed: true };
}

/**
 * Places an order. Everything runs in one transaction: if any step fails
 * (e.g. one product is out of stock), all changes are rolled back.
 *
 * With an idempotencyKey, repeating the same request returns the first order
 * instead of creating a new one.
 */
export async function createOrder({ items, customer }, { idempotencyKey, log = logger } = {}) {
  const requestHash = idempotencyKey ? hashOrderRequest(items, customer) : null;

  if (idempotencyKey) {
    const replay = await findReplay(idempotencyKey, requestHash, log);
    if (replay) return replay;
  }

  let orderId;
  try {
    orderId = await placeOrder({ items, customer, idempotencyKey, requestHash });
  } catch (err) {
    // A duplicate request racing this one may have committed first: our insert then
    // hits the unique key (or our stock check fails because it took the stock).
    // Either way the transaction rolled back, so return the order it created.
    if (idempotencyKey) {
      const replay = await findReplay(idempotencyKey, requestHash, log);
      if (replay) return replay;
    }
    if (err.code === 'INSUFFICIENT_STOCK') {
      log.warn(err.details, 'order rejected: insufficient stock');
    }
    throw err;
  }

  const order = await findOrderById(orderId);
  log.info(
    { orderId, itemCount: order.items.length, totalCents: order.totalCents },
    'order created',
  );
  return { order, replayed: false };
}

function placeOrder({ items, customer, idempotencyKey, requestHash }) {
  return db.transaction(async (trx) => {
    // Always lock products in the same (id) order, so two checkouts that share
    // products can't each hold one lock and wait for the other (deadlock).
    const cart = mergeCartItems(items).sort((a, b) => a.productId - b.productId);

    for (const { productId, quantity } of cart) {
      await reserveStock(trx, productId, quantity);
    }

    // Prices are read from the database inside the transaction, never from the client.
    const products = await findProductsByIds(
      cart.map((item) => item.productId),
      trx,
    );
    const priceById = new Map(products.map((p) => [p.id, p.priceCents]));
    const totals = calculateTotals(
      cart.map(({ productId, quantity }) => ({
        productId,
        quantity,
        unitPriceCents: priceById.get(productId),
      })),
    );

    const id = await insertOrder(
      {
        customerName: customer.name,
        customerEmail: customer.email,
        subtotalCents: totals.subtotalCents,
        shippingCents: totals.shippingCents,
        totalCents: totals.totalCents,
        idempotencyKey,
        requestHash,
      },
      trx,
    );
    await insertOrderItems(id, totals.items, trx);
    return id;
  });
}

/** Puts the units of a cancelled order back into stock. */
async function restoreStock(trx, orderId) {
  // Same lock order as checkout (by product id), so the two can't deadlock.
  const items = await trx('order_items').where({ order_id: orderId }).orderBy('product_id');
  for (const item of items) {
    await trx('products')
      .where('id', item.product_id)
      .update({ stock: trx.raw('stock + ?', [item.quantity]), updated_at: trx.fn.now() });
  }
}

/**
 * Moves an order to a new status, if the lifecycle allows it.
 *
 * The order row is locked first (SELECT ... FOR UPDATE), so two simultaneous
 * requests are handled one after the other: e.g. a double "cancel" can't
 * restore the stock twice, because the second request sees 'cancelled'.
 */
export async function updateOrderStatus(orderId, status, log = logger) {
  const previousStatus = await db.transaction(async (trx) => {
    const order = await lockOrder(orderId, trx);
    if (!order) throw notFound(`Order ${orderId} not found`);

    if (!canTransition(order.status, status)) {
      throw new HttpError(
        409,
        'INVALID_STATUS_TRANSITION',
        `Cannot change order status from '${order.status}' to '${status}'`,
        { from: order.status, to: status, allowed: allowedTransitions(order.status) },
      );
    }

    if (status === 'cancelled') {
      await restoreStock(trx, orderId);
    }
    await setOrderStatus(orderId, status, trx);
    return order.status;
  });

  log.info({ orderId, from: previousStatus, to: status }, 'order status changed');
  return findOrderById(orderId);
}
