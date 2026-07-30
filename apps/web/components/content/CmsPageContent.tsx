import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';

interface CmsPageProps {
  slug: string;
  fallbackTitle: string;
  locale?: string;
}

export async function generateCmsMetadata(slug: string, fallbackTitle: string): Promise<Metadata> {
  try {
    const res = await cmsApi.getPage(slug);
    const page = res.data;
    if (!page) return { title: fallbackTitle };
    return {
      title: page.metaTitle ?? page.title,
      description: page.metaDescription ?? undefined,
    };
  } catch {
    return { title: fallbackTitle };
  }
}

export async function CmsPageContent({ slug, fallbackTitle, locale }: CmsPageProps) {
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

  if (hasStructuredBlocks && blocks.length) {
    return (
      <div className="container mx-auto px-4 py-6 sm:py-8">
        {page.pageType !== 'homepage' && <PageHeader title={page.title || fallbackTitle} />}
        <CmsBlockRenderer blocks={blocks} />
      </div>
    );
  }

  const richTextBlock = blocks.find((b) => b.componentKey === 'rich_text');
  const html =
    (richTextBlock?.props?.html as string | undefined) ??
    page.content ??
    '';

  return (
    <div className="container mx-auto px-4 py-6 sm:py-8">
      <PageHeader title={page.title || fallbackTitle} />
      <div
        className="prose prose-sm max-w-none sm:prose-base"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
