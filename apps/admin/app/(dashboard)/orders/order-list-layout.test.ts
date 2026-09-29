import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  DESKTOP_WIDTHS,
  MIN_ACTIONS_WIDTH,
  MIN_TEXT_COLUMN_WIDTH,
  ORDER_COLUMN_WIDTHS,
  columnWidthAt,
  tableWidthAt,
  totalWidthPercent,
} from './order-list-layout';

/**
 * The orders list must never force an administrator to scroll sideways to read
 * an order's total, date or View button — the exact complaint against the
 * eleven-column version. Under `table-layout: fixed` that is arithmetic, so it
 * is asserted here rather than left to a screenshot.
 */
describe('orders table column budget', () => {
  it('declares widths summing to exactly 100%', () => {
    assert.equal(
      totalWidthPercent(),
      100,
      `column widths sum to ${totalWidthPercent()}% — anything over 100 overflows the container`,
    );
  });

  it('declares every width as a percentage', () => {
    for (const [name, width] of Object.entries(ORDER_COLUMN_WIDTHS)) {
      assert.ok(
        width.endsWith('%'),
        `${name} is "${width}" — a px width re-introduces overflow once the sidebar expands`,
      );
    }
  });

  for (const width of DESKTOP_WIDTHS) {
    it(`keeps Order and Customer readable at ${width}px`, () => {
      for (const column of ['orderNumber', 'customer'] as const) {
        const resolved = columnWidthAt(column, width);
        assert.ok(
          resolved >= MIN_TEXT_COLUMN_WIDTH,
          `${column} would be ${Math.round(resolved)}px of ${Math.round(tableWidthAt(width))}px available at ${width}px`,
        );
      }
    });

    it(`keeps the View button unwrapped at ${width}px`, () => {
      const resolved = columnWidthAt('actions', width);
      assert.ok(
        resolved >= MIN_ACTIONS_WIDTH,
        `Actions would be ${Math.round(resolved)}px at ${width}px`,
      );
    });
  }

  it('gives Customer the largest share — it is what an operator scans', () => {
    const widths = Object.entries(ORDER_COLUMN_WIDTHS).map(
      ([name, w]) => [name, Number.parseFloat(w)] as const,
    );
    const widest = widths.reduce((a, b) => (b[1] > a[1] ? b : a));
    assert.equal(widest[0], 'customer');
  });
});
