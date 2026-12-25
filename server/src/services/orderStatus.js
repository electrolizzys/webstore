export const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'cancelled'];

const TRANSITIONS = {
  pending: ['paid', 'cancelled'],
  paid: ['shipped', 'cancelled'],
  shipped: [],
  cancelled: [],
};

export function allowedTransitions(from) {
  return TRANSITIONS[from] ?? [];
}

export function canTransition(from, to) {
  return allowedTransitions(from).includes(to);
}
