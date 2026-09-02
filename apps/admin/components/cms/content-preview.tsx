'use client';

import { CmsRichTextRenderer } from '@/components/cms/cms-rich-text-renderer';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';

interface ContentPreviewProps {
  title: string;
  html: string;
  eyebrow?: string;
}

/** Admin-side read-only preview shell (not a substitute for secure draft preview tokens). */
export function ContentPreview({ title, html, eyebrow = 'Preview' }: ContentPreviewProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{eyebrow}</CardTitle>
      </CardHeader>
      <CardContent>
        <h2 className="mb-4 font-display text-xl font-semibold">{title || 'Untitled'}</h2>
        <CmsRichTextRenderer html={html || '<p></p>'} />
      </CardContent>
    </Card>
  );
}
