'use client';

import Link from 'next/link';
import { Compass } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@/lib/utils';

interface EmptyCartStateProps {
  onContinue: () => void;
  className?: string;
}

export function EmptyCartState({ onContinue, className }: EmptyCartStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-12 text-center', className)}>
      <div className="relative mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-br from-joy-50 to-surface-mist">
        <div
          className="absolute inset-0 rounded-full opacity-[0.04]"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, hsl(var(--surface-ink)) 0, hsl(var(--surface-ink)) 1px, transparent 1px, transparent 24px)',
          }}
          aria-hidden
        />
        <Compass className="h-14 w-14 text-joy-500/35" strokeWidth={1.25} aria-hidden />
      </div>
      <h3 className="font-display text-xl font-bold text-surface-ink">Your Journey Awaits</h3>
      <p className="mt-2 max-w-xs text-base text-muted-foreground">
        Your shopping bag is waiting for its first adventure.
      </p>
      <Button
        asChild
        size="lg"
        className="mt-8 min-h-11 bg-spark-500 hover:bg-spark-600"
        onClick={onContinue}
      >
        <Link href="/products">Continue Exploring</Link>
      </Button>
    </div>
  );
}
