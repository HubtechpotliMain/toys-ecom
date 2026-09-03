import sanitizeHtml from 'sanitize-html';

const ALLOWED_TAGS = [
  'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li',
  // `s`/`del` matter: TipTap's StarterKit enables the strike mark (Ctrl+Shift+X
  // and the `~~text~~` input rule), and omitting them here meant strikethrough
  // was silently discarded on save — the author saw it, the database never did.
  // This list must stay a subset of the storefront allow-list in
  // apps/web/lib/sanitize-cms.ts, which already permits these.
  'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'sub', 'sup',
  'blockquote', 'q', 'cite',
  'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption',
  'pre', 'code',
  'figure', 'figcaption',
];

const ALLOWED_ATTRIBUTES: sanitizeHtml.IOptions['allowedAttributes'] = {
  a: ['href', 'target', 'rel', 'title'],
  img: ['src', 'alt', 'width', 'height', 'loading'],
  th: ['scope', 'colspan', 'rowspan'],
  td: ['colspan', 'rowspan'],
  blockquote: ['cite'],
};

/** Sanitize CMS HTML on save — strips scripts, iframes, and javascript: URLs. */
export function sanitizeCmsHtmlForSave(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: ALLOWED_ATTRIBUTES,
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    disallowedTagsMode: 'discard',
    transformTags: {
      a: (tagName, attribs) => {
        const href = attribs.href ?? '';
        if (href.toLowerCase().startsWith('javascript:')) {
          return { tagName: 'span', attribs: {} };
        }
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
  });
}
