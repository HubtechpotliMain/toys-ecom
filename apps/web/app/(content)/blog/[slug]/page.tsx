import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { isDefinitiveApiMiss } from '@/lib/seo/api-miss';
import { cmsApi } from '@/lib/api';
import { formatDate } from '@/lib/utils';
import { JsonLd } from '@/components/seo/JsonLd';
import { blogPostingJsonLd, breadcrumbJsonLd, graphJsonLd } from '@/lib/json-ld';
import { blogMeta, fallbackMeta } from '@/lib/seo-engine';
import { ContentPageShell } from '@/components/content/page-kit';
import { COMPANY_RELATED } from '@/components/content/page-kit/related';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

// ISR: revalidate blog detail pages every 60 s so newly published content appears promptly
export const revalidate = 60;

// ISR opt-in: a dynamic segment without generateStaticParams is rendered on
// every request and `revalidate` only caches the fetches. Generating on first
// visit lets the full-route cache and <Link> prefetch do their job.
export async function generateStaticParams(): Promise<Array<Record<string, string>>> {
  return [];
}
export const dynamicParams = true;

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
  const { slug } = await params;
  try {
    const res = await cmsApi.getBlog(slug);
    const post = res.data;
    if (!post) return fallbackMeta('Post Not Found');
    return blogMeta({
      title: post.title,
      slug: post.slug ?? slug,
      metaTitle: post.metaTitle ?? null,
      metaDescription: post.metaDescription ?? null,
      excerpt: post.excerpt ?? null,
      coverImageUrl: post.coverImageUrl ?? null,
      authorName: post.authorName ?? null,
      publishedAt: post.publishedAt ?? null,
    });
  } catch (err) {
    // Only a definitive miss is "not found"; a transient failure is rethrown
    // so ISR keeps the last good page instead of caching a noindex one.
    if (!isDefinitiveApiMiss(err)) throw err;
    return fallbackMeta('Post Not Found');
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;

  let post;
  try {
    const res = await cmsApi.getBlog(slug);
    post = res.data;
  } catch (err) {
    if (!isDefinitiveApiMiss(err)) throw err;
    notFound();
  }

  if (!post) notFound();

  return (
    <ContentPageShell
      eyebrow="Journal"
      title={post.title}
      description={
        [post.authorName ? `By ${post.authorName}` : null, post.publishedAt ? formatDate(post.publishedAt) : null]
          .filter(Boolean)
          .join(' · ') || (post.excerpt ?? 'A story from Khilona Junction.')
      }
      breadcrumbLabel={post.title}
      related={COMPANY_RELATED.filter((l) => l.href !== '/blog')}
    >
      <JsonLd
        data={graphJsonLd([
          blogPostingJsonLd({
            title: post.title,
            slug,
            excerpt: post.excerpt ?? null,
            imageUrl: post.coverImageUrl ?? null,
            publishedAt: post.publishedAt ?? null,
          }),
          breadcrumbJsonLd([
            { name: 'Blog', href: '/blog' },
            { name: post.title, href: `/blog/${slug}` },
          ]),
        ])}
      />
      {post.coverImageUrl ? (
        <div className="relative mb-8 aspect-[21/9] overflow-hidden rounded-3xl border border-black/5 bg-muted shadow-soft">
          <Image
            src={post.coverImageUrl}
            alt={post.title}
            fill
            className="object-cover"
            sizes="100vw"
            priority
            unoptimized={!isOptimizableImageHost(post.coverImageUrl)}
          />
        </div>
      ) : null}
      <div
        className="cms-prose max-w-none rounded-3xl border border-black/5 bg-white/80 p-6 shadow-soft backdrop-blur-sm md:p-10"
        // Blog bodies are admin-authored HTML and must go through the same
        // allow-list sanitizer as policies and CMS pages before rendering.
        dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(post.content ?? '') }}
      />
    </ContentPageShell>
  );
}
