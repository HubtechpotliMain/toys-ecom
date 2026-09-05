/**
 * Minimal HTML → text blocks for CMS pages/policies. Not a renderer: it keeps
 * headings and paragraphs, strips everything else, and never evaluates the
 * markup (no WebView, no script execution).
 */
export interface TextBlock {
  text: string;
  heading: boolean;
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&rsquo;': '’', '&lsquo;': '‘', '&rdquo;': '”', '&ldquo;': '“', '&hellip;': '…', '&ndash;': '–', '&mdash;': '—' };

function decode(s: string) {
  return s.replace(/&[a-z#0-9]+;/gi, (m) => ENTITIES[m] ?? m).replace(/\s+/g, ' ').trim();
}

/** Paragraph-preserving plain text for descriptions and FAQ answers. */
export function htmlToPlainText(html: string | null | undefined): string {
  return htmlToPlainBlocks(html)
    .map((b) => b.text)
    .join('\n\n');
}

export function htmlToPlainBlocks(html: string | null | undefined): TextBlock[] {
  if (!html) return [];
  const blocks: TextBlock[] = [];
  const re = /<(h[1-6]|p|li|div|section|article|blockquote)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  let matched = false;
  while ((m = re.exec(html))) {
    matched = true;
    const tag = m[1]!.toLowerCase();
    const inner = decode(m[2]!.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
    if (!inner) continue;
    blocks.push({ text: tag === 'li' ? `• ${inner}` : inner, heading: /^h[1-6]$/.test(tag) });
  }
  if (!matched) {
    for (const para of html.split(/\n{2,}|<br\s*\/?>\s*<br\s*\/?>/i)) {
      const t = decode(para.replace(/<[^>]+>/g, ''));
      if (t) blocks.push({ text: t, heading: false });
    }
  }
  return blocks;
}
