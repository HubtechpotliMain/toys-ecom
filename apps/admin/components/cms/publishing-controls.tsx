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
  /**
   * Why publishing is not possible yet, or undefined when it is.
   *
   * This control previously offered an always-enabled Publish button whenever
   * an `onPublish` handler was passed, so on a create page it invited the
   * operator to publish a record that did not exist. Callers now state the
   * precondition and the reason is shown instead of failing at the API.
   */
  publishBlockedReason?: string;
  canUnpublish?: boolean;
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
  publishBlockedReason,
  canUnpublish,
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
          <Button
            type="button"
            size="sm"
            disabled={publishPending || isLive || Boolean(publishBlockedReason)}
            onClick={onPublish}
          >
            {publishPending ? 'Publishing…' : 'Publish'}
          </Button>
        ) : null}
        {onUnpublish ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={unpublishPending || !isLive || canUnpublish === false}
            onClick={onUnpublish}
          >
            {unpublishPending ? 'Unpublishing…' : 'Unpublish'}
          </Button>
        ) : null}
      </div>
      {!isLive && publishBlockedReason ? (
        <p className="text-xs text-muted-foreground">{publishBlockedReason}</p>
      ) : null}
    </div>
  );
}
