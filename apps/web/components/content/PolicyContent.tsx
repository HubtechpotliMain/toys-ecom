import type { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo-engine';
import { notFound } from 'next/navigation';
import { isDefinitiveApiMiss } from '@/lib/seo/api-miss';
import { cmsApi } from '@/lib/api';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';
import { ContentPageShell } from '@/components/content/page-kit';
import { LEGAL_RELATED } from '@/components/content/page-kit/related';

interface PolicyContentProps {
  slug: string;
  fallbackTitle?: string;
}

export async function generatePolicyMetadata(
  slug: string,
  fallbackTitle: string,
): Promise<Metadata> {
  try {
    const res = await cmsApi.getPolicy(slug);
    const policy = res.data;
    if (!policy) return { title: fallbackTitle };
    const title = policy.title ?? fallbackTitle;
    const body = ((policy as { content?: string | null }).content ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    return buildMetadata(
      {
        pageType: 'policy',
        description: body ? `${title} of Khilona Junction (Matosia Infotech). ${body.slice(0, 120)}` : null,
        canonicalPath: `/policies/${slug}`,
      },
      { title },
    );
  } catch (err) {
    if (!isDefinitiveApiMiss(err)) throw err;
    return { title: fallbackTitle };
  }
}

export async function PolicyContent({ slug, fallbackTitle = 'Policy' }: PolicyContentProps) {
  let policy;
  try {
    const res = await cmsApi.getPolicy(slug, { next: { revalidate: 300, tags: ['policies', `cms-policy-${slug}`] } });
    policy = res.data;
  } catch (err) {
    if (!isDefinitiveApiMiss(err)) throw err;
    notFound();
  }

  if (!policy?.content) notFound();

  const title = policy.title ?? fallbackTitle;
  const html = sanitizeCmsHtml(policy.content);

  return (
    <ContentPageShell
      eyebrow="Legal"
      title={title}
      breadcrumbLabel={title}
      description={`Last updated ${policy.updatedAt ? new Date(policy.updatedAt).toLocaleDateString('en-IN', { dateStyle: 'long' }) : 'recently'}`}
      related={LEGAL_RELATED}
    >
      <article
        className="cms-prose max-w-none"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </ContentPageShell>
  );
}
