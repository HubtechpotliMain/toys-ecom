import { describe, expect, it } from 'vitest';
import { sanitizeCmsHtmlForSave } from './sanitize-cms-html';

/**
 * The editor compares the sanitized incoming `value` against what it last
 * emitted to decide whether to call `setContent`. `setContent` resets the
 * selection, so a non-idempotent sanitize pass means the caret jumps to the
 * start of the document on every keystroke — idempotency here is a correctness
 * property, not a nicety.
 */
const SAMPLES = {
  headings: '<h1>A</h1><h2>B</h2><h3>C</h3><h4>D</h4><p>p</p>',
  link_external: '<p><a target="_blank" rel="noopener noreferrer" href="https://example.com">x</a></p>',
  link_relative: '<p><a href="/collections/toys">x</a></p>',
  link_mailto: '<p><a href="mailto:t@e.com">x</a></p>',
  lists: '<ul><li><p>a</p></li></ul><ol><li><p>b</p></li></ol>',
  blockquote: '<blockquote><p>q</p></blockquote>',
  marks: '<p><strong>b</strong><em>i</em><u>u</u><s>s</s></p>',
  horizontal_rule: '<p>a</p><hr><p>b</p>',
  image: '<img src="https://x.test/a.png" alt="a">',
  code_block: '<pre><code>x</code></pre>',
  table:
    '<table><tbody><tr><th colspan="1" rowspan="1"><p>h</p></th></tr><tr><td colspan="1" rowspan="1"><p>d</p></td></tr></tbody></table>',
} satisfies Record<string, string>;

describe('sanitizeCmsHtmlForSave', () => {
  it.each(Object.entries(SAMPLES))('is idempotent for %s', (_name, html) => {
    const once = sanitizeCmsHtmlForSave(html);
    expect(sanitizeCmsHtmlForSave(once)).toBe(once);
  });

  it('preserves semantic heading and link structure', () => {
    const out = sanitizeCmsHtmlForSave(
      SAMPLES.headings + SAMPLES.link_external + SAMPLES.link_relative + SAMPLES.link_mailto,
    );
    for (const fragment of [
      '<h1>',
      '<h2>',
      '<h3>',
      '<h4>',
      'href="https://example.com"',
      'href="/collections/toys"',
      'href="mailto:t@e.com"',
    ]) {
      expect(out).toContain(fragment);
    }
  });

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>x</script>',
    'vbscript:msgbox',
  ])('strips the unsafe scheme %s', (bad) => {
    const out = sanitizeCmsHtmlForSave(`<p><a href="${bad}">x</a></p>`);
    expect(out).not.toMatch(/javascript:/i);
    expect(out).not.toMatch(/vbscript:/i);
    expect(out).not.toMatch(/data:text\/html/i);
  });

  it('discards scripts, iframes and event handlers outright', () => {
    const out = sanitizeCmsHtmlForSave(
      '<p onclick="steal()">hi</p><script>alert(1)</script><iframe src="https://evil.test"></iframe><img src=x onerror="alert(1)">',
    );
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<iframe');
    expect(out).not.toContain('onclick');
    expect(out).not.toContain('onerror');
    expect(out).toContain('hi');
  });
});
