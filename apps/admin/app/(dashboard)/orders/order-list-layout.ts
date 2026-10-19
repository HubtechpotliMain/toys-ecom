/**
 * Column width budget for the orders table.
 *
 * The orders list shipped eleven intrinsically-sized columns — order number,
 * customer, email, phone, status, payment status, method, channel, total, date
 * and the select checkbox. At every desktop width the table was wider than the
 * window, so Total and Date (the two figures an operator actually scans) sat
 * off the right edge behind a horizontal scrollbar.
 *
 * Seven priority columns now divide the row under `table-layout: fixed`.
 * Nothing was dropped from the screen: email/phone fold under the customer
 * name, method under the payment badge, and channel under the order number.
 *
 * Every width is a percentage and they sum to exactly 100, which is what makes
 * horizontal scroll arithmetically impossible rather than merely unlikely — a
 * mixed px/percent budget re-overflows as soon as the sidebar is expanded on a
 * 1280px screen. `order-list-layout.test.ts` asserts both the sum and that the
 * two text columns stay readable at every width in DESKTOP_WIDTHS.
 *
 * Mirrors product-list-layout.ts, including the `xl` cutover to the card list.
 */

/**
 * Widths that must never need a horizontal scrollbar. 1600 is the narrowest the
 * table is ever asked to render at — TABLE_MIN_WIDTH sends anything narrower
 * (including 1366px and 1440px laptops) to OrderCardList.
 */
export const DESKTOP_WIDTHS = [1920, 1800, 1680, 1600] as const;

/** Sidebar + page gutters subtracted from the window to get the table's width. */
export const ADMIN_CHROME_WIDTH = 264 + 48;

/** Narrowest a truncating text column may get before it stops being readable. */
export const MIN_TEXT_COLUMN_WIDTH = 140;

/** Narrowest the trailing View button may get before its label wraps. */
export const MIN_ACTIONS_WIDTH = 56;

/**
 * Ten columns since the premium OMS redesign: select, order, customer, product
 * thumbnail, order status, payment, shipment, total, date and next action (the
 * row menu lives inside the last cell). Order, payment and shipment state stay
 * in separate columns because they answer different questions.
 *
 * Ten readable columns need about 1250px of table (cells use 8px side padding):
 * a full order id, a "Ready to ship" pill and a "Begin processing" button must
 * not be ellipsised. That is the table width at a 1600px window, so the table
 * takes over from the card list at `TABLE_MIN_WIDTH` (1600px); on narrower
 * windows — including 1366px and 1440px laptops — the same rows render as
 * cards, which carry every fact the table does. The widths are percentages
 * summing to exactly 100, which keeps horizontal overflow arithmetically
 * impossible at every width in DESKTOP_WIDTHS.
 */
export const ORDER_COLUMN_WIDTHS = {
  select: '2.2%',
  orderNumber: '13%',
  customer: '14.8%',
  items: '6.6%',
  status: '11.5%',
  payment: '13%',
  shipment: '11%',
  total: '6.9%',
  createdAt: '8%',
  actions: '13%',
} as const;

/** Window width at which the table replaces the card list (Tailwind arbitrary breakpoint). */
export const TABLE_MIN_WIDTH = 1600;

const pct = (value: string) => Number.parseFloat(value);

/** The width the table itself gets inside the admin shell at a given window width. */
export function tableWidthAt(windowWidth: number) {
  return windowWidth - ADMIN_CHROME_WIDTH;
}

/** Total of every declared column width, as a percentage. Must be exactly 100. */
export function totalWidthPercent() {
  return Object.values(ORDER_COLUMN_WIDTHS).reduce((sum, w) => sum + pct(w), 0);
}

/** Resolved pixel width of one column at a given window width. */
export function columnWidthAt(
  column: keyof typeof ORDER_COLUMN_WIDTHS,
  windowWidth: number,
) {
  return (pct(ORDER_COLUMN_WIDTHS[column]) / 100) * tableWidthAt(windowWidth);
}
