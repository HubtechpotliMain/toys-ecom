'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { aiApi } from '@/lib/api';

type ServiceResult = Record<string, unknown> | null;

export default function AiServicesPage() {
  const [result, setResult] = useState<ServiceResult>(null);
  const [error, setError] = useState<string | null>(null);

  const run = useMutation({
    mutationFn: async (fn: () => Promise<{ data: unknown }>) => {
      setError(null);
      const res = await fn();
      setResult(res.data as ServiceResult);
    },
    onError: (e: Error) => {
      setResult(null);
      setError(e.message);
    },
  });

  return (
    <>
      <PageHeader
        title="AI Services"
        description="Domain facades — Product, SEO, Marketing, Translation, and Image AI"
        actions={
          <Link href="/ai" className="text-sm text-primary hover:underline">
            ← AI Platform
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <ServiceCard
          title="Marketing — Campaign"
          description="Headline, body, and CTA for social, email, or homepage campaigns"
          onRun={() =>
            run.mutate(() =>
              aiApi.marketingCampaign({
                campaignName: 'Summer Toy Sale',
                channel: 'social',
                audience: 'Parents in metro India',
                productNames: 'Building blocks, Teddy bear',
              }),
            )
          }
          loading={run.isPending}
        />
        <ServiceCard
          title="Marketing — Email"
          description="Subject, preheader, and body for email campaigns"
          onRun={() =>
            run.mutate(() =>
              aiApi.marketingEmail({
                subjectHint: 'New arrivals for curious kids',
                productNames: 'Robot kit, Train set',
              }),
            )
          }
          loading={run.isPending}
        />
        <ServiceCard
          title="SEO — Page meta"
          description="Meta title and description for CMS or category pages"
          onRun={() =>
            run.mutate(() =>
              aiApi.seoPageMeta({
                pageType: 'category',
                title: 'Educational Toys',
                path: '/categories/educational-toys',
                description: 'STEM and learning toys for ages 3–12',
                fields: ['meta_title', 'meta_description'],
              }),
            )
          }
          loading={run.isPending}
        />
        <ServiceCard
          title="Translation"
          description="Translate sample product copy between locales"
          onRun={() =>
            run.mutate(() =>
              aiApi.translate({
                text: 'Premium wooden building blocks for creative play.',
                sourceLocale: 'en-IN',
                targetLocale: 'hi-IN',
                contentType: 'product.description',
              }),
            )
          }
          loading={run.isPending}
        />
      </div>

      <section className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Product & image services</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>
              Product content, SEO meta, and image alt generation use entity IDs — wire from the
              product editor or call:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li><code>POST /ai/services/product/content</code></li>
              <li><code>POST /ai/services/seo/product-meta</code></li>
              <li><code>POST /ai/services/image/product-alt</code></li>
              <li><code>POST /ai/services/translation/product/:productId</code></li>
            </ul>
            <p className="pt-2">
              Media library continues to use <code>POST /media/:id/ai/generate</code> (Image AI via DAM).
            </p>
          </CardContent>
        </Card>
      </section>

      {(result || error) && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-base">{error ? 'Error' : 'Last result'}</CardTitle>
          </CardHeader>
          <CardContent>
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : (
              <pre className="max-h-80 overflow-auto rounded bg-muted p-4 text-xs">
                {JSON.stringify(result, null, 2)}
              </pre>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

function ServiceCard({
  title,
  description,
  onRun,
  loading,
}: {
  title: string;
  description: string;
  onRun: () => void;
  loading: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent>
        <Button type="button" size="sm" disabled={loading} onClick={onRun}>
          {loading ? 'Running…' : 'Run sample'}
        </Button>
      </CardContent>
    </Card>
  );
}
