'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { HubTile, HubTileGrid } from '@/components/hub-tile';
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

      <HubTileGrid>
        {cards.map((c) => (
          <HubTile
            key={c.label}
            label={c.label}
            value={c.value}
            hint={'sub' in c ? (c.sub as string | undefined) : undefined}
            icon={c.icon}
            href={c.href}
            loading={isLoading}
          />
        ))}
      </HubTileGrid>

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
