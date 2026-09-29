'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, BookCheck, BookOpen, CheckCircle, XCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { MediaPickerField } from '@/components/cms/media-picker';
import { CmsRichTextEditor } from '@/components/cms/cms-rich-text-editor';
import { SeoEditor } from '@/components/cms/seo-editor';
import { PublishingControls } from '@/components/cms/publishing-controls';
import { SlugField } from '@/components/cms/slug-field';
import { PublicPath } from '@/components/cms/public-path';
import { ContentPreview } from '@/components/cms/content-preview';
import { blogsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryErrorMessage } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface BlogDetail {
  id: string;
  title: string;
  slug: string;
  content: string;
  excerpt: string | null;
  coverImageUrl: string | null;
  authorName: string | null;
  isPublished: boolean;
  publishedAt: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
}

type ToastState =
  | { kind: 'success'; message: string }
  | { kind: 'error'; message: string }
  | null;

function Toast({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  if (!toast) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'fixed bottom-6 right-6 z-50 flex max-w-sm items-start gap-3 rounded-lg border px-4 py-3 shadow-lg',
        toast.kind === 'success'
          ? 'border-green-200 bg-green-50 text-green-800'
          : 'border-red-200 bg-red-50 text-red-800',
      )}
    >
      {toast.kind === 'success' ? (
        <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
      )}
      <p className="text-sm font-medium">{toast.message}</p>
      <button
        aria-label="Dismiss notification"
        className="ml-auto shrink-0 text-current opacity-50 hover:opacity-100"
        onClick={onDismiss}
      >
        ×
      </button>
    </div>
  );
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

  const [toast, setToast] = useState<ToastState>(null);

  /** Show a toast, auto-dismiss success after 5 s; errors stay until dismissed. */
  function showToast(kind: 'success' | 'error', message: string) {
    setToast({ kind, message });
    if (kind === 'success') {
      setTimeout(() => setToast((prev) => (prev?.message === message ? null : prev)), 5000);
    }
  }

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.blogs.detail(id),
    queryFn: async () => {
      const res = await blogsApi.get(id);
      return res.data as BlogDetail;
    },
    enabled: !isNew,
  });

  // Seed once per blog. This ran on every `data` identity change, which
  // includes any refetch (window refocus, cache invalidation) — so a refetch
  // landing mid-edit silently replaced what the author had just typed with the
  // last-saved server copy.
  const hydratedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!data) return;
    if (hydratedFor.current === data.id) return;
    hydratedFor.current = data.id;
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

  // ── Save draft ─────────────────────────────────────────────────────────────
  const saveMutation = useMutation({
    mutationFn: () =>
      isNew
        ? blogsApi.create({ ...form, isPublished: false })
        : blogsApi.update(id, { ...form }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs.all });
      const created = res.data as { id?: string; isPublished?: boolean } | null;
      if (isNew && created?.id) {
        router.replace(`/blogs/${created.id}`);
        return;
      }
      if (typeof created?.isPublished === 'boolean') {
        setForm((f) => ({ ...f, isPublished: created.isPublished! }));
      }
      showToast('success', 'Draft saved successfully.');
    },
    onError: (err) => showToast('error', getQueryErrorMessage(err)),
  });

  // ── Publish ────────────────────────────────────────────────────────────────
  /**
   * A blog created during this session but not yet reflected in the route.
   *
   * Publishing an unsaved post has to create the draft first, and a publish
   * that fails after that (a slug clash, a validation error) must not create a
   * second blog when the operator clicks Publish again. Holding the new id
   * here makes the retry update-then-publish the same draft.
   */
  const createdIdRef = useRef<string | null>(null);

  const publishMutation = useMutation({
    mutationFn: async () => {
      // `id` is the literal "new" on the create route. Publishing that sent
      // POST /admin/blogs/new/publish, which reached Postgres as a uuid
      // comparison against 'new' and came back 500. A new post must become a
      // real draft first, then be published by its real id.
      const existingId = isNew ? createdIdRef.current : id;

      if (!existingId) {
        const res = await blogsApi.create({ ...form, isPublished: false });
        const created = res.data as { id?: string } | null;
        if (!created?.id) {
          throw new Error('The draft was saved but the server did not return its id.');
        }
        createdIdRef.current = created.id;
        return blogsApi.publish(created.id);
      }

      // Flush any unsaved edits before publishing.
      await blogsApi.update(existingId, { ...form });
      return blogsApi.publish(existingId);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs.all });
      setForm((f) => ({ ...f, isPublished: true }));
      showToast('success', 'Blog published successfully and is now live on the storefront.');
      // Move off /blogs/new onto the real record so a reload, a further edit
      // or an unpublish all address the blog that actually exists.
      if (isNew && createdIdRef.current) router.replace(`/blogs/${createdIdRef.current}`);
    },
    onError: (err) => showToast('error', `Publish failed: ${getQueryErrorMessage(err)}`),
  });

  // ── Unpublish ──────────────────────────────────────────────────────────────
  const unpublishMutation = useMutation({
    mutationFn: () => {
      // Same hazard as publish: right after a new post is published the route
      // is still /blogs/new for a tick, so resolve the real id rather than
      // sending the literal "new".
      const target = isNew ? createdIdRef.current : id;
      if (!target) throw new Error('This blog has not been saved yet.');
      return blogsApi.unpublish(target);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.blogs.all });
      setForm((f) => ({ ...f, isPublished: false }));
      showToast('success', 'Blog unpublished and removed from the storefront.');
    },
    onError: (err) => showToast('error', `Unpublish failed: ${getQueryErrorMessage(err)}`),
  });

  const anyPending =
    saveMutation.isPending || publishMutation.isPending || unpublishMutation.isPending;

  // A brand-new post can now be published directly — the mutation creates the
  // draft first — so this no longer excludes `isNew`. It still requires the
  // fields the API insists on, so the button cannot be clicked into a 400.
  const canPublish = !form.isPublished && !!form.title.trim() && !!form.content.trim();
  const canUnpublish = form.isPublished && (!isNew || !!createdIdRef.current);

  if (!isNew && isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title={isNew ? 'New blog post' : isLoading ? 'Loading…' : form.title || 'Edit blog'}
        description="Full blog editor with cover image from DAM"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" asChild>
              <Link href="/blogs">
                <ArrowLeft className="mr-1 h-4 w-4" />
                Back
              </Link>
            </Button>

            {/* Save draft */}
            <Button
              id="btn-save-blog"
              variant="outline"
              disabled={!form.title || !form.content || anyPending}
              onClick={() => saveMutation.mutate()}
            >
              {saveMutation.isPending ? 'Saving…' : isNew ? 'Create draft' : 'Save draft'}
            </Button>

            {/* Publish creates the draft first when the post is new. */}
            {!form.isPublished && (
              <Button
                id="btn-publish-blog"
                disabled={!canPublish || anyPending}
                onClick={() => publishMutation.mutate()}
                className="bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500 disabled:opacity-50"
              >
                <BookCheck className="mr-1.5 h-4 w-4" />
                {publishMutation.isPending ? 'Publishing…' : 'Publish'}
              </Button>
            )}

            {form.isPublished && (
              <Button
                id="btn-unpublish-blog"
                variant="outline"
                disabled={!canUnpublish || anyPending}
                onClick={() => unpublishMutation.mutate()}
                className="border-amber-300 text-amber-700 hover:border-amber-400 hover:bg-amber-50 disabled:opacity-50"
              >
                <BookOpen className="mr-1.5 h-4 w-4" />
                {unpublishMutation.isPending ? 'Unpublishing…' : 'Unpublish'}
              </Button>
            )}
          </div>
        }
      />

      {/* Published / draft status banner */}
      {!isNew && (
        <div
          className={cn(
            'mb-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-medium',
            form.isPublished
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-amber-200 bg-amber-50 text-amber-800',
          )}
        >
          {form.isPublished ? (
            <>
              <CheckCircle className="h-4 w-4 shrink-0 text-green-600" />
              This blog is <strong className="mx-1">published</strong> and visible on the
              storefront.
            </>
          ) : (
            <>
              <BookOpen className="h-4 w-4 shrink-0 text-amber-600" />
              This blog is a <strong className="mx-1">draft</strong>. Fill in the title and body,
              then click <strong>Publish</strong>.
            </>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        {/* ── Content ── */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Content</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="blog-title">Title</Label>
              <Input
                id="blog-title"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Blog post title"
              />
            </div>
            <div className="space-y-1">
              <SlugField
                title={form.title}
                slug={form.slug}
                onSlugChange={(slug) => setForm((f) => ({ ...f, slug }))}
                publicPathPrefix="/blog"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="blog-excerpt">Excerpt</Label>
              <Input
                id="blog-excerpt"
                value={form.excerpt}
                onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))}
                placeholder="Short summary shown in the blog listing"
              />
            </div>
            <div className="space-y-1">
              <Label>Body</Label>
              <CmsRichTextEditor
                value={form.content}
                onChange={(content) => setForm((f) => ({ ...f, content }))}
                mediaUsage={
                  !isNew ? { entityType: 'blog', entityId: id, field: 'content' } : undefined
                }
                minHeight="280px"
              />
            </div>
          </CardContent>
        </Card>

        {/* ── Sidebar ── */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Publishing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="blog-author">Author</Label>
                <Input
                  id="blog-author"
                  value={form.authorName}
                  onChange={(e) => setForm((f) => ({ ...f, authorName: e.target.value }))}
                  placeholder="Author name"
                />
              </div>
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
              {/* Publish validation hints */}
              {!isNew && !form.isPublished && (
                <ul className="space-y-0.5 text-xs">
                  {!form.title.trim() && (
                    <li className="text-red-500">⚠ Title is required to publish</li>
                  )}
                  {!form.content.trim() && (
                    <li className="text-red-500">⚠ Body content is required to publish</li>
                  )}
                  {form.title.trim() && form.content.trim() && (
                    <li className="text-emerald-600">✓ Ready to publish</li>
                  )}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">SEO</CardTitle>
            </CardHeader>
            <CardContent>
              <SeoEditor
                metaTitle={form.metaTitle}
                metaDescription={form.metaDescription}
                onMetaTitleChange={(metaTitle) => setForm((f) => ({ ...f, metaTitle }))}
                onMetaDescriptionChange={(metaDescription) => setForm((f) => ({ ...f, metaDescription }))}
                fallbackTitle={form.title}
              />
            </CardContent>
          </Card>

          <PublishingControls
            kind="blog"
            isPublished={form.isPublished}
            publicUrl={form.isPublished && form.slug ? `/blog/${form.slug}` : undefined}
            onPublish={() => publishMutation.mutate()}
            onUnpublish={() => unpublishMutation.mutate()}
            publishPending={publishMutation.isPending}
            unpublishPending={unpublishMutation.isPending}
            canUnpublish={canUnpublish}
            publishBlockedReason={
              !form.title.trim()
                ? 'Add a title before publishing.'
                : !form.content.trim()
                  ? 'Add body content before publishing.'
                  : anyPending
                    ? 'Waiting for the current action to finish…'
                    : undefined
            }
          />

          {/* Copyable public path. PublishingControls only printed the URL as
              static text, so there was no way to get it out of the admin
              except by retyping it. */}
          {form.slug ? (
            <div className="rounded-md border p-3">
              <PublicPath path={`/blog/${form.slug}`} live={form.isPublished} />
            </div>
          ) : null}

          {!isNew && form.content ? (
            <ContentPreview title={form.title} html={form.content} eyebrow="Preview" />
          ) : null}
        </div>
      </div>

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </>
  );
}
