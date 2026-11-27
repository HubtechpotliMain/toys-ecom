'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { ErrorState } from '@/components/error-state';
import { toast } from 'sonner';
import { featureFlagsApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { flagUpsertBody, toFeatureFlags, type FeatureFlag } from '@/lib/feature-flags';

export default function FeatureFlagsPage() {
  const queryClient = useQueryClient();
  const [newKey, setNewKey] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      const res = await featureFlagsApi.list();
      return toFeatureFlags(res.data ?? res);
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (v: { flag: FeatureFlag; enabled: boolean }) => featureFlagsApi.upsert(flagUpsertBody(v.flag, v.enabled)),
    onSuccess: (_r, v) => {
      toast.success(`${v.flag.key} ${v.enabled ? 'enabled' : 'disabled'}`);
      return queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
    },
    onError: (err) => toast.error(`Could not save the flag — ${getQueryErrorMessage(err)}`),
  });

  const createMutation = useMutation({
    mutationFn: () => featureFlagsApi.upsert(flagUpsertBody({ key: newKey }, false)),
    onSuccess: () => {
      setNewKey('');
      toast.success('Flag added (off)');
      queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
    },
    onError: (err) => toast.error(`Could not add the flag — ${getQueryErrorMessage(err)}`),
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Feature Flags" description="Toggle platform features" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Feature Flags" description="Toggle platform features (Super Admin)" />
      <Card>
        <CardHeader>
          <CardTitle>Flags</CardTitle>
          <CardDescription>Changes apply immediately after save</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isLoading && <p className="text-sm text-muted-foreground">Loading flags…</p>}
          {(data ?? []).map((flag) => (
            <div key={flag.key} className="flex items-center justify-between gap-4 border-b pb-3">
              <div>
                <p className="font-medium">{flag.key}</p>
                {flag.name !== flag.key && <p className="text-sm">{flag.name}</p>}
                {flag.description && (
                  <p className="text-sm text-muted-foreground">{flag.description}</p>
                )}
              </div>
              <Button
                type="button"
                variant={flag.enabled ? 'default' : 'outline'}
                size="sm"
                disabled={toggleMutation.isPending}
                onClick={() =>
                  toggleMutation.mutate({ flag, enabled: !flag.enabled })
                }
              >
                {flag.enabled ? 'Enabled' : 'Disabled'}
              </Button>
            </div>
          ))}
          <div className="flex items-end gap-3 pt-2">
            <div className="flex-1 space-y-2">
              <Label htmlFor="newFlag">New flag key</Label>
              <Input
                id="newFlag"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="google_login"
              />
            </div>
            <Button
              type="button"
              disabled={!newKey.trim() || createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Add
            </Button>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
