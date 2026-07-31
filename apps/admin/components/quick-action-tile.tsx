import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@repo/ui/utils';

export interface QuickActionTileProps {
  href: string;
  label: string;
  icon: LucideIcon;
  className?: string;
}

export function QuickActionTile({ href, label, icon: Icon, className }: QuickActionTileProps) {
  return (
    <Link
      href={href}
      className={cn(
        'group flex flex-col items-start gap-3 rounded-[10px] border border-black/[0.04] bg-card p-4 shadow-soft transition-all hover:border-primary/30 hover:shadow-lift',
        className,
      )}
    >
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
        <Icon className="h-5 w-5" />
      </span>
      <span className="text-sm font-medium text-foreground">{label}</span>
    </Link>
  );
}
