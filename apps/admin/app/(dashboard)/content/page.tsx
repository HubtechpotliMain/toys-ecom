'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';
import { HubTile, HubTileGrid } from '@/components/hub-tile';
import { contentSectionsApi, ageGroupsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { LayoutTemplate, Image, Users } from 'lucide-react';

export default function ContentHubPage() {
  const sectionsRes = useQuery({
    queryKey: queryKeys.content.sections.list(),
    queryFn: async () => {
      const res = await contentSectionsApi.list();
      return (res.data ?? []) as Array<{ id: string; status: string }>;
    },
  });

  const ageGroupsRes = useQuery({
    queryKey: queryKeys.content.ageGroups.all,
    queryFn: async () => {
      const res = await ageGroupsApi.list();
      return (res.data ?? []) as Array<{ id: string }>;
    },
  });

  const sections = sectionsRes.data ?? [];
  const published = sections.filter((s) => s.status === 'published').length;
  const draft = sections.filter((s) => s.status === 'draft').length;

  const cards = [
    {
      label: 'Merchandising Sections',
      value: sections.length,
      sub: `${published} published · ${draft} draft`,
      href: '/content/sections',
      icon: LayoutTemplate,
    },
    {
      label: 'Age Groups',
      value: (ageGroupsRes.data ?? []).length,
      sub: 'Manage Shop by Age groups',
      href: '/content/age-groups',
      icon: Users,
    },
  ];

  return (
    <>
      <PageHeader
        title="Content & Merchandising"
        description="Manage homepage sections, promotional carousels, and age groups"
        actions={
          <Button asChild>
            <Link href="/content/sections/new">+ New Section</Link>
          </Button>
        }
      />
      <HubTileGrid>
        {cards.map((c) => (
          <HubTile
            key={c.label}
            label={c.label}
            value={c.value}
            hint={c.sub}
            icon={c.icon}
            href={c.href}
          />
        ))}
      </HubTileGrid>
    </>
  );
}
