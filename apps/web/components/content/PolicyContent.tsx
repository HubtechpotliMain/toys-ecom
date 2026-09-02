import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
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
    return {
      title,
      alternates: { canonical: `/policies/${slug}` },
      openGraph: {
        title,
        url: `/policies/${slug}`,
        type: 'website',
        siteName: 'Khilona Junction',
      },
      twitter: { card: 'summary', title },
    };
  } catch {
    return { title: fallbackTitle };
  }
}

export async function PolicyContent({ slug, fallbackTitle = 'Policy' }: PolicyContentProps) {
  let policy;
  try {
    const res = await cmsApi.getPolicy(slug, { next: { revalidate: 300, tags: ['policies', `cms-policy-${slug}`] } });
    policy = res.data;
  } catch {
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
        className="prose prose-neutral max-w-none prose-headings:font-display prose-a:text-primary"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </ContentPageShell>
  );
}
