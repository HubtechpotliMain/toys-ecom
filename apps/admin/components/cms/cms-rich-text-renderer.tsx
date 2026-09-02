'use client';

import { sanitizeCmsHtmlForSave } from '@/lib/sanitize-cms-html';
import { cn } from '@/lib/utils';

interface CmsRichTextRendererProps {
  html: string;
  className?: string;
}

/** Read-only preview of sanitized CMS HTML */
export function CmsRichTextRenderer({ html, className }: CmsRichTextRendererProps) {
  const safe = sanitizeCmsHtmlForSave(html);
  return (
    <div
      className={cn('prose prose-sm max-w-none', className)}
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}
