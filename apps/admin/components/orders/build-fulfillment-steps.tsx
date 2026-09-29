import { ExternalLink } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { FulfillmentStep } from './fulfillment-stepper';

interface Courier {
  courier_company_id: number;
  courier_name: string;
  rate: number;
  etd?: string;
}

/** The subset of a react-query mutation this builder actually reads. */
interface StepMutation<TVariables = void> {
  isPending: boolean;
  mutate: (variables: TVariables) => void;
}

/** Everything the fulfillment pipeline needs to know to render its 7 steps. */
export interface FulfillmentStepsInput {
  warehouseAllocated: boolean;
  warehouseLabel: string;
  packStarted: boolean;
  packCompleted: boolean;
  shipmentCreated: boolean;
  awbAssigned: boolean;
  labelGenerated: boolean;
  markedShipped: boolean;
  courierName?: string;
  awbCode?: string;
  labelUrl?: string;
  trackingUrl?: string;
  couriers: Courier[];
  /** Shipping-readiness panel rendered inside the "Create shipment" step. */
  shipmentExtra?: React.ReactNode;
  /** Whether the resolved package is complete enough to create a shipment. */
  shipmentReady: boolean;
  selectedCourierId: number | null;
  onSelectCourier: (id: number) => void;
  onDownloadPackingSlip: () => void;
  allocateMutation: StepMutation;
  startPackMutation: StepMutation;
  completePackMutation: StepMutation;
  createShipmentMutation: StepMutation;
  assignAwbMutation: StepMutation<number>;
  labelMutation: StepMutation;
  markShippedMutation: StepMutation;
}

/**
 * Builds the Flipkart/Amazon-style sequential fulfillment pipeline: allocate →
 * pack → ship → deliver. Each step's `state` is derived from real order/
 * shipment/packing-job data (see the page for how those booleans are
 * computed) rather than tracked separately, so the UI can never drift out of
 * sync with what actually happened on the backend.
 */
export function buildFulfillmentSteps(input: FulfillmentStepsInput): FulfillmentStep[] {
  const {
    warehouseAllocated,
    warehouseLabel,
    packStarted,
    packCompleted,
    shipmentCreated,
    awbAssigned,
    labelGenerated,
    markedShipped,
    courierName,
    awbCode,
    labelUrl,
    trackingUrl,
    couriers,
    shipmentExtra,
    shipmentReady,
    selectedCourierId,
    onSelectCourier,
    onDownloadPackingSlip,
    allocateMutation,
    startPackMutation,
    completePackMutation,
    createShipmentMutation,
    assignAwbMutation,
    labelMutation,
    markShippedMutation,
  } = input;

  return [
    {
      key: 'allocate',
      title: 'Allocate warehouse',
      state: warehouseAllocated ? 'done' : 'current',
      meta: warehouseAllocated ? (
        <span>Reserved at <span className="font-medium text-foreground">{warehouseLabel}</span></span>
      ) : (
        'Reserves stock for this order at the nearest warehouse.'
      ),
      action: !warehouseAllocated ? (
        <Button size="sm" loading={allocateMutation.isPending} onClick={() => allocateMutation.mutate()}>
          Allocate warehouse
        </Button>
      ) : null,
    },
    {
      key: 'pack-start',
      title: 'Start packing',
      state: packStarted ? 'done' : warehouseAllocated ? 'current' : 'upcoming',
      meta: packStarted ? 'Packing job opened for this order.' : 'Opens a packing job and moves the order to Processing.',
      action:
        !packStarted && warehouseAllocated ? (
          <Button size="sm" loading={startPackMutation.isPending} onClick={() => startPackMutation.mutate()}>
            Start packing
          </Button>
        ) : null,
    },
    {
      key: 'pack-complete',
      title: 'Complete packing',
      state: packCompleted ? 'done' : packStarted ? 'current' : 'upcoming',
      meta: packCompleted ? (
        'Quality-checked and packed.'
      ) : packStarted ? (
        <button type="button" onClick={onDownloadPackingSlip} className="text-primary hover:underline">
          Download packing slip
        </button>
      ) : (
        'Confirms items are packed and quality-checked.'
      ),
      // Warehouse staff weigh and measure the parcel while it is in front of
      // them, so the package form belongs here as well as at "Create shipment".
      extra: packStarted && !packCompleted ? shipmentExtra : null,
      action:
        packStarted && !packCompleted ? (
          <Button size="sm" loading={completePackMutation.isPending} onClick={() => completePackMutation.mutate()}>
            Complete packing
          </Button>
        ) : null,
    },
    {
      key: 'shipment',
      title: 'Create shipment',
      state: shipmentCreated ? 'done' : packCompleted ? 'current' : 'upcoming',
      meta: shipmentCreated ? 'Shipment record created with the courier partner.' : 'Registers this order with Shiprocket.',
      extra: shipmentCreated ? null : shipmentExtra,
      action:
        packCompleted && !shipmentCreated ? (
          <Button
            size="sm"
            loading={createShipmentMutation.isPending}
            // Disabled until the resolver reports a complete package, so the
            // admin gets the inline form above rather than a failed API call.
            disabled={!shipmentReady}
            onClick={() => createShipmentMutation.mutate()}
          >
            Create shipment
          </Button>
        ) : null,
    },
    {
      key: 'awb',
      title: 'Assign courier (AWB)',
      state: awbAssigned ? 'done' : shipmentCreated ? 'current' : 'upcoming',
      meta: awbAssigned ? (
        <span>
          <span className="font-medium text-foreground">{courierName ?? 'Courier'}</span>
          {' · AWB '}
          <span className="font-mono">{awbCode}</span>
        </span>
      ) : (
        'Pick a courier and rate to generate the AWB.'
      ),
      extra:
        shipmentCreated && !awbAssigned && couriers.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {couriers.slice(0, 8).map((c) => (
              <button
                key={c.courier_company_id}
                type="button"
                onClick={() => onSelectCourier(c.courier_company_id)}
                className={
                  'rounded-md border px-3 py-1.5 text-sm transition-colors ' +
                  (selectedCourierId === c.courier_company_id
                    ? 'border-primary bg-primary/10 font-medium text-primary'
                    : 'border-input hover:bg-accent')
                }
              >
                {c.courier_name} · ₹{c.rate}
                {c.etd ? ` · ${c.etd}` : ''}
              </button>
            ))}
          </div>
        ) : shipmentCreated && !awbAssigned ? (
          <p className="text-sm text-muted-foreground">Fetching courier rates…</p>
        ) : null,
      action:
        shipmentCreated && !awbAssigned ? (
          <Button
            size="sm"
            loading={assignAwbMutation.isPending}
            disabled={!selectedCourierId}
            onClick={() => selectedCourierId && assignAwbMutation.mutate(selectedCourierId)}
          >
            Assign AWB
          </Button>
        ) : null,
    },
    {
      key: 'label',
      title: 'Generate shipping label',
      state: labelGenerated ? 'done' : awbAssigned ? 'current' : 'upcoming',
      meta: labelGenerated ? (
        <a href={labelUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          Open label <ExternalLink className="h-3 w-3" />
        </a>
      ) : (
        'Printable courier label for this shipment.'
      ),
      action:
        awbAssigned && !labelGenerated ? (
          <Button size="sm" loading={labelMutation.isPending} onClick={() => labelMutation.mutate()}>
            Generate label
          </Button>
        ) : null,
    },
    {
      key: 'shipped',
      title: 'Mark shipped',
      state: markedShipped ? 'done' : awbAssigned ? 'current' : 'upcoming',
      meta: markedShipped ? (
        trackingUrl ? (
          <a href={trackingUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            Track shipment <ExternalLink className="h-3 w-3" />
          </a>
        ) : (
          'Handed off to the courier.'
        )
      ) : (
        'Hands the package off to the courier and notifies the customer.'
      ),
      action:
        awbAssigned && !markedShipped ? (
          <Button size="sm" loading={markShippedMutation.isPending} onClick={() => markShippedMutation.mutate()}>
            Mark shipped
          </Button>
        ) : null,
    },
  ];
}
