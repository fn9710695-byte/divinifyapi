/**
 * The booking state machine. Only the booking module may change a booking's
 * status, and only along these edges.
 */

export const BOOKING_STATUSES = [
  'AWAITING_PAYMENT',
  'PAID',
  'CONFIRMED',
  'EN_ROUTE',
  'IN_PROGRESS',
  'COMPLETED',
  'SETTLED',
  'CANCELLED_BY_CUSTOMER',
  'CANCELLED_BY_SCHOLAR',
  'NO_SHOW',
  'DISPUTED',
  'REFUNDED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const BOOKING_ACTIONS = [
  'PAYMENT_CAPTURED',
  'SCHOLAR_ACCEPT',
  'SCHOLAR_DECLINE',
  'SCHOLAR_EN_ROUTE',
  'START',
  'COMPLETE',
  'SETTLE',
  'CUSTOMER_CANCEL',
  'SCHOLAR_CANCEL',
  'MARK_NO_SHOW',
  'RAISE_DISPUTE',
  'REFUND',
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

const TRANSITIONS: Record<BookingStatus, Partial<Record<BookingAction, BookingStatus>>> = {
  AWAITING_PAYMENT: {
    PAYMENT_CAPTURED: 'PAID',
    CUSTOMER_CANCEL: 'CANCELLED_BY_CUSTOMER',
  },
  PAID: {
    SCHOLAR_ACCEPT: 'CONFIRMED',
    // A decline sends the booking back for re-matching; if nobody accepts it is refunded.
    SCHOLAR_DECLINE: 'PAID',
    CUSTOMER_CANCEL: 'CANCELLED_BY_CUSTOMER',
    REFUND: 'REFUNDED',
  },
  CONFIRMED: {
    SCHOLAR_EN_ROUTE: 'EN_ROUTE',
    START: 'IN_PROGRESS',
    CUSTOMER_CANCEL: 'CANCELLED_BY_CUSTOMER',
    SCHOLAR_CANCEL: 'CANCELLED_BY_SCHOLAR',
    MARK_NO_SHOW: 'NO_SHOW',
  },
  EN_ROUTE: {
    START: 'IN_PROGRESS',
    MARK_NO_SHOW: 'NO_SHOW',
    SCHOLAR_CANCEL: 'CANCELLED_BY_SCHOLAR',
  },
  IN_PROGRESS: {
    COMPLETE: 'COMPLETED',
    RAISE_DISPUTE: 'DISPUTED',
  },
  COMPLETED: {
    SETTLE: 'SETTLED',
    RAISE_DISPUTE: 'DISPUTED',
  },
  DISPUTED: {
    SETTLE: 'SETTLED',
    REFUND: 'REFUNDED',
  },
  CANCELLED_BY_CUSTOMER: { REFUND: 'REFUNDED' },
  CANCELLED_BY_SCHOLAR: { REFUND: 'REFUNDED' },
  NO_SHOW: { REFUND: 'REFUNDED' },
  SETTLED: {},
  REFUNDED: {},
};

export class InvalidBookingTransition extends Error {
  constructor(
    public readonly from: BookingStatus,
    public readonly action: BookingAction,
  ) {
    super(`Cannot apply ${action} to a booking that is ${from}`);
  }
}

export function nextBookingStatus(from: BookingStatus, action: BookingAction): BookingStatus {
  const to = TRANSITIONS[from][action];
  if (!to) throw new InvalidBookingTransition(from, action);
  return to;
}

export function allowedBookingActions(from: BookingStatus): BookingAction[] {
  return Object.keys(TRANSITIONS[from]) as BookingAction[];
}

export function isTerminalBookingStatus(status: BookingStatus): boolean {
  return allowedBookingActions(status).length === 0;
}

/** States in which the customer's money is still held by the platform. */
export const MONEY_HELD_STATUSES: readonly BookingStatus[] = [
  'PAID',
  'CONFIRMED',
  'EN_ROUTE',
  'IN_PROGRESS',
  'COMPLETED',
  'DISPUTED',
];
