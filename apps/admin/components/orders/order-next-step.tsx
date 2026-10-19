import { AlertTriangle, ArrowRight, CircleCheck, Info } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import type { OrderDetail } from '@/lib/api';
import { presentNextAction } from './order-status-model';

export interface NextStepHandlers {
  /** Only actions with a handler render a button — never a button that does nothing. */
  begin_processing?: () => void;
  create_shipment?: () => void;
  print_label?: () => void;
  mark_shipped?: () => void;
  track_shipment?: () => void;
  verify_payment?: () => void;
  investigate_payment_failure?: () => void;
  record_cod_collection?: () => void;
}

const BUTTON_LABEL: Record<keyof NextStepHandlers, string> = {
  begin_processing: 'Start packing',
  create_shipment: 'Create shipment',
  print_label: 'Generate label',
  mark_shipped: 'Mark shipped',
  track_shipment: 'Open tracking',
  verify_payment: 'Review payment',
  investigate_payment_failure: 'Review payment',
  record_cod_collection: 'Record collection',
};

/** The one thing to do next on this order, as decided by the API's fulfillment policy. */
export function OrderNextStep({
  order,
  handlers,
  busy,
}: {
  order: OrderDetail;
  handlers: NextStepHandlers;
  busy?: boolean;
}) {
  const f = order.fulfillment;
  if (!f) return null;
  const action = presentNextAction(f.nextAction);
  const blocked = Boolean(f.blocker) && !['cancelled', 'refunded', 'returns'].includes(f.stage);
  const handler = handlers[f.nextAction as keyof NextStepHandlers];
  const Icon = blocked ? AlertTriangle : f.nextAction === 'none' ? CircleCheck : Info;

  return (
    <div
      role="status"
      className={cn(
        'mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border px-4 py-3',
        blocked
          ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-50'
          : 'border-black/[0.08] bg-card',
      )}
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', blocked ? 'text-amber-600' : 'text-muted-foreground')} aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-semibold">Next step: {action.label}</p>
          <p className="text-sm text-muted-foreground">
            {f.blocker ? f.blocker.message : f.eligible ? 'Payment cleared — this order is in the fulfillment queue.' : stageLine(f.stage)}
            {blocked ? ' Fulfillment actions are disabled until this is resolved.' : ''}
          </p>
        </div>
      </div>
      {handler ? (
        <Button size="sm" onClick={handler} disabled={busy}>
          {BUTTON_LABEL[f.nextAction as keyof NextStepHandlers]}
          <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden />
        </Button>
      ) : null}
    </div>
  );
}

function stageLine(stage: string) {
  switch (stage) {
    case 'in_transit':
      return 'With the courier.';
    case 'delivered':
      return 'Delivered.';
    default:
      return '';
  }
}
