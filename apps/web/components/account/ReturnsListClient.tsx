'use client';

import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { useReturns } from '@/hooks/use-returns';
import { ReturnCard } from './ReturnCard';
import { ReturnsEmpty } from './ReturnsEmpty';
import { LoadingRows } from '@/components/common/LoadingRows';

export function ReturnsListClient() {
  const { data: returns, isLoading } = useReturns();

  return (
    <div>
      <div className="mb-6 flex justify-end">
        <Button asChild><Link href="/account/returns/new">New return</Link></Button>
      </div>
      {isLoading ? (
        <LoadingRows rows={2} />
      ) : returns?.length ? (
        <div className="space-y-3">
          {returns.map((r) => <ReturnCard key={r.id} item={r} />)}
        </div>
      ) : (
        <ReturnsEmpty />
      )}
    </div>
  );
}
