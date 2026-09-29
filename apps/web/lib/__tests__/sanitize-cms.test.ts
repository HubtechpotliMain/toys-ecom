import { describe, expect, it } from 'vitest';
import { sanitizeCmsHtml } from '../sanitize-cms';

/**
 * The storefront end of the blog pipeline:
 *   editor -> sanitizeCmsHtmlForSave -> DB -> API -> sanitizeCmsHtml -> page
 *
 * What the admin editor actually emits, as produced by TipTap and verified in
 * apps/admin/components/cms/cms-rich-text-editor.structure.test.ts.
 */
const EDITOR_OUTPUT = [
  '<h1>10 Best Educational Toys for Kids</h1>',
  '<p>Educational toys help children learn through play.</p>',
  '<h2>Why Educational Toys Matter</h2>',
  '<p>Choose toys that encourage creativity and problem solving.</p>',
  '<h3>1. Building Blocks</h3>',
  '<h4>Ages 3+</h4>',
  '<p>Building blocks improve <strong>spatial</strong> <em>reasoning</em>.</p>',
  '<p><a target="_blank" rel="noopener noreferrer" href="https://example.com">Learn more</a></p>',
  '<p><a href="/collections/toys">Browse our toys</a></p>',
  '<ul><li><p>Building blocks</p></li><li><p>Puzzles</p></li></ul>',
  '<ol><li><p>Choose age appropriate toys</p></li><li><p>Check safety</p></li></ol>',
  '<blockquote><p>Learning through play makes education more engaging.</p></blockquote>',
  '<p><u>Underline</u> and <s>strikethrough</s>.</p>',
  '<hr />',
  '<img src="https://cdn.test/blocks.png" alt="Wooden blocks" />',
  '<table><tbody><tr><th colspan="1" rowspan="1"><p>Toy</p></th></tr><tr><td colspan="1" rowspan="1"><p>Blocks</p></td></tr></tbody></table>',
].join('');

describe('sanitizeCmsHtml', () => {
  it('keeps every block and mark the editor can produce', () => {
    const out = sanitizeCmsHtml(EDITOR_OUTPUT);
    for (const tag of [
      '<p>', '<ul>', '<ol>', '<li>', '<blockquote>', '<hr />', '<img',
      '<strong>', '<em>', '<u>', '<s>', '<table>', '<th', '<td',
    ]) {
      expect(out).toContain(tag);
    }
  });

  it('keeps links as real anchors with their hrefs intact', () => {
    const out = sanitizeCmsHtml(EDITOR_OUTPUT);
    expect(out).toContain('href="https://example.com"');
    expect(out).toContain('href="/collections/toys"');
    expect(out).toMatch(/<a [^>]*href="https:\/\/example\.com"[^>]*>Learn more<\/a>/);
  });

  it('forces rel="noopener noreferrer" on external links', () => {
    const out = sanitizeCmsHtml('<p><a href="https://evil.test" target="_blank">x</a></p>');
    expect(out).toContain('rel="noopener noreferrer"');
  });

  describe('heading demotion', () => {
    it('shifts the whole chain down so the page keeps a single H1', () => {
      const out = sanitizeCmsHtml(EDITOR_OUTPUT);
      expect(out).not.toContain('<h1>');
      expect(out).toContain('<h2>10 Best Educational Toys for Kids</h2>');
      expect(out).toContain('<h3>Why Educational Toys Matter</h3>');
      expect(out).toContain('<h4>1. Building Blocks</h4>');
      expect(out).toContain('<h5>Ages 3+</h5>');
    });

    it('keeps the author hierarchy distinct rather than flattening two tiers', () => {
      // The previous h1 -> h2 rule rendered the body's H1 and its H2s at the
      // same level, so this is the regression that guards it.
      const out = sanitizeCmsHtml('<h1>Top</h1><h2>Second</h2>');
      const levels = [...out.matchAll(/<h([1-6])>/g)].map((m) => m[1]);
      expect(new Set(levels).size).toBe(levels.length);
      expect(levels).toEqual(['2', '3']);
    });

    it('leaves a body with no H1 completely untouched', () => {
      const body = '<h2>Returns</h2><p>Policy text.</p><h3>Timeline</h3>';
      expect(sanitizeCmsHtml(body)).toBe(body);
    });

    it('does not demote H6, which has nowhere to go', () => {
      const out = sanitizeCmsHtml('<h1>A</h1><h6>B</h6>');
      expect(out).toContain('<h6>B</h6>');
    });

    it('preserves attributes while demoting', () => {
      const out = sanitizeCmsHtml('<h1 id="intro">A</h1>');
      expect(out).toContain('<h2 id="intro">A</h2>');
    });
  });

  describe('sanitization', () => {
    it('removes scripts, iframes and event handlers', () => {
      const out = sanitizeCmsHtml(
        '<p onclick="x()">hi</p><script>alert(1)</script><iframe src="https://evil.test"></iframe><img src=x onerror="alert(1)">',
      );
      expect(out).not.toContain('<script');
      expect(out).not.toContain('<iframe');
      expect(out).not.toContain('onclick');
      expect(out).not.toContain('onerror');
      expect(out).toContain('hi');
    });

    it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:msgbox', 'data:text/html,<script>x</script>'])(
      'drops the unsafe href %s',
      (bad) => {
        const out = sanitizeCmsHtml(`<p><a href="${bad}">click</a></p>`);
        expect(out).not.toMatch(/javascript:/i);
        expect(out).not.toMatch(/vbscript:/i);
        expect(out).not.toMatch(/data:text\/html/i);
      },
    );

    it('blocks url() and expressions in inline styles', () => {
      const out = sanitizeCmsHtml(
        '<p style="color:red;background-image:url(https://evil.test/x.png)">hi</p>',
      );
      expect(out).not.toContain('url(');
    });
  });
});
