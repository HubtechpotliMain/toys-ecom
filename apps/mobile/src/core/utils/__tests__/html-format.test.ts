import { htmlToPlainBlocks, htmlToPlainText } from '../html';
import { formatAgeRange } from '../age';
import { relativeTime, statusLabel, titleCase, truncate } from '../format';

describe('htmlToPlainBlocks', () => {
  it('keeps headings and paragraphs, decodes entities and drops markup without evaluating it', () => {
    const html = '<h2>Safety &amp; care</h2><p>Wipe with a <b>damp</b> cloth.<br>Air dry.</p><script>alert(1)</script><ul><li>Age 3&#43;</li></ul>';
    const blocks = htmlToPlainBlocks(html);
    expect(blocks).toEqual([
      { text: 'Safety & care', heading: true },
      { text: 'Wipe with a damp cloth. Air dry.', heading: false },
      { text: '• Age 3&#43;', heading: false },
    ]);
    expect(JSON.stringify(blocks)).not.toMatch(/script|alert/);
  });

  it('falls back to paragraph splitting for markup-free text', () => {
    expect(htmlToPlainBlocks('First line\n\nSecond &nbsp; line')).toEqual([
      { text: 'First line', heading: false },
      { text: 'Second line', heading: false },
    ]);
    expect(htmlToPlainBlocks(null)).toEqual([]);
  });

  it('htmlToPlainText joins blocks with blank lines', () => {
    expect(htmlToPlainText('<p>a</p><p>b</p>')).toBe('a\n\nb');
  });
});

describe('formatting helpers', () => {
  it('formats age ranges the way the storefront does', () => {
    expect(formatAgeRange(36, 60)).toBe('3 yr – 5 yr');
    expect(formatAgeRange(6, 12)).toBe('6 mo – 1 yr');
    expect(formatAgeRange(96, 216)).toBe('8 yr+');
    expect(formatAgeRange(null, 24)).toBe('Up to 2 yr');
    expect(formatAgeRange(null, null)).toBeNull();
  });

  it('labels statuses for shoppers', () => {
    expect(statusLabel('out_for_delivery')).toBe('Out for delivery');
    expect(statusLabel('captured')).toBe('Paid');
    expect(statusLabel('some_new_status')).toBe('Some New Status');
    expect(statusLabel(null)).toBe('');
  });

  it('relative time and text helpers', () => {
    expect(relativeTime(new Date(Date.now() - 20_000))).toBe('just now');
    expect(relativeTime(new Date(Date.now() - 5 * 60_000))).toBe('5 min ago');
    expect(relativeTime(new Date(Date.now() - 3 * 3_600_000))).toBe('3 hr ago');
    expect(relativeTime(new Date(Date.now() - 2 * 86_400_000))).toBe('2 days ago');
    expect(titleCase('best-seller_toys')).toBe('Best Seller Toys');
    expect(truncate('abcdefgh', 5)).toBe('abcd…');
  });
});
