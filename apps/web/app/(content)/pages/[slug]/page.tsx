import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';
import { ContentPageShell } from '@/components/content/page-kit';

interface CmsPageRouteProps {
  params: Promise<{ slug: string }>;
}

// ISR: revalidate every 60 s — publish action also calls on-demand revalidation
export const revalidate = 60;

export async function generateMetadata({ params }: CmsPageRouteProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await cmsApi.getPage(slug, undefined, {
      next: { revalidate: 60, tags: ['cms', `cms-page-${slug}`] },
    });
    const page = res.data;
    if (!page) return { title: 'Page Not Found' };
    const title = page.metaTitle ?? page.title ?? slug;
    const description = page.metaDescription ?? undefined;
    return {
      title,
      description,
      alternates: { canonical: `/pages/${slug}` },
      openGraph: {
        title,
        description,
        url: `/pages/${slug}`,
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
    return { title: 'Page Not Found' };
  }
}

export default async function CmsPageRoute({ params }: CmsPageRouteProps) {
  const { slug } = await params;

  let page: Awaited<ReturnType<typeof cmsApi.getPage>>['data'];
  try {
    const res = await cmsApi.getPage(slug, undefined, {
      next: { revalidate: 60, tags: ['cms', `cms-page-${slug}`] },
    });
    page = res.data;
  } catch {
    notFound();
  }

  if (!page) notFound();

  const blocks = page.blocks ?? [];
  const hasStructuredBlocks =
    blocks.some((b) => b.componentKey !== 'rich_text') || blocks.length > 1;

  let body: ReactNode;
  if (hasStructuredBlocks && blocks.length) {
    body = <CmsBlockRenderer blocks={blocks} />;
  } else {
    const richTextBlock = blocks.find((b) => b.componentKey === 'rich_text');
    const html =
      (richTextBlock?.props?.html as string | undefined) ?? page.content ?? '';
    body = (
      <div
        className="prose prose-sm max-w-none prose-headings:font-display prose-headings:text-[#0B1220] prose-p:text-[#394150] sm:prose-base"
        dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(html) }}
      />
    );
  }

  return (
    <ContentPageShell
      title={page.title ?? slug}
      description={page.metaDescription ?? ''}
      eyebrow="Khilona Junction"
      breadcrumbLabel={page.title ?? slug}
      related={[]}
    >
      <div className="rounded-3xl border border-black/5 bg-white/75 p-6 shadow-soft backdrop-blur-sm md:p-10">
        {body}
      </div>
    </ContentPageShell>
  );
}
