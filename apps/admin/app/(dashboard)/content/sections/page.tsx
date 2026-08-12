'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Plus, Pencil, Trash2, Copy, Eye, EyeOff } from 'lucide-react';
import type { ContentSectionDto } from '@repo/types';
import { SECTION_TYPE_LABELS, PLACEMENT_LABELS } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { PageHeader } from '@/components/page-header';
import { SearchInput } from '@/components/search-input';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { contentSectionsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';
import { getQueryErrorMessage } from '@/lib/api-client';

const PLACEMENT_OPTIONS = [
  { value: '', label: 'All Pages' },
  { value: 'homepage', label: 'Homepage' },
  { value: 'category_page', label: 'Category Page' },
  { value: 'collection_page', label: 'Collection Page' },
  { value: 'brand_page', label: 'Brand Page' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'All Statuses' },
  { value: 'draft', label: 'Draft' },
  { value: 'published', label: 'Published' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'disabled', label: 'Disabled' },
];

export default function ContentSectionsPage() {
  const queryClient = getQueryClient();
  const [search, setSearch] = useState('');
  const [placement, setPlacement] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);

  const params = { q: search || undefined, placement: placement || undefined, status: status || undefined };

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.content.sections.list(params),
    queryFn: async () => {
      const res = await contentSectionsApi.list(params);
      return (res.data ?? []) as ContentSectionDto[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: queryKeys.content.sections.all });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.delete(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.publish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const unpublishMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.unpublish(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => contentSectionsApi.duplicate(id),
    onSuccess: invalidate,
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  const sections = data ?? [];

  return (
    <>
      <PageHeader
        title="Merchandising Sections"
        description="Create and manage homepage and storefront content sections"
        actions={
          <Button asChild>
            <Link href="/content/sections/new"><Plus className="mr-2 h-4 w-4" />New Section</Link>
          </Button>
        }
      />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={setSearch} placeholder="Search sections…" className="w-64" />
        <select
          value={placement}
          onChange={(e) => setPlacement(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {PLACEMENT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-md border border-input bg-background px-3 py-2 text-sm"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-muted" />
          ))}
        </div>
      ) : sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed p-16 text-center">
          <p className="text-lg font-semibold">No sections yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create your first merchandising section to get started.</p>
          <Button asChild className="mt-4">
            <Link href="/content/sections/new">Create Section</Link>
          </Button>
        </div>
      ) : (
        <div className="divide-y rounded-xl border bg-card">
          {sections.map((section) => (
            <div key={section.id} className="flex items-center gap-4 px-4 py-3">
              {/* Drag handle placeholder */}
              <span className="cursor-grab text-muted-foreground/40 select-none">⠿</span>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium truncate">{section.name}</span>
                  <StatusBadge status={section.status} />
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{SECTION_TYPE_LABELS[section.type as keyof typeof SECTION_TYPE_LABELS] ?? section.type}</span>
                  <span>·</span>
                  <span>{PLACEMENT_LABELS[section.placement as keyof typeof PLACEMENT_LABELS] ?? section.placement}</span>
                  <span>·</span>
                  <span>{section.itemCount ?? section.items.length} items</span>
                  {section.startAt && (
                    <>
                      <span>·</span>
                      <span>Starts {new Date(section.startAt).toLocaleDateString()}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {section.status === 'published' ? (
                  <Button
                    variant="ghost" size="icon"
                    title="Unpublish"
                    onClick={() => unpublishMutation.mutate(section.id)}
                    disabled={unpublishMutation.isPending}
                  >
                    <EyeOff className="h-4 w-4" />
                  </Button>
                ) : (
                  <Button
                    variant="ghost" size="icon"
                    title="Publish"
                    onClick={() => publishMutation.mutate(section.id)}
                    disabled={publishMutation.isPending}
                  >
                    <Eye className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  variant="ghost" size="icon"
                  title="Duplicate"
                  onClick={() => duplicateMutation.mutate(section.id)}
                  disabled={duplicateMutation.isPending}
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" asChild title="Edit">
                  <Link href={`/content/sections/${section.id}/edit`}>
                    <Pencil className="h-4 w-4" />
                  </Link>
                </Button>
                <Button
                  variant="ghost" size="icon"
                  title="Delete"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    if (confirm(`Delete "${section.name}"?`)) {
                      deleteMutation.mutate(section.id);
                    }
                  }}
                  disabled={deleteMutation.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
