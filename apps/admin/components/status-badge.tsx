import { Badge } from '@repo/ui/badge';
import { getStatusColor } from '@/lib/utils';

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  return (
    <Badge variant={getStatusColor(status)} className="gap-1.5 whitespace-nowrap capitalize">
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}
