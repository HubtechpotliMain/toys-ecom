import Image from 'next/image';
import Link from 'next/link';
import { sanitizeCmsHtml } from '@/lib/sanitize-cms';
import { isOptimizableImageHost } from '@/lib/image-utils';

export interface CmsBlock {
  id: string;
  componentKey: string;
  props: Record<string, unknown>;
  sortOrder?: number;
  children?: CmsBlock[];
  visibility?: {
    desktop?: boolean;
    tablet?: boolean;
    mobile?: boolean;
    segmentSlugs?: string[];
  };
}

function BlockInner({ block }: { block: CmsBlock }) {
  const p = block.props;

  switch (block.componentKey) {
    case 'hero_banner':
      return (
        <section className="relative overflow-hidden bg-muted px-6 py-16 text-center md:py-24">
          {typeof p.imageUrl === 'string' && p.imageUrl ? (
            <Image
              src={p.imageUrl}
              alt=""
              fill
              className="object-cover opacity-30"
              sizes="100vw"
              unoptimized={!isOptimizableImageHost(p.imageUrl)}
            />
          ) : null}
          <div className="relative mx-auto max-w-3xl space-y-4">
            {/* The page shell already renders the document H1; a hero block is a
                section heading beneath it (confirmed live: two H1s on CMS pages). */}
            <h2 className="text-3xl font-semibold tracking-tight md:text-5xl">
              {String(p.title ?? '')}
            </h2>
            {p.subtitle ? (
              <p className="text-muted-foreground md:text-lg">{String(p.subtitle)}</p>
            ) : null}
            {p.ctaText && p.ctaLink ? (
              <Link
                href={String(p.ctaLink)}
                className="inline-flex rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
              >
                {String(p.ctaText)}
              </Link>
            ) : null}
          </div>
        </section>
      );

    case 'rich_text':
    case 'custom_html':
      return (
        <div
          className="prose prose-sm mx-auto max-w-3xl px-4 py-8 sm:prose-base"
          dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(String(p.html ?? '')) }}
        />
      );

    case 'image_banner':
      return typeof p.imageUrl === 'string' && p.imageUrl ? (
        <div className="px-4 py-6">
          {p.linkUrl ? (
            <Link href={String(p.linkUrl)}>
              <Image
                src={p.imageUrl}
                alt={String(p.alt ?? '')}
                width={1280}
                height={480}
                className="mx-auto w-full max-w-5xl rounded-lg object-cover"
                sizes="(max-width: 1280px) 100vw, 1280px"
                unoptimized={!isOptimizableImageHost(p.imageUrl)}
              />
            </Link>
          ) : (
            <Image
              src={p.imageUrl}
              alt={String(p.alt ?? '')}
              width={1280}
              height={480}
              className="mx-auto w-full max-w-5xl rounded-lg object-cover"
              sizes="(max-width: 1280px) 100vw, 1280px"
              unoptimized={!isOptimizableImageHost(p.imageUrl)}
            />
          )}
        </div>
      ) : null;

    case 'announcement_bar':
      return (
        <div className="bg-foreground px-4 py-2 text-center text-sm text-background">
          {Array.isArray(p.messages) ? p.messages.map(String).join(' · ') : String(p.title ?? '')}
        </div>
      );

    case 'newsletter':
      return (
        <section className="mx-auto max-w-xl px-4 py-12 text-center">
          <h2 className="text-2xl font-semibold">{String(p.heading ?? 'Newsletter')}</h2>
          {p.subtitle ? <p className="mt-2 text-muted-foreground">{String(p.subtitle)}</p> : null}
        </section>
      );

    case 'countdown':
      return (
        <section className="px-4 py-8 text-center">
          <h2 className="text-xl font-semibold">{String(p.title ?? 'Ends soon')}</h2>
          <p className="mt-2 font-mono text-sm text-muted-foreground">{String(p.endsAt ?? '')}</p>
        </section>
      );

    case 'product_rail':
    case 'shop_by_category':
    case 'brand_strip':
    case 'featured_collections':
    case 'testimonials':
    case 'ai_recommendations':
      return (
        <section className="border-y border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          <p className="font-medium text-foreground">{String(p.title ?? p.heading ?? block.componentKey)}</p>
          <p className="mt-1">Section rendered via catalog composition on homepage</p>
        </section>
      );

    case 'layout_grid':
      return (
        <div
          className={`mx-auto grid max-w-6xl gap-4 px-4 py-6 ${
            Number(p.columns) === 3 ? 'md:grid-cols-3' : Number(p.columns) === 1 ? 'grid-cols-1' : 'md:grid-cols-2'
          }`}
        >
          {(block.children ?? []).map((child) => (
            <CmsBlockRenderer key={child.id} blocks={[child]} />
          ))}
        </div>
      );

    case 'layout_stack':
      return (
        <div className="flex flex-col gap-4">
          {(block.children ?? []).map((child) => (
            <CmsBlockRenderer key={child.id} blocks={[child]} />
          ))}
        </div>
      );

    case 'faq':
      return (
        <section className="mx-auto max-w-2xl space-y-3 px-4 py-10">
          {p.heading ? <h2 className="text-2xl font-semibold">{String(p.heading)}</h2> : null}
          {Array.isArray(p.items)
            ? (p.items as Array<{ question?: string; answer?: string }>).map((item, i) => (
                <details key={i} className="rounded border px-3 py-2">
                  <summary className="cursor-pointer font-medium">{item.question}</summary>
                  <p className="mt-2 text-sm text-muted-foreground">{item.answer}</p>
                </details>
              ))
            : null}
        </section>
      );

    default:
      return null;
  }
}

export function CmsBlockRenderer({ blocks }: { blocks: CmsBlock[] }) {
  if (!blocks?.length) return null;
  return (
    <>
      {[...blocks]
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        .map((block) => (
          <BlockInner key={block.id} block={block} />
        ))}
    </>
  );
}
