'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { MediaPickerField } from '@/components/cms/media-picker';
import { blogsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface BlogDetail {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  isPublished: boolean;
  metaTitle: string | null;
  metaDescription: string | null;
}

export default function BlogEditorPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const isNew = id === 'new';

  const [form, setForm] = useState({
    title: '',
    slug: '',
    content: '',
    excerpt: '',
    coverImageUrl: '',
    authorName: '',
    isPublished: false,
    metaTitle: '',
    metaDescription: '',
  });

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.blogs.detail(id),
    queryFn: async () => {
      const res = await blogsApi.get(id);
      return res.data as BlogDetail;
    },
    enabled: !isNew,
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      title: data.title,
      slug: data.slug,
      content: data.content,
      excerpt: data.excerpt ?? '',
      coverImageUrl: data.coverImageUrl ?? '',
      authorName: data.authorName ?? '',
      isPublished: data.isPublished,
      metaTitle: data.metaTitle ?? '',
      metaDescription: data.metaDescription ?? '',
    });
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      isNew
        ? blogsApi.create(form)
        : blogsApi.update(id, form),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs.all });
      const created = res.data as { id?: string } | null;
      if (isNew && created?.id) router.replace(`/blogs/${created.id}`);
    },
  });

  if (!isNew && isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title={isNew ? 'New blog post' : isLoading ? 'Loading…' : form.title || 'Edit blog'}
        description="Full blog editor with cover image from DAM"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link href="/blogs">
                <ArrowLeft className="mr-1 h-4 w-4" />
                Back
              </Link>
            </Button>
            <Button disabled={!form.title || !form.content || saveMutation.isPending} onClick={() => saveMutation.mutate()}>
              {saveMutation.isPending ? 'Saving…' : isNew ? 'Create' : 'Save'}
            </Button>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Content</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label>Title</Label>
              <Input value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Slug</Label>
              <Input
                value={form.slug}
                onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))}
                placeholder="auto from title if empty"
              />
            </div>
            <div className="space-y-1">
              <Label>Excerpt</Label>
              <Input value={form.excerpt} onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))} />
            </div>
            <div className="space-y-1">
              <Label>Body (HTML)</Label>
              <textarea
                className="min-h-[280px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Publishing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label>Author</Label>
                <Input
                  value={form.authorName}
                  onChange={(e) => setForm((f) => ({ ...f, authorName: e.target.value }))}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
                />
                Published
              </label>
              <MediaPickerField
                label="Cover image"
                value={form.coverImageUrl}
                usage={
                  !isNew
                    ? { entityType: 'blog', entityId: id, field: 'coverImageUrl' }
                    : undefined
                }
                onChange={(url) => setForm((f) => ({ ...f, coverImageUrl: url }))}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">SEO</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label>Meta title</Label>
                <Input
                  value={form.metaTitle}
                  onChange={(e) => setForm((f) => ({ ...f, metaTitle: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label>Meta description</Label>
                <textarea
                  className="min-h-[80px] w-full rounded-md border bg-background px-3 py-2 text-sm"
                  value={form.metaDescription}
                  onChange={(e) => setForm((f) => ({ ...f, metaDescription: e.target.value }))}
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
