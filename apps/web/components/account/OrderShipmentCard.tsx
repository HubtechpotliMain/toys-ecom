import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Truck } from 'lucide-react';
import type { OrderDetail } from '@/lib/api-types';

interface OrderShipmentCardProps {
  shipment: NonNullable<OrderDetail['shipment']>;
}

export function OrderShipmentCard({ shipment }: OrderShipmentCardProps) {
  if (!shipment.awbCode && !shipment.courierName) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Truck className="h-4 w-4" />
          Shipment
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {shipment.courierName && (
          <p><span className="text-muted-foreground">Courier:</span> {shipment.courierName}</p>
        )}
        {shipment.awbCode && (
          <p><span className="text-muted-foreground">AWB:</span> {shipment.awbCode}</p>
        )}
        {shipment.trackingUrl && (
          <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Track on Shiprocket
          </a>
        )}
      </CardContent>
    </Card>
  );
}
