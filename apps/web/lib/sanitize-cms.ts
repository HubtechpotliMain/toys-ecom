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

export function sanitizeCmsHtml(html: string): string {
  return sanitizeHtml(html, {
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
  });
}
