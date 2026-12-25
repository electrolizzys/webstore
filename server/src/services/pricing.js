/**
 * Pure pricing logic: no database, no HTTP. All amounts are integer cents,
 * so there are no floating-point rounding errors (0.1 + 0.2 !== 0.3).
 */

export const SHIPPING_CENTS = 500; // flat 5.00 shipping
export const FREE_SHIPPING_THRESHOLD_CENTS = 10000; // free shipping from 100.00

/**
 * Merges duplicate products in a cart, e.g. two lines of product 1
 * (qty 2 and qty 3) become one line with qty 5.
 */
export function mergeCartItems(items) {
  const quantities = new Map();
  for (const { productId, quantity } of items) {
    quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
}

export function calculateShipping(subtotalCents) {
  if (subtotalCents === 0) return 0;
  return subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : SHIPPING_CENTS;
}

/**
 * @param {Array<{ unitPriceCents: number, quantity: number }>} lines
 *   unitPriceCents must come from the database, never from the client.
 */
export function calculateTotals(lines) {
  const items = lines.map((line) => ({
    ...line,
    lineTotalCents: line.unitPriceCents * line.quantity,
  }));
  const subtotalCents = items.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const shippingCents = calculateShipping(subtotalCents);

  return {
    items,
    subtotalCents,
    shippingCents,
    totalCents: subtotalCents + shippingCents,
  };
}
