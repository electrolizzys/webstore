export class ApiError extends Error {
  constructor(status, error) {
    super(error?.message ?? `Request failed (${status})`);
    this.status = status;
    this.code = error?.code;
    this.details = error?.details;
  }
}

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error);
  return data;
}

const toCartLines = (items) =>
  items.map(({ productId, quantity }) => ({ productId, quantity }));

export const api = {
  listProducts: () => request('/products').then((data) => data.products),

  quote: (items) =>
    request('/cart/quote', { method: 'POST', body: { items: toCartLines(items) } }).then(
      (data) => data.quote,
    ),

  createOrder: (items, customer, idempotencyKey) =>
    request('/orders', {
      method: 'POST',
      body: { items: toCartLines(items), customer },
      headers: { 'Idempotency-Key': idempotencyKey },
    }).then((data) => data.order),

  getOrder: (id) => request(`/orders/${id}`).then((data) => data.order),

  listOrders: () => request('/orders').then((data) => data.orders),

  updateOrderStatus: (id, status) =>
    request(`/orders/${id}/status`, { method: 'PATCH', body: { status } }).then(
      (data) => data.order,
    ),
};
