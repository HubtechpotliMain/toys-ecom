import { describe, expect, it } from 'vitest';
import { sanitizeCmsHtmlForSave } from '../lib/sanitize-cms-html';

describe('sanitizeCmsHtmlForSave', () => {
  it('strips script tags', () => {
    const out = sanitizeCmsHtmlForSave('<p>Hi</p><script>alert(1)</script>');
    expect(out).not.toContain('script');
    expect(out).toContain('<p>Hi</p>');
  });

  it('removes javascript: links', () => {
    const out = sanitizeCmsHtmlForSave('<a href="javascript:alert(1)">x</a>');
    expect(out).not.toContain('javascript:');
  });

  it('preserves allowed formatting', () => {
    const html = '<h2>Title</h2><p><strong>Bold</strong> and <em>italic</em></p>';
    expect(sanitizeCmsHtmlForSave(html)).toContain('<h2>');
    expect(sanitizeCmsHtmlForSave(html)).toContain('<strong>');
  });

  it('strips iframe embeds', () => {
    const out = sanitizeCmsHtmlForSave('<iframe src="https://evil.com"></iframe><p>ok</p>');
    expect(out).not.toContain('iframe');
    expect(out).toContain('ok');
  });
});
