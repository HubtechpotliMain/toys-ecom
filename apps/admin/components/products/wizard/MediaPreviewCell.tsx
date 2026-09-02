'use client';

import { useState } from 'react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';

type MediaPreviewCellProps = {
  url?: string | null;
  assetId: string;
  onRetry?: () => void;
  className?: string;
};

const DEBUG_MEDIA = process.env.NODE_ENV === 'development';

export function MediaPreviewCell({ url, assetId, onRetry, className }: MediaPreviewCellProps) {
  const [broken, setBroken] = useState(false);

  if (!url) {
    return (
      <div
        className={cn(
          'flex aspect-square flex-col items-center justify-center gap-2 rounded bg-muted p-2 text-center text-xs',
          className,
        )}
      >
        <p className="text-muted-foreground">Image preview failed</p>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        {DEBUG_MEDIA ? (
          <p className="break-all text-[10px] text-muted-foreground">Asset: {assetId}</p>
        ) : null}
      </div>
    );
  }

  if (broken) {
    return (
      <div
        className={cn(
          'flex aspect-square flex-col items-center justify-center gap-2 rounded bg-muted p-2 text-center text-xs',
          className,
        )}
      >
        <p className="text-muted-foreground">Image preview failed</p>
        {onRetry ? (
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => setBroken(false)}>
            Try again
          </Button>
        ) : null}
        {DEBUG_MEDIA ? (
          <>
            <p className="break-all text-[10px] text-muted-foreground">Asset: {assetId}</p>
            <p className="break-all text-[10px] text-muted-foreground">{url}</p>
          </>
        ) : null}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className={cn('aspect-square w-full rounded object-cover', className)}
      onError={() => setBroken(true)}
    />
  );
}
