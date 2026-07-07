'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Progress } from '@repo/ui/progress';
import { cn } from '@/lib/utils';
import { CheckCircle2, Circle } from 'lucide-react';

const CHECKLIST = [
  { key: 'profile', label: 'Complete profile', href: '/account/profile' },
  { key: 'phone', label: 'Add phone number', href: '/account/profile' },
  { key: 'address', label: 'Save an address', href: '/account/addresses' },
  { key: 'avatar', label: 'Upload avatar', href: '/account/profile' },
] as const;

interface AccountCompletionCardProps {
  completion: number;
  className?: string;
}

export function AccountCompletionCard({ completion, className }: AccountCompletionCardProps) {
  const doneCount = Math.round((completion / 100) * CHECKLIST.length);

  return (
    <Card className={cn(className)}>
      <CardHeader>
        <CardTitle className="text-base">Account completion</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Progress</span>
            <span className="font-medium">{completion}%</span>
          </div>
          <Progress value={completion} aria-label="Account completion" />
        </div>
        <ul className="space-y-2">
          {CHECKLIST.map((item, i) => {
            const done = i < doneCount;
            const Icon = done ? CheckCircle2 : Circle;
            return (
              <li key={item.key}>
                <Link href={item.href} className="flex items-center gap-2 text-sm hover:underline">
                  <Icon className={cn('h-4 w-4', done ? 'text-success' : 'text-muted-foreground')} />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
