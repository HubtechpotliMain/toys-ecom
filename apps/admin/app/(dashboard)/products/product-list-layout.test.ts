import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
  DESKTOP_WIDTHS,
  MIN_FLEX_COLUMN_WIDTH,
  PRODUCT_COLUMN_WIDTHS,
  fitsWithoutHorizontalScroll,
  tableWidthAt,
} from './product-list-layout';

/**
 * The products table must never force an administrator to scroll sideways to
 * reach Edit / View / Delete. With `table-layout: fixed` that is arithmetic, so
 * it is checked here rather than left to a screenshot.
 */
describe('products table column budget', () => {
  for (const width of DESKTOP_WIDTHS) {
    it(`fits at ${width}px with a readable Product column`, () => {
      const { fits, nameWidth, available } = fitsWithoutHorizontalScroll(width);
      assert.equal(
        fits,
        true,
        `columns overflow at ${width}px: Product would be ${Math.round(nameWidth)}px of ${Math.round(available)}px available`,
      );
    });
  }

  it('leaves the Product column the largest share at every desktop width', () => {
    // Product name is what an operator scans for; nothing else may out-grow it.
    for (const width of DESKTOP_WIDTHS) {
      const { nameWidth, available } = fitsWithoutHorizontalScroll(width);
      const widest = Math.max(196, 0.16 * available);
      assert.ok(
        nameWidth > widest,
        `Product (${Math.round(nameWidth)}px) is not the widest column at ${width}px`,
      );
    }
  });

  it('keeps Actions wide enough for the lifecycle button plus the two icon buttons', () => {
    // "Continue editing" (~110px) + edit (32) + delete (32) + gaps (~8) + cell
    // padding (32). Anything under this clips a control.
    assert.ok(Number.parseFloat(PRODUCT_COLUMN_WIDTHS.actions) >= 190);
  });

  it('keeps Status wide enough for the longest badge label', () => {
    // "Pending approval" is the longest; the badge is nowrap, so a narrower
    // column would spill it out of the fixed-width cell.
    assert.ok(Number.parseFloat(PRODUCT_COLUMN_WIDTHS.status) >= 160);
  });

  it('gives exactly one column the flexible remainder', () => {
    const flexible = Object.values(PRODUCT_COLUMN_WIDTHS).filter((w) => w === null);
    assert.equal(flexible.length, 1);
  });

  it('subtracts the admin sidebar and gutters from the window width', () => {
    assert.equal(tableWidthAt(1280), 1280 - 304);
  });

  it('reports a failure when the budget is genuinely over', () => {
    // A 400px window cannot fit this table — the helper must say so rather than
    // quietly returning fits: true.
    const { fits, nameWidth } = fitsWithoutHorizontalScroll(400);
    assert.equal(fits, false);
    assert.ok(nameWidth < MIN_FLEX_COLUMN_WIDTH);
  });
});
