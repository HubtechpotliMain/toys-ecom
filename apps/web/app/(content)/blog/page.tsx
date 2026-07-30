import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';
import { cmsApi } from '@/lib/api';
import type { BlogPost } from '@/lib/api-types';
import { PageHeader } from '@/components/common/PageHeader';
import { formatDate } from '@/lib/utils';
import { EmptyState } from '@/components/common/EmptyState';

export const metadata: Metadata = {
  title: 'Blog',
  description: 'Tips, guides, and news from the world of toys.',
};

export default async function BlogPage() {
  let posts: BlogPost[] = [];
  try {
    const res = await cmsApi.getBlogs();
    posts = res.data ?? [];
  } catch {
    posts = [];
  }

  return (
    <div className="container mx-auto px-4 py-6 sm:py-8">
      <PageHeader title="Blog" description="Tips, guides, and toy news" />
      {posts.length > 0 ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post) => (
            <Link key={post.id} href={`/blog/${post.slug}`} className="group overflow-hidden rounded-lg border transition-shadow hover:shadow-md">
              {post.coverImageUrl && (
                <div className="relative aspect-video overflow-hidden bg-muted">
                  <Image
                    src={post.coverImageUrl}
                    alt={post.title}
                    fill
                    className="object-cover transition-transform group-hover:scale-105"
                    sizes="(max-width: 640px) 100vw, 33vw"
                  />
                </div>
              )}
              <div className="p-4">
                {post.publishedAt && (
                  <p className="text-xs text-muted-foreground">{formatDate(post.publishedAt)}</p>
                )}
                <h2 className="mt-1 font-semibold group-hover:text-primary">{post.title}</h2>
                {post.excerpt && (
                  <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{post.excerpt}</p>
                )}
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <EmptyState title="No blog posts yet" description="Check back soon for toy tips and news." actionHref="/products" />
      )}
    </div>
  );
}
