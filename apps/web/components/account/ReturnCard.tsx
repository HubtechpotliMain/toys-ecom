import Link from 'next/link';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent } from '@repo/ui/card';
import { formatDateTime } from '@/lib/utils';
import type { ReturnSummary } from '@repo/types';

interface ReturnCardProps {
  item: ReturnSummary;
}

export function ReturnCard({ item }: ReturnCardProps) {
  return (
    <Link href={`/account/returns/${item.id}`}>
      <Card className="transition-shadow hover:shadow-md">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
          <div>
            <p className="font-medium">Return for #{item.orderNumber}</p>
            <p className="text-sm text-muted-foreground">{formatDateTime(item.createdAt)}</p>
          </div>
          <Badge className="capitalize">{item.status}</Badge>
        </CardContent>
      </Card>
    </Link>
  );
}
