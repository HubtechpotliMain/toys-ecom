'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/page-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { ErrorState } from '@/components/error-state';
import { featureFlagsApi } from '@/lib/api';

interface FeatureFlag {
  key: string;
  enabled: boolean;
  description?: string | null;
}

export default function FeatureFlagsPage() {
  const queryClient = useQueryClient();
  const [newKey, setNewKey] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: async () => {
      const res = await featureFlagsApi.list();
      const flags = (res.data ?? res) as FeatureFlag[] | Record<string, boolean>;
      if (Array.isArray(flags)) return flags;
      return Object.entries(flags).map(([key, enabled]) => ({
        key,
        enabled: Boolean(enabled),
      })) as FeatureFlag[];
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (flag: { key: string; enabled: boolean }) =>
      featureFlagsApi.upsert({ key: flag.key, enabled: flag.enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feature-flags'] }),
  });

  const createMutation = useMutation({
    mutationFn: () => featureFlagsApi.upsert({ key: newKey.trim(), enabled: false }),
    onSuccess: () => {
      setNewKey('');
      queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
    },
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
                  toggleMutation.mutate({ key: flag.key, enabled: !flag.enabled })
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
