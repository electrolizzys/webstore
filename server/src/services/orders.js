import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { findProductsByIds } from '../repositories/products.js';
import { findOrderById, insertOrder, insertOrderItems } from '../repositories/orders.js';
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

  // Nothing updated: either the product doesn't exist, or there isn't enough stock.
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

/**
 * Places an order. Everything runs in one transaction: if any step fails
 * (e.g. one product is out of stock), all changes are rolled back.
 */
export async function createOrder({ items, customer }) {
  const orderId = await db.transaction(async (trx) => {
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
      },
      trx,
    );
    await insertOrderItems(id, totals.items, trx);
    return id;
  });

  return findOrderById(orderId);
}
