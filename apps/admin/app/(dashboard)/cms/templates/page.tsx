'use client';

import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { cmsExperienceApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface TemplateRow {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  pageType: string;
  blocks: unknown[];
}

export default function CmsTemplatesPage() {
  const router = useRouter();
  const qc = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.cms.templates,
    queryFn: async () => {
      const res = await cmsExperienceApi.listTemplates();
      return (res.data ?? []) as TemplateRow[];
    },
  });

  const createMutation = useMutation({
    mutationFn: (templateId: string) => cmsExperienceApi.createPageFromTemplate(templateId),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: queryKeys.cms.pages.all });
      const page = res.data as { id?: string } | null;
      if (page?.id) router.push(`/cms/pages/${page.id}`);
    },
  });

  if (isError) return <ErrorState onRetry={() => refetch()} />;

  return (
    <>
      <PageHeader
        title="Templates"
        description="Landing, campaign, and homepage skeletons — create a page in one click"
      />
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(data ?? []).map((tpl) => (
            <Card key={tpl.id}>
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base">{tpl.name}</CardTitle>
                  <Badge variant="outline">{tpl.pageType}</Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  {tpl.description ?? 'Reusable page template'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Array.isArray(tpl.blocks) ? tpl.blocks.length : 0} blocks · {tpl.slug}
                </p>
                <Button
                  size="sm"
                  disabled={createMutation.isPending}
                  onClick={() => createMutation.mutate(tpl.id)}
                >
                  Create page
                </Button>
              </CardContent>
            </Card>
          ))}
          {!data?.length && (
            <p className="text-sm text-muted-foreground">No templates yet — run migrations/seed.</p>
          )}
        </div>
      )}
    </>
  );
}
