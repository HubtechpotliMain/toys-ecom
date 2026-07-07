import * as React from 'react';
import { cn } from '../lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './card';

export interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  description?: string;
}

export function GlassCard({ title, description, className, children, ...props }: GlassCardProps) {
  return (
    <Card
      className={cn(
        'border-white/20 bg-white/70 shadow-sm backdrop-blur-[12px] dark:border-white/10 dark:bg-black/40',
        className,
      )}
      {...props}
    >
      {(title || description) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}
