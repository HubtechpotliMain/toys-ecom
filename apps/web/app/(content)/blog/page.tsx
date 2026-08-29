import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { cmsApi } from '@/lib/api';
import type { BlogPost } from '@/lib/api-types';
import { formatDate } from '@/lib/utils';
import { EmptyState } from '@/components/common/EmptyState';
import { ContentPageShell } from '@/components/content/page-kit';
import { COMPANY_RELATED } from '@/components/content/page-kit/related';
import { buildContentMetadata } from '@/components/content/page-kit';
import { isOptimizableImageHost } from '@/lib/image-utils';

export const metadata: Metadata = buildContentMetadata({
  title: 'Blog',
  description: 'Tips, guides, and news from the world of toys at Khilona Junction.',
  path: '/blog',
});

// ISR: revalidate the blog listing every 60 s so published blogs appear promptly
export const revalidate = 60;

export default async function BlogPage() {
  let posts: BlogPost[] = [];
  try {
    const res = await cmsApi.getBlogs();
    posts = res.data ?? [];
  } catch {
    posts = [];
  }

  const [featured, ...rest] = posts;

  return (
    <ContentPageShell
      eyebrow="Company"
      title="Journal from the Junction"
      description="Play tips, gift guides, and stories for families who believe childhood should feel magical."
      breadcrumbLabel="Blog"
      related={COMPANY_RELATED.filter((l) => l.href !== '/blog')}
    >
      {featured ? (
        <Link
          href={`/blog/${featured.slug}`}
          className="mb-8 block overflow-hidden rounded-3xl border border-black/5 bg-white/80 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"
        >
          {featured.coverImageUrl ? (
            <div className="relative aspect-[21/9] bg-muted">
              <Image
                src={featured.coverImageUrl}
                alt={featured.title}
                fill
                className="object-cover"
                sizes="100vw"
                priority
                unoptimized={!isOptimizableImageHost(featured.coverImageUrl)}
              />
            </div>
          ) : null}
          <div className="p-6 md:p-8">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#394150]">Featured</p>
            <h2 className="mt-2 font-display text-2xl font-bold text-[#0B1220] md:text-3xl">
              {featured.title}
            </h2>
            {featured.excerpt ? (
              <p className="mt-2 max-w-2xl text-sm text-[#394150]">{featured.excerpt}</p>
            ) : null}
          </div>
        </Link>
      ) : null}

      {rest.length > 0 ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((post) => (
            <Link
              key={post.id}
              href={`/blog/${post.slug}`}
              className="group overflow-hidden rounded-2xl border border-black/5 bg-white/80 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md"
            >
              {post.coverImageUrl && (
                <div className="relative aspect-video overflow-hidden bg-muted">
                  <Image
                    src={post.coverImageUrl}
                    alt={post.title}
                    fill
                    className="object-cover transition-transform group-hover:scale-105"
                    sizes="(max-width: 640px) 100vw, 33vw"
                    unoptimized={!isOptimizableImageHost(post.coverImageUrl)}
                  />
                </div>
              )}
              <div className="p-4">
                {post.publishedAt && (
                  <p className="text-xs text-[#394150]">{formatDate(post.publishedAt)}</p>
                )}
                <h2 className="mt-1 font-semibold text-[#0B1220] group-hover:underline">
                  {post.title}
                </h2>
                {post.excerpt && (
                  <p className="mt-2 line-clamp-2 text-sm text-[#394150]">{post.excerpt}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : !featured ? (
        <EmptyState
          title="No blog posts yet"
          description="Check back soon for toy tips and news."
          actionHref="/products"
        />
      ) : null}
    </ContentPageShell>
  );
}
