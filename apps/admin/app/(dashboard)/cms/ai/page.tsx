'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { blogsApi, cmsExperienceApi } from '@/lib/api';

export default function CmsAiPage() {
  const router = useRouter();
  const [landingTopic, setLandingTopic] = useState('');
  const [blogTopic, setBlogTopic] = useState('');
  const [faqTopic, setFaqTopic] = useState('');
  const [result, setResult] = useState<string>('');

  const landingMutation = useMutation({
    mutationFn: async () => {
      const draft = await cmsExperienceApi.aiLanding({ topic: landingTopic });
      const d = draft.data as {
        title?: string;
        slug?: string;
        content?: string;
        blocks?: unknown[];
        metaTitle?: string;
        metaDescription?: string;
      };
      const page = await cmsExperienceApi.createPage({
        title: d.title ?? landingTopic,
        slug: d.slug,
        pageType: 'landing',
        content: d.content ?? '',
        blocks: d.blocks ?? [],
        metaTitle: d.metaTitle,
        metaDescription: d.metaDescription,
      });
      return page.data as { id: string };
    },
    onSuccess: (page) => {
      if (page?.id) router.push(`/cms/pages/${page.id}`);
    },
    onError: (e) => setResult((e as Error).message),
  });

  const blogMutation = useMutation({
    mutationFn: async () => {
      const draft = await cmsExperienceApi.aiBlog({ topic: blogTopic });
      const d = draft.data as Record<string, string>;
      const blog = await blogsApi.create({
        title: d.title ?? blogTopic,
        content: d.content ?? '',
        excerpt: d.excerpt ?? '',
        metaTitle: d.metaTitle,
        metaDescription: d.metaDescription,
        isPublished: false,
      });
      return blog.data as { id: string };
    },
    onSuccess: (blog) => {
      if (blog?.id) router.push(`/blogs/${blog.id}`);
    },
    onError: (e) => setResult((e as Error).message),
  });

  const faqMutation = useMutation({
    mutationFn: async () => {
      const draft = await cmsExperienceApi.aiFaqs({ topic: faqTopic, count: 5 });
      const items = ((draft.data as { items?: Array<{ question: string; answer: string }> })?.items) ?? [];
      for (const [i, item] of items.entries()) {
        await cmsExperienceApi.createFaq({
          question: item.question,
          answer: item.answer,
          category: faqTopic,
          sortOrder: i,
          isActive: false,
        });
      }
      return items;
    },
    onSuccess: (items) => setResult(`Created ${items.length} draft FAQs`),
    onError: (e) => setResult((e as Error).message),
  });

  return (
    <>
      <PageHeader
        title="CMS AI"
        description="Generate landing pages, blogs, and FAQs via the AI Gateway — always review before publish"
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Landing page</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Topic</Label>
              <Input value={landingTopic} onChange={(e) => setLandingTopic(e.target.value)} placeholder="Diwali toy sale" />
            </div>
            <Button
              disabled={!landingTopic || landingMutation.isPending}
              onClick={() => landingMutation.mutate()}
            >
              {landingMutation.isPending ? 'Generating…' : 'Generate & open builder'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Blog draft</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Topic</Label>
              <Input value={blogTopic} onChange={(e) => setBlogTopic(e.target.value)} placeholder="Choosing STEM toys" />
            </div>
            <Button disabled={!blogTopic || blogMutation.isPending} onClick={() => blogMutation.mutate()}>
              {blogMutation.isPending ? 'Generating…' : 'Generate blog draft'}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">FAQs</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label>Topic</Label>
              <Input value={faqTopic} onChange={(e) => setFaqTopic(e.target.value)} placeholder="Shipping & returns" />
            </div>
            <Button disabled={!faqTopic || faqMutation.isPending} onClick={() => faqMutation.mutate()}>
              {faqMutation.isPending ? 'Generating…' : 'Generate FAQs'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {result && <p className="mt-4 text-sm text-muted-foreground">{result}</p>}
    </>
  );
}
