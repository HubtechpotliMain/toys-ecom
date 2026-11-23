import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { isDefinitiveApiMiss } from '@/lib/seo/api-miss';
import { cmsApi } from '@/lib/api';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';
import { ContentPageShell } from '@/components/content/page-kit';
import { cmsExcerpt } from '@/components/content/CmsPageContent';
import { pageMeta } from '@/lib/seo-engine';
import { isCmsPolicyStub } from '@/lib/seo/sitemap';

interface CmsPageRouteProps {
  params: Promise<{ slug: string }>;
}

// ISR: revalidate every 60 s — publish action also calls on-demand revalidation
export const revalidate = 60;

// ISR opt-in: a dynamic segment without generateStaticParams is rendered on
// every request and `revalidate` only caches the fetches. Generating on first
// visit lets the full-route cache and <Link> prefetch do their job.
export async function generateStaticParams(): Promise<Array<Record<string, string>>> {
  return [];
}
export const dynamicParams = true;

export async function generateMetadata({ params }: CmsPageRouteProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await cmsApi.getPage(slug, undefined, {
      next: { revalidate: 60, tags: ['cms', `cms-page-${slug}`] },
    });
    const page = res.data;
    if (!page) return { title: 'Page Not Found' };
    // Shared engine: the CMS meta title often already ends in the site name
    // (confirmed live: "… - Khilona Junction | Khilona Junction").
    const meta = pageMeta({
      title: page.title ?? slug,
      slug: `pages/${slug}`,
      metaTitle: page.metaTitle ?? null,
      metaDescription: page.metaDescription ?? null,
      description: cmsExcerpt(page),
    });
    // Duplicates of the /policies/* documents stay reachable but out of the index.
    return isCmsPolicyStub(page) ? { ...meta, robots: { index: false, follow: true } } : meta;
  } catch (err) {
    if (!isDefinitiveApiMiss(err)) throw err;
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
  } catch (err) {
    if (!isDefinitiveApiMiss(err)) throw err;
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
        className="cms-prose max-w-none"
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
