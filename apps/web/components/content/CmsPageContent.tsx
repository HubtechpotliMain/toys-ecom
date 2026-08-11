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

export async function generateCmsMetadata(slug: string, fallbackTitle: string): Promise<Metadata> {
  try {
    const res = await cmsApi.getPage(slug);
    const page = res.data;
    if (!page) return { title: fallbackTitle };
    const title = page.metaTitle ?? page.title ?? fallbackTitle;
    const description = page.metaDescription ?? undefined;
    return {
      title,
      description,
      alternates: { canonical: `/${slug}` },
      openGraph: {
        title,
        description,
        url: `/${slug}`,
        type: 'website',
        siteName: 'Khilona Junction',
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
      },
    };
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
