'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { FileText, HelpCircle, Image, LayoutTemplate, ListOrdered, Puzzle, Shield } from 'lucide-react';

export default function CmsHubPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.cms.overview,
    queryFn: async () => {
      const res = await cmsExperienceApi.getOverview();
      return res.data as {
        pages: { total: number; published: number; draft: number };
        blogs: { total: number };
        banners: { total: number };
        widgets: { total: number };
        menus: { total: number };
        faqs?: { total: number };
        policies?: { total: number };
      } | null;
    },
  });

  if (isError) return <ErrorState error={error} onRetry={() => refetch()} />;

  const cards = [
    { label: 'Published Pages', value: data?.pages?.published ?? 0, sub: `${data?.pages?.draft ?? 0} drafts`, href: '/cms/pages', icon: FileText },
    { label: 'Blogs', value: data?.blogs?.total ?? 0, href: '/blogs', icon: FileText },
    { label: 'FAQs', value: data?.faqs?.total ?? 0, href: '/cms/faqs', icon: HelpCircle },
    { label: 'Policies', value: data?.policies?.total ?? 0, href: '/cms/policies', icon: Shield },
    { label: 'Footer & Chrome', value: 'Edit', href: '/cms/site-chrome', icon: LayoutTemplate },
    { label: 'Menus', value: data?.menus?.total ?? 0, href: '/cms/menus', icon: ListOrdered },
    { label: 'Widgets', value: data?.widgets?.total ?? 0, href: '/cms/widgets', icon: Puzzle },
    { label: 'Banners', value: data?.banners?.total ?? 0, href: '/banners', icon: Image },
    { label: 'Page builder', value: 'Open', href: '/cms/pages', icon: LayoutTemplate },
  ];

  return (
    <>
      <PageHeader
        title="CMS Experience Platform"
        description="Visual page builder, content CRUD, menus, widgets, and DAM media picker"
        actions={
          <Button asChild>
            <Link href="/cms/pages">Manage Pages</Link>
          </Button>
        }
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{c.label}</CardTitle>
              <c.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-muted" />
              ) : (
                <>
                  <p className="text-3xl font-bold">{c.value}</p>
                  {'sub' in c && c.sub && <p className="mt-1 text-xs text-muted-foreground">{c.sub}</p>}
                  <Button variant="link" className="mt-2 h-auto px-0" asChild>
                    <Link href={c.href}>Open →</Link>
                  </Button>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Phases 14.2 & 14.3</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm text-muted-foreground">
          <p>Drag-and-drop page builder with section library and device preview.</p>
          <p>Full FAQ, policy, blog, menu, and widget admin with DAM media picker.</p>
        </CardContent>
      </Card>
    </>
  );
}
