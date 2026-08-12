'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { SECTION_TYPES, SECTION_TYPE_LABELS, SECTION_PLACEMENTS, PLACEMENT_LABELS } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { PageHeader } from '@/components/page-header';
import { contentSectionsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';

export default function NewSectionPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    type: 'IMAGE_CARD_CAROUSEL' as string,
    title: '',
    subtitle: '',
    placement: 'homepage' as string,
    status: 'draft',
  });

  const createMutation = useMutation({
    mutationFn: (data: unknown) => contentSectionsApi.create(data),
    onSuccess: (res) => {
      const id = (res.data as { id: string })?.id;
      if (id) router.push(`/content/sections/${id}/edit`);
      else router.push('/content/sections');
    },
    onError: (err) => setError(getQueryErrorMessage(err)),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    createMutation.mutate({
      name: form.name,
      type: form.type,
      title: form.title || null,
      subtitle: form.subtitle || null,
      placement: form.placement,
      status: form.status,
    });
  };

  return (
    <>
      <PageHeader title="New Section" description="Create a new merchandising section" />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
      )}

      <form onSubmit={handleSubmit} className="max-w-xl space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="name">Section Name *</Label>
          <Input
            id="name"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Celebrations in Style"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="type">Section Type *</Label>
          <select
            id="type"
            value={form.type}
            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {SECTION_TYPES.map((t) => (
              <option key={t} value={t}>{SECTION_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="title">Display Title</Label>
          <Input
            id="title"
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="e.g. Celebrations in Style"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="subtitle">Subtitle / Tagline</Label>
          <Input
            id="subtitle"
            value={form.subtitle}
            onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
            placeholder="e.g. Starting @ ₹399"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="placement">Page Placement *</Label>
          <select
            id="placement"
            value={form.placement}
            onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {SECTION_PLACEMENTS.map((p) => (
              <option key={p} value={p}>{PLACEMENT_LABELS[p]}</option>
            ))}
          </select>
        </div>

        <div className="flex gap-3 pt-2">
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create Section'}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </>
  );
}
