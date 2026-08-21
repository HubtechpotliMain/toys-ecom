import { Skeleton } from '@repo/ui/skeleton';

export default function AuthLoading() {
  return (
    <div className="space-y-4 rounded-friendly border border-border bg-card p-6">
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
