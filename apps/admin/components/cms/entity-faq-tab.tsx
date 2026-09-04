'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Textarea } from '@repo/ui/textarea';
import { Badge } from '@repo/ui/badge';
import { ErrorState } from '@/components/error-state';
import { brandsApi, categoriesApi, seoApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

type EntityType = 'category' | 'brand';

interface EntityOption {
  id: string;
  name: string;
  slug: string;
}

interface SeoFaq {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  isAiGenerated?: boolean;
}

/**
 * Category / brand FAQ editor.
 *
 * FAQs attached to a category render on the storefront category page (with
 * FAQPage structured data) — they are the one place an SEO manager can add
 * genuinely useful, page-specific content to a listing without touching
 * code. The public endpoint and the admin CRUD already existed; this is the
 * missing UI.
 *
 * Guard rails: a question and an answer are both required, an answer must be
 * a real sentence (not a keyword list), and the FAQPage schema only ever
 * carries what is visibly rendered.
 */
export function EntityFaqTab() {
  const qc = useQueryClient();
  const [entityType, setEntityType] = useState<EntityType>('category');
  const [entityId, setEntityId] = useState('');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const options = useQuery({
    queryKey: ['seo', 'faq-entities', entityType] as const,
    queryFn: async (): Promise<EntityOption[]> => {
      if (entityType === 'category') {
        const res = await categoriesApi.options({ limit: 200 });
        return (res.data ?? []).map((c) => ({ id: c.id, name: c.name, slug: c.slug }));
      }
      const res = await brandsApi.list({ limit: 200 } as never);
      const rows = (res.data ?? []) as Array<{ id: string; name: string; slug: string }>;
      return rows.map((b) => ({ id: b.id, name: b.name, slug: b.slug }));
    },
  });

  const faqs = useQuery({
    queryKey: queryKeys.seo.faqs(entityType, entityId || '-'),
    enabled: Boolean(entityId),
    queryFn: async () => {
      const res = await seoApi.listFaqs(entityType, entityId);
      return ((res.data ?? []) as SeoFaq[]).slice().sort((a, b) => a.sortOrder - b.sortOrder);
    },
  });

  const invalidate = () => void qc.invalidateQueries({ queryKey: queryKeys.seo.faqs(entityType, entityId || '-') });

  const add = useMutation({
    mutationFn: () =>
      seoApi.addFaq({
        entityType,
        entityId,
        question: question.trim(),
        answer: answer.trim(),
        sortOrder: (faqs.data?.length ?? 0) + 1,
        isActive: true,
      }),
    onSuccess: () => {
      setQuestion('');
      setAnswer('');
      setFormError(null);
      invalidate();
    },
  });

  const toggle = useMutation({
    mutationFn: (faq: SeoFaq) => seoApi.updateFaq(faq.id, { isActive: !faq.isActive }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) => seoApi.deleteFaq(id),
    onSuccess: invalidate,
  });

  const selected = useMemo(
    () => options.data?.find((o) => o.id === entityId) ?? null,
    [options.data, entityId],
  );

  const validate = (): string | null => {
    if (!entityId) return 'Choose a category or brand first.';
    const q = question.trim();
    const a = answer.trim();
    if (q.length < 10 || !/\?$/.test(q)) return 'Write the question as a full question ending with "?" (at least 10 characters).';
    if (a.length < 40) return 'Answers must be at least 40 characters — a real answer, not a keyword list.';
    if ((a.match(/,/g) ?? []).length > 8 && a.split(/[.!?]/).length < 3) return 'This reads like a keyword list. Write the answer in sentences.';
    if (faqs.data?.some((f) => f.question.trim().toLowerCase() === q.toLowerCase())) return 'That question already exists for this entity.';
    return null;
  };

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Page FAQs</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            FAQs render on the storefront category or brand page and are emitted as FAQPage structured
            data. Answer real customer questions (age suitability, safety, materials, delivery) — never
            paste keyword lists.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">Entity type</label>
              <select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value as EntityType);
                  setEntityId('');
                }}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="category">Category</option>
                <option value="brand">Brand</option>
              </select>
            </div>
            <div className="grid gap-1.5">
              <label className="text-sm font-medium">{entityType === 'category' ? 'Category' : 'Brand'}</label>
              <select
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">Select…</option>
                {(options.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.slug})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {selected ? (
            <p className="text-xs text-muted-foreground">
              Renders on{' '}
              <code>
                /{entityType === 'category' ? 'categories' : 'brands'}/{selected.slug.toLowerCase()}
              </code>
            </p>
          ) : null}
        </CardContent>
      </Card>

      {entityId ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add FAQ</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-1.5">
                <label className="text-sm font-medium">Question</label>
                <Input
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Which diecast scale is best for a 5 year old?"
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-sm font-medium">Answer</label>
                <Textarea
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  rows={4}
                  placeholder="Write two or three plain sentences a parent would find useful."
                />
                <span className="text-xs text-muted-foreground">{answer.trim().length} characters</span>
              </div>
              {formError ? <p className="text-sm text-red-600">{formError}</p> : null}
              {add.isError ? <p className="text-sm text-red-600">Could not save the FAQ. Try again.</p> : null}
              <div>
                <Button
                  onClick={() => {
                    const err = validate();
                    setFormError(err);
                    if (!err) add.mutate();
                  }}
                  disabled={add.isPending}
                >
                  {add.isPending ? 'Saving…' : 'Add FAQ'}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Existing FAQs {faqs.data ? <Badge variant="secondary">{faqs.data.length}</Badge> : null}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {faqs.isError ? (
                <ErrorState error={faqs.error} onRetry={() => faqs.refetch()} />
              ) : faqs.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : !faqs.data?.length ? (
                <p className="text-sm text-muted-foreground">No FAQs yet for this {entityType}.</p>
              ) : (
                <ul className="divide-y">
                  {faqs.data.map((f) => (
                    <li key={f.id} className="flex items-start justify-between gap-4 py-3">
                      <div className="min-w-0">
                        <p className="font-medium">{f.question}</p>
                        <p className="mt-1 text-sm text-muted-foreground">{f.answer}</p>
                        <div className="mt-1 flex gap-2">
                          <Badge variant={f.isActive ? 'default' : 'secondary'}>
                            {f.isActive ? 'Live' : 'Hidden'}
                          </Badge>
                          {f.isAiGenerated ? <Badge variant="outline">AI draft</Badge> : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <Button size="sm" variant="outline" onClick={() => toggle.mutate(f)} disabled={toggle.isPending}>
                          {f.isActive ? 'Hide' : 'Publish'}
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => remove.mutate(f.id)} disabled={remove.isPending}>
                          Delete
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
