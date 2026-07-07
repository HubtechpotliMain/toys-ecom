'use client';

import { Button } from '@repo/ui/button';

interface CompareDiffControlsProps {
  showDiffOnly: boolean;
  onToggle: (v: boolean) => void;
}

export function CompareDiffControls({ showDiffOnly, onToggle }: CompareDiffControlsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant={showDiffOnly ? 'default' : 'outline'} onClick={() => onToggle(true)}>
        Show differences only
      </Button>
      <Button size="sm" variant={!showDiffOnly ? 'default' : 'outline'} onClick={() => onToggle(false)}>
        Show all
      </Button>
    </div>
  );
}
