import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { PageHeader } from '@/components/common/PageHeader';

interface CmsPageProps {
  slug: string;
  fallbackTitle: string;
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

export async function CmsPageContent({ slug, fallbackTitle }: CmsPageProps) {
  let page;
  try {
    const res = await cmsApi.getPage(slug);
    page = res.data;
  } catch {
    notFound();
  }

  if (!page) notFound();

  return (
    <>
      <PageHeader title={page.title || fallbackTitle} />
      <div
        className="prose prose-sm max-w-none sm:prose-base"
        dangerouslySetInnerHTML={{ __html: page.content }}
      />
    </>
  );
}
