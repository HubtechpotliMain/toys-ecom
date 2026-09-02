'use client';

import { getCmsPublishLabel, type CmsEntityKind } from '@repo/types';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';

interface PublishingControlsProps {
  kind: CmsEntityKind;
  isActive?: boolean;
  isPublished?: boolean;
  status?: string;
  onPublish?: () => void;
  onUnpublish?: () => void;
  publishPending?: boolean;
  unpublishPending?: boolean;
  publicUrl?: string;
}

export function PublishingControls({
  kind,
  isActive,
  isPublished,
  status,
  onPublish,
  onUnpublish,
  publishPending,
  unpublishPending,
  publicUrl,
}: PublishingControlsProps) {
  const label = getCmsPublishLabel(kind, { isActive, isPublished, status });
  const isLive =
    kind === 'policy' ? Boolean(isActive) : kind === 'blog' ? Boolean(isPublished) : status === 'published' && Boolean(isPublished);

  return (
    <div className="space-y-3 rounded-md border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label>Status</Label>
        <Badge variant={isLive ? 'default' : 'secondary'}>{label}</Badge>
      </div>
      {publicUrl ? (
        <p className="text-xs text-muted-foreground">
          Public URL: <span className="font-mono">{publicUrl}</span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {onPublish ? (
          <Button type="button" size="sm" disabled={publishPending || isLive} onClick={onPublish}>
            {publishPending ? 'Publishing…' : 'Publish'}
          </Button>
        ) : null}
        {onUnpublish ? (
          <Button type="button" size="sm" variant="outline" disabled={unpublishPending || !isLive} onClick={onUnpublish}>
            {unpublishPending ? 'Unpublishing…' : 'Unpublish'}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
