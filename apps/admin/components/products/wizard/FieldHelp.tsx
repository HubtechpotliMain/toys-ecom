'use client';

import { HelpCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@repo/ui/tooltip';
import { cn } from '@repo/ui/utils';

export function FieldHelp({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className={cn(
              'inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:text-foreground',
              className,
            )}
            aria-label={title ?? 'What is this?'}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs text-xs leading-relaxed" side="top">
          {title ? <p className="mb-1 font-semibold">{title}</p> : null}
          <div className="text-muted-foreground">{children}</div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function FieldLabel({
  children,
  required,
  help,
  helpTitle,
}: {
  children: React.ReactNode;
  required?: boolean;
  help?: React.ReactNode;
  helpTitle?: string;
}) {
  return (
    <label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
      <span>
        {children}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {help ? <FieldHelp title={helpTitle}>{help}</FieldHelp> : null}
    </label>
  );
}
