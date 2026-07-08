'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { settingsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface SettingRow {
  id: string;
  key: string;
  value: string;
  type: string;
  description: string | null;
  isPublic: boolean;
}

function normalizeSettings(data: unknown): SettingRow[] {
  if (Array.isArray(data)) {
    return data as SettingRow[];
  }
  if (data && typeof data === 'object') {
    return Object.entries(data as Record<string, unknown>).map(([key, value]) => {
      if (value && typeof value === 'object' && 'key' in (value as object)) {
        return value as SettingRow;
      }
      return {
        id: key,
        key,
        value: typeof value === 'object' ? JSON.stringify(value) : String(value ?? ''),
        type: typeof value,
        description: null,
        isPublic: true,
      };
    });
  }
  return [];
}

export default function SettingsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.settings.all,
    queryFn: async () => {
      const res = await settingsApi.get();
      return normalizeSettings(res.data);
    },
  });

  if (isError) {
    return (
      <>
        <PageHeader title="Settings" description="Configure store settings" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Settings" description="Configure store settings" />
        <div className="animate-pulse h-64 rounded-lg bg-muted" />
      </>
    );
  }

  const settings = data ?? [];

  return (
    <>
      <PageHeader title="Settings" description="Configure store settings" />
      <div className="grid gap-6 md:grid-cols-2">
        {settings.length > 0 ? (
          settings.map((setting) => (
            <Card key={setting.id ?? setting.key}>
              <CardHeader>
                <CardTitle className="text-lg capitalize">{setting.key.replace(/_/g, ' ')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm font-medium">{setting.value}</p>
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span>Type: {setting.type}</span>
                  <span>·</span>
                  <span>{setting.isPublic ? 'Public' : 'Private'}</span>
                  {setting.description ? (
                    <>
                      <span>·</span>
                      <span>{setting.description}</span>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="md:col-span-2">
            <CardContent className="py-12 text-center text-muted-foreground">
              No settings configured yet.
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
