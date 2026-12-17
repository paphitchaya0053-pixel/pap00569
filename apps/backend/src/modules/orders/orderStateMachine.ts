import { UnprocessableEntityError } from '../../utils/errors.js';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export const ALLOWED_ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled', 'refunded'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  refunded: [],
};

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  const allowed = ALLOWED_ORDER_TRANSITIONS[from];
  if (!allowed.includes(to)) {
    throw new UnprocessableEntityError(
      'ORDER_INVALID_STATE_TRANSITION',
      `Cannot transition order from '${from}' to '${to}'`
    );
  }
}
