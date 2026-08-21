import { Skeleton } from '@repo/ui/skeleton';

export default function CheckoutLoading() {
  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-friendly" />
        ))}
      </div>
      <div className="lg:col-span-1">
        <Skeleton className="h-80 w-full rounded-friendly" />
      </div>
    </div>
  );
}
