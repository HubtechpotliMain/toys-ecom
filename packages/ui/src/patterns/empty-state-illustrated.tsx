'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '../components/button';

export interface EmptyStateIllustratedProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  illustration?: ReactNode;
  primaryAction?: { label: string; onClick?: () => void; href?: string };
  secondaryAction?: { label: string; onClick?: () => void; href?: string };
}

export function EmptyStateIllustrated({
  title,
  description,
  icon: Icon,
  illustration,
  primaryAction,
  secondaryAction,
}: EmptyStateIllustratedProps) {
  return (
    <div className="flex flex-col items-center py-16 text-center">
      {illustration ??
        (Icon && (
          <div className="mb-4 rounded-full bg-surface-mist p-4">
            <Icon className="h-8 w-8 text-muted-foreground" />
          </div>
        ))}
      <h3 className="text-section-title">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-body-sm text-muted-foreground">{description}</p>}
      {(primaryAction || secondaryAction) && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {primaryAction && (
            <Button className="bg-joy-700 hover:bg-joy-600" onClick={primaryAction.onClick} asChild={!!primaryAction.href}>
              {primaryAction.href ? <a href={primaryAction.href}>{primaryAction.label}</a> : primaryAction.label}
            </Button>
          )}
          {secondaryAction && (
            <Button variant="outline" onClick={secondaryAction.onClick} asChild={!!secondaryAction.href}>
              {secondaryAction.href ? (
                <a href={secondaryAction.href}>{secondaryAction.label}</a>
              ) : (
                secondaryAction.label
              )}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
