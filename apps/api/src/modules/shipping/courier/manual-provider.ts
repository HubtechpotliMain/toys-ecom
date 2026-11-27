/**
 * provider value of a hand-booked courier_shipments row. Deliberately NOT a
 * registered ShippingProvider: it must never appear in rate comparison,
 * "cheapest courier" or the tracking poller.
 */
export const MANUAL_PROVIDER = 'manual';
