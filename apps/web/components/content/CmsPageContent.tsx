import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';
import {
  ContentPageShell,
  type ContentPageLink,
} from '@/components/content/page-kit';
import { LEGAL_RELATED, COMPANY_RELATED, HELP_RELATED } from '@/components/content/page-kit/related';

interface CmsPageProps {
  slug: string;
  fallbackTitle: string;
  locale?: string;
  eyebrow?: string;
  descriptionFallback?: string;
  related?: ContentPageLink[];
}

const RELATED_BY_SLUG: Record<string, ContentPageLink[]> = {
  about: COMPANY_RELATED,
  privacy: LEGAL_RELATED,
  terms: LEGAL_RELATED,
  refund: LEGAL_RELATED,
  'shipping-policy': LEGAL_RELATED,
  contact: HELP_RELATED,
};

import { pageMeta } from '@/lib/seo-engine';

/** First ~160 chars of visible copy from a CMS page's blocks or content. */
export function cmsExcerpt(page: { content?: string | null; blocks?: Array<{ props?: Record<string, unknown> }> | null }): string {
  const fromBlocks = (page.blocks ?? [])
    .map((b) => [b.props?.subtitle, b.props?.text, b.props?.html, b.props?.body].filter((v) => typeof v === 'string').join(' '))
    .join(' ');
  const raw = `${fromBlocks} ${page.content ?? ''}`;
  return raw.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/s+/g, ' ').trim().slice(0, 300);
}

export async function generateCmsMetadata(slug: string, fallbackTitle: string): Promise<Metadata> {
  try {
    const res = await cmsApi.getPage(slug);
    const page = res.data;
    if (!page) return { title: fallbackTitle };
    // Through the shared engine: single site-name suffix, default og:image,
    // canonical, and a description derived from the body when the editor left
    // meta description empty (confirmed live: /about shipped content="").
    return pageMeta({
      title: page.title ?? fallbackTitle,
      slug,
      metaTitle: page.metaTitle ?? null,
      metaDescription: page.metaDescription ?? null,
      description: cmsExcerpt(page),
    });
  } catch {
    return { title: fallbackTitle };
  }
}

export async function CmsPageContent({
  slug,
  fallbackTitle,
  locale,
  eyebrow = 'Khilona Junction',
  descriptionFallback = 'Premium toys, thoughtful service, and a joyful shopping journey.',
  related,
}: CmsPageProps) {
  let page;
  try {
    const res = await cmsApi.getPage(slug, locale ? { locale } : undefined);
    page = res.data;
  } catch {
    notFound();
  }

  if (!page) notFound();

  const blocks = page.blocks ?? [];
  const hasStructuredBlocks = blocks.some((b) => b.componentKey !== 'rich_text') || blocks.length > 1;
  const description =
    page.metaDescription ||
    descriptionFallback;

  const relatedLinks = related ?? RELATED_BY_SLUG[slug] ?? LEGAL_RELATED;

  let body: ReactNode;
  if (hasStructuredBlocks && blocks.length) {
    body = <CmsBlockRenderer blocks={blocks} />;
  } else {
    const richTextBlock = blocks.find((b) => b.componentKey === 'rich_text');
    const html =
      (richTextBlock?.props?.html as string | undefined) ??
      page.content ??
      '';
    body = (
      <div
        className="prose prose-sm max-w-none prose-headings:font-display prose-headings:text-[#0B1220] prose-p:text-[#394150] sm:prose-base"
        dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(html) }}
      />
    );
  }

  return (
    <ContentPageShell
      title={page.title || fallbackTitle}
      description={description}
      eyebrow={eyebrow}
      breadcrumbLabel={page.title || fallbackTitle}
      related={relatedLinks.filter((l) => l.href !== `/${slug}`)}
    >
      <div className="rounded-3xl border border-black/5 bg-white/75 p-6 shadow-soft backdrop-blur-sm md:p-10">
        {body}
      </div>
    </ContentPageShell>
  );
}
