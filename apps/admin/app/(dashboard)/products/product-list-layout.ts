/**
 * Column width budget for the products table.
 *
 * The table uses `table-layout: fixed`, so these widths — not the cell contents
 * — decide how the row is divided. That is the whole point: with intrinsic
 * sizing, one long product name or brand pushed the trailing columns past the
 * right edge and an administrator had to scroll sideways to reach Edit / View /
 * Delete.
 *
 * Price, Quality, Status and Actions hold controls with a fixed intrinsic size,
 * so they are pinned in px and never squeezed. Product and Brand absorb whatever
 * is left and truncate, with the full value kept in a `title` tooltip.
 *
 * `fitsWithoutHorizontalScroll` below is asserted by
 * `product-list-layout.test.ts` at every width in DESKTOP_WIDTHS, so adding a
 * column or widening one can no longer silently reintroduce the scrollbar.
 */

/**
 * Widths that must never need a horizontal scrollbar. 1280 is the `xl`
 * breakpoint where the table takes over from the card list, so it is the
 * narrowest width the table is ever asked to render at — below it the six
 * columns cannot all stay readable, so the cards render instead.
 */
export const DESKTOP_WIDTHS = [1920, 1600, 1440, 1366, 1280] as const;

/** Sidebar + page gutters subtracted from the window to get the table's width. */
export const ADMIN_CHROME_WIDTH = 256 + 48;

/** Narrowest a truncating text column may get before it stops being readable. */
export const MIN_FLEX_COLUMN_WIDTH = 96;

export const PRODUCT_COLUMN_WIDTHS = {
  /** Absorbs the remaining width. */
  name: null,
  brandName: '16%',
  status: '164px',
  basePrice: '104px',
  health: '124px',
  actions: '196px',
} as const;

const px = (value: string) => (value.endsWith('px') ? Number.parseFloat(value) : 0);
const pct = (value: string) => (value.endsWith('%') ? Number.parseFloat(value) / 100 : 0);

/** The width the table itself gets inside the admin shell at a given window width. */
export function tableWidthAt(windowWidth: number) {
  return windowWidth - ADMIN_CHROME_WIDTH;
}

/**
 * Whether every column fits, leaving the flexible Product column at least
 * MIN_FLEX_COLUMN_WIDTH. Returns the computed Product width so a failing test
 * can report by how much the budget is over.
 */
export function fitsWithoutHorizontalScroll(windowWidth: number) {
  const available = tableWidthAt(windowWidth);
  const fixed = (Object.values(PRODUCT_COLUMN_WIDTHS) as Array<string | null>)
    .filter((w): w is string => w !== null)
    .reduce((sum, w) => sum + px(w) + pct(w) * available, 0);
  const nameWidth = available - fixed;
  return { fits: nameWidth >= MIN_FLEX_COLUMN_WIDTH, nameWidth, available };
}
