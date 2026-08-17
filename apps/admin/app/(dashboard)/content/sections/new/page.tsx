'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import { SECTION_PLACEMENTS, PLACEMENT_LABELS } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { PageHeader } from '@/components/page-header';
import { contentSectionsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { SectionTypePicker } from '@/components/cms/SectionTypePicker';
import { ImageGuide } from '@/components/cms/ImageGuide';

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
    if (!form.name.trim()) {
      setError('Section name is required.');
      return;
    }
    setError(null);
    createMutation.mutate({
      name: form.name.trim(),
      type: form.type,
      title: form.title || null,
      subtitle: form.subtitle || null,
      placement: form.placement,
      status: form.status,
    });
  };

  return (
    <>
      <PageHeader title="New Section" description="Choose a section type and configure the basics. You'll add images and items on the next screen." />

      {error && (
        <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* ── Section Name ── */}
        <div className="max-w-xl space-y-1.5">
          <Label htmlFor="name">Section Name *</Label>
          <Input
            id="name"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            placeholder="e.g. Celebrations in Style"
            autoFocus
          />
          <p className="text-xs text-muted-foreground">Internal label — not shown to shoppers.</p>
        </div>

        {/* ── Section Type Picker ── */}
        <div className="space-y-2">
          <Label>Section Type *</Label>
          <p className="text-xs text-muted-foreground">
            Choose the layout and content type for this section.
          </p>
          <SectionTypePicker
            value={form.type}
            onChange={(type) => setForm((f) => ({ ...f, type }))}
          />
        </div>

        {/* ── Image Guide (updates when type changes) ── */}
        <div className="max-w-2xl">
          <ImageGuide
            sectionType={form.type}
            sectionName={form.name}
            sectionTitle={form.title}
          />
        </div>

        {/* ── Display Title + Subtitle ── */}
        <div className="max-w-xl grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="title">Display Title</Label>
            <Input
              id="title"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g. Celebrations in Style"
            />
            <p className="text-xs text-muted-foreground">Visible heading above the section.</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="subtitle">Subtitle / Tagline</Label>
            <Input
              id="subtitle"
              value={form.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
              placeholder="e.g. Starting @ ₹399"
            />
            <p className="text-xs text-muted-foreground">Optional line below the heading.</p>
          </div>
        </div>

        {/* ── Page Placement ── */}
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="placement">Page Placement *</Label>
          <select
            id="placement"
            value={form.placement}
            onChange={(e) => setForm((f) => ({ ...f, placement: e.target.value }))}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            {SECTION_PLACEMENTS.map((p) => (
              <option key={p} value={p}>
                {PLACEMENT_LABELS[p]}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">Which page will show this section.</p>
        </div>

        {/* ── Actions ── */}
        <div className="flex gap-3 pt-2">
          <Button type="submit" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Creating…' : 'Create Section →'}
          </Button>
          <Button type="button" variant="outline" onClick={() => router.back()}>
            Cancel
          </Button>
        </div>
      </form>
    </>
  );
}
