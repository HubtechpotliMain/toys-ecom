import Link from 'next/link';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';

export function ReturnsEmpty() {
  return (
    <EmptyStateIllustrated
      title="No returns yet"
      description="When you request a return, it will appear here."
      primaryAction={{ label: 'View orders', href: '/account/orders' }}
    />
  );
}
