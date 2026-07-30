import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { cmsApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { formatDate } from '@/lib/utils';
import { JsonLd } from '@/components/seo/JsonLd';
import { blogPostingJsonLd } from '@/lib/json-ld';
import { blogMeta, fallbackMeta } from '@/lib/seo-engine';

interface BlogPostPageProps {
  params: Promise<{ slug: string }>;
}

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
  } catch {
    return fallbackMeta('Post Not Found');
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  const { slug } = await params;

  let post;
  try {
    const res = await cmsApi.getBlog(slug);
    post = res.data;
  } catch {
    notFound();
  }

  if (!post) notFound();

  return (
    <article className="container mx-auto px-4 py-6 sm:py-8">
      <JsonLd
        data={blogPostingJsonLd({
          title: post.title,
          slug,
          excerpt: post.excerpt ?? null,
          imageUrl: post.coverImageUrl ?? null,
          publishedAt: post.publishedAt ?? null,
        })}
      />
      <Breadcrumbs items={[{ label: 'Blog', href: '/blog' }, { label: post.title }]} />
      {post.coverImageUrl && (
        <div className="relative mb-8 aspect-[21/9] overflow-hidden rounded-lg bg-muted">
          <Image src={post.coverImageUrl} alt={post.title} fill className="object-cover" sizes="100vw" priority />
        </div>
      )}
      <header className="mb-8">
        <h1 className="text-3xl font-bold sm:text-4xl">{post.title}</h1>
        <div className="mt-3 flex items-center gap-3 text-sm text-muted-foreground">
          {post.authorName && <span>By {post.authorName}</span>}
          {post.publishedAt && <span>{formatDate(post.publishedAt)}</span>}
        </div>
      </header>
      <div
        className="prose prose-sm max-w-none sm:prose-base"
        dangerouslySetInnerHTML={{ __html: post.content }}
      />
    </article>
  );
}
