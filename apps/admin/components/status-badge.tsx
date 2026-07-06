import { Badge } from '@repo/ui/badge';
import { getStatusColor } from '@/lib/utils';

interface StatusBadgeProps {
  status: string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <Badge variant={getStatusColor(status)} className="capitalize">
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}
