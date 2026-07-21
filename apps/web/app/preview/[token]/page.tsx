import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { CmsBlockRenderer } from '@/components/content/CmsBlockRenderer';

export const dynamic = 'force-dynamic';

export default async function PreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let page;
  try {
    const res = await cmsApi.getPreview(token);
    page = res.data;
  } catch {
    notFound();
  }
  if (!page) notFound();

  return (
    <div>
      <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
        Preview mode — not published
      </div>
      <h1 className="sr-only">{page.title}</h1>
      <CmsBlockRenderer blocks={page.blocks ?? []} />
    </div>
  );
}
