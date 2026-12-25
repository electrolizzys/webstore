import { db } from '../db.js';
import { HttpError } from '../errors.js';
import { findProductsByIds } from '../repositories/products.js';
import { calculateTotals, mergeCartItems } from './pricing.js';

/**
 * Prices a cart using current database prices and reports stock problems.
 * The client only says WHAT it wants and HOW MANY; the server decides the price.
 */
export async function buildQuote(cartItems, conn = db) {
  const items = mergeCartItems(cartItems);
  const products = await findProductsByIds(
    items.map((item) => item.productId),
    conn,
  );
  const productsById = new Map(products.map((product) => [product.id, product]));

  const missingIds = items
    .map((item) => item.productId)
    .filter((id) => !productsById.has(id));
  if (missingIds.length > 0) {
    throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'Some products do not exist', {
      productIds: missingIds,
    });
  }

  const lines = items.map(({ productId, quantity }) => {
    const product = productsById.get(productId);
    return {
      productId,
      name: product.name,
      unitPriceCents: product.priceCents,
      quantity,
      availableStock: product.stock,
      inStock: quantity <= product.stock,
    };
  });

  const totals = calculateTotals(lines);
  return {
    ...totals,
    canCheckout: totals.items.every((item) => item.inStock),
  };
}
