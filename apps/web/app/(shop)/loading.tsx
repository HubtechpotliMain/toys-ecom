import { Skeleton } from '@repo/ui/skeleton';

export default function HomeLoading() {
  return (
    <div className="space-y-8">
      <Skeleton className="aspect-[21/9] w-full rounded-none" />
      <div className="container mx-auto space-y-12 px-4 py-8">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-friendly" />
          ))}
        </div>
        <Skeleton className="h-48 w-full rounded-friendly" />
        <div className="flex gap-4 overflow-hidden">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-72 w-64 shrink-0 rounded-friendly" />
          ))}
        </div>
      </div>
    </div>
  );
}
