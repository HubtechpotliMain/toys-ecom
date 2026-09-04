'use client';

import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { WIZARD_STEP_LABELS, type WizardStepId } from './wizard-config';

export type ReviewItem = {
  step: WizardStepId;
  label?: string;
  status: 'ok' | 'warn' | 'missing';
  detail?: string;
};

export function ReviewModePanel({
  items,
  onJump,
  onPublish,
  publishDisabled,
  publishPending,
  publishLabel,
}: {
  items: ReviewItem[];
  onJump: (step: WizardStepId) => void;
  onPublish?: () => void;
  publishDisabled?: boolean;
  publishPending?: boolean;
  publishLabel?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Review Product</CardTitle>
        <p className="text-sm text-muted-foreground">
          Confirm every section before publishing. Jump to fix anything marked warning.
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.map((item) => (
          <button
            key={item.step}
            type="button"
            onClick={() => onJump(item.step)}
            className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2.5 text-left text-sm hover:bg-muted/50"
          >
            <span className="font-medium">{item.label ?? WIZARD_STEP_LABELS[item.step]}</span>
            <span className="flex items-center gap-2 text-xs">
              {item.detail ? <span className="text-muted-foreground">{item.detail}</span> : null}
              <span
                className={
                  item.status === 'ok'
                    ? 'text-emerald-600'
                    : item.status === 'warn'
                      ? 'text-amber-600'
                      : 'text-red-600'
                }
              >
                {item.status === 'ok' ? '✓' : item.status === 'warn' ? '⚠' : '○'}
              </span>
            </span>
          </button>
        ))}
        {onPublish ? (
          <div className="pt-3">
            <Button type="button" className="w-full" disabled={publishDisabled || publishPending} onClick={onPublish}>
              {publishPending ? 'Publishing…' : (publishLabel ?? 'Continue to Publish')}
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function PublishSuccessScreen({
  productName,
  viewHref,
  editHref,
  onUploadAnother,
}: {
  productName?: string;
  viewHref: string;
  editHref?: string;
  onUploadAnother: () => void;
}) {
  return (
    <Card className="mx-auto max-w-md text-center">
      <CardHeader>
        <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-xl text-white">
          ✓
        </div>
        <CardTitle className="text-xl">Product Published Successfully</CardTitle>
        {productName ? <p className="text-sm text-muted-foreground">{productName}</p> : null}
      </CardHeader>
      <CardContent className="flex flex-wrap justify-center gap-2">
        <Button type="button" asChild>
          <a href={viewHref}>View Product</a>
        </Button>
        {editHref ? (
          <Button type="button" variant="outline" asChild>
            <a href={editHref}>Continue Editing</a>
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={onUploadAnother}>
          Upload Another
        </Button>
      </CardContent>
    </Card>
  );
}
