import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { formatDateTime } from '@/lib/utils';

interface RefundStatusCardProps {
  refund: {
    id: string;
    amount: string;
    status: string;
    processedAt: string | null;
  };
}

export function RefundStatusCard({ refund }: RefundStatusCardProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Refund status</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p><span className="text-muted-foreground">Amount:</span> ₹{refund.amount}</p>
        <p className="capitalize"><span className="text-muted-foreground">Status:</span> {refund.status}</p>
        {refund.processedAt && (
          <p><span className="text-muted-foreground">Processed:</span> {formatDateTime(refund.processedAt)}</p>
        )}
      </CardContent>
    </Card>
  );
}
