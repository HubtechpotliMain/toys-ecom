import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  // Structure
  'div', 'span', 'p', 'br', 'hr', 'section', 'article', 'aside', 'header', 'footer', 'main',
  // Headings
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  // Lists
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  // Inline formatting
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'ins', 'mark', 'sub', 'sup', 'small',
  // Links and media
  'a', 'img',
  // Table
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'colgroup', 'col',
  // Code
  'pre', 'code', 'kbd', 'samp',
  // Quote
  'blockquote', 'cite', 'q',
  // Figure
  'figure', 'figcaption',
];

const ALLOWED_ATTRIBUTES: sanitizeHtml.IOptions['allowedAttributes'] = {
  '*': ['class', 'id', 'style'],
  'a': ['href', 'target', 'rel', 'title'],
  'img': ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
  'th': ['scope', 'colspan', 'rowspan'],
  'td': ['colspan', 'rowspan'],
  'col': ['span'],
  'colgroup': ['span'],
  'blockquote': ['cite'],
  'q': ['cite'],
};

const ALLOWED_SCHEMES = ['http', 'https', 'mailto', 'tel'];

/**
 * CMS bodies (policies, pages, blog posts) render beneath a page hero that
 * already carries the H1. Authors routinely add a heading of their own, so
 * every `<h1>` in a body is demoted — one H1 per document (confirmed live: two
 * H1s on /policies/privacy-policy and on blog posts).
 *
 * The whole chain shifts down, not just the H1. Demoting only `h1 -> h2` left
 * the author's H1 and their existing H2s rendering as the same level, so a body
 * written as H1 > H2 > H3 lost a tier of hierarchy on the storefront — the
 * outline flattened even though the editor had produced correct markup.
 *
 * Bodies with no H1 at all — the common case for policies — are left exactly as
 * they are, so this cannot needlessly demote content that was already correct.
 */
function demoteBodyHeadings(html: string): string {
  if (!/<h1(\s[^>]*)?>/i.test(html)) return html;
  // A single global replace visits each match once and never re-scans its own
  // output, so h1->h2 cannot cascade into h2->h3 on the same pass. h6 is left
  // alone because there is no h7 to demote it to.
  return html.replace(/<(\/?)h([1-5])((?:\s[^>]*)?)>/gi, (_m, slash: string, level: string, attrs: string) =>
    `<${slash}h${Number(level) + 1}${attrs}>`,
  );
}

export function sanitizeCmsHtml(html: string): string {
  return demoteBodyHeadings(sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ALLOWED_SCHEMES,
    // Enforce rel="noopener noreferrer" on external links
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? '';
        const isExternal = href.startsWith('http://') || href.startsWith('https://');
        return {
          tagName,
          attribs: {
            ...attribs,
            ...(isExternal ? { rel: 'noopener noreferrer' } : {}),
          },
        };
      },
    },
    // Discard style values containing expressions or url() to block CSS injection
    allowedStyles: {
      '*': {
        color: [/^[\w\s#(),%.+-]+$/],
        'background-color': [/^[\w\s#(),%.+-]+$/],
        'text-align': [/^(left|right|center|justify)$/],
        'font-weight': [/^(bold|bolder|lighter|normal|\d+)$/],
        'font-style': [/^(italic|oblique|normal)$/],
        'text-decoration': [/^[\w\s-]+$/],
      },
    },
  }));
}
