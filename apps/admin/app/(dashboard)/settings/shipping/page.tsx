'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { shippingApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

interface PickupLocation {
  id: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  active: boolean;
}

interface IntegrationHealth {
  configured: boolean;
  authenticated: boolean;
  pickupLocations: PickupLocation[];
  activePickupLocationCount: number;
  configuredPickupLocation: string | null;
  resolvedPickupLocation: string | null;
  resolvedFrom: string;
  webhookSecretConfigured: boolean;
  errors: Array<{ check: string; code: string; message: string }>;
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail?: string }) {
  return (
    <div className="flex items-start gap-2 py-1.5">
      {ok ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
      ) : (
        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
      )}
      <div className="text-sm">
        <p className={ok ? '' : 'font-medium text-destructive'}>{label}</p>
        {detail ? <p className="text-muted-foreground">{detail}</p> : null}
      </div>
    </div>
  );
}

/**
 * Shiprocket integration health.
 *
 * Reports credentials, authentication, the account's pickup addresses and
 * which one shipments will be created from — each separately, because that is
 * what tells an operator which thing to fix. The API returns no credentials and
 * no auth token, so nothing here can leak one.
 */
export default function SettingsShippingPage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.shipping.integrationHealth(),
    queryFn: async () => (await shippingApi.integrationHealth()) as unknown as IntegrationHealth,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Shipping Settings"
        description="Shiprocket connection, pickup addresses, and fulfillment defaults."
        actions={
          <Button variant="outline" size="sm" loading={isFetching} onClick={() => void refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden />
            Re-check
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : isLoading || !data ? (
        <Card>
          <CardContent className="py-8 text-sm text-muted-foreground">
            Checking the Shiprocket connection…
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Shiprocket integration</CardTitle>
            </CardHeader>
            <CardContent className="divide-y">
              <Check
                ok={data.configured}
                label="Credentials configured"
                detail={
                  data.configured
                    ? 'SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD are set on the API service.'
                    : 'Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD on the API service.'
                }
              />
              <Check
                ok={data.authenticated}
                label="Authentication"
                detail={
                  data.authenticated
                    ? 'Signed in to Shiprocket successfully.'
                    : 'Shiprocket rejected the configured credentials.'
                }
              />
              <Check
                ok={data.activePickupLocationCount > 0}
                label="Pickup addresses"
                detail={`${data.activePickupLocationCount} active of ${data.pickupLocations.length} on the account.`}
              />
              <Check
                ok={Boolean(data.resolvedPickupLocation)}
                label="Pickup location selection"
                detail={
                  data.resolvedPickupLocation
                    ? `Shipments will be created from "${data.resolvedPickupLocation}" (selected by: ${data.resolvedFrom}).`
                    : 'No valid pickup location could be selected — shipments will fail until this is fixed.'
                }
              />
              <Check
                ok={data.webhookSecretConfigured}
                label="Webhook signing secret"
                detail={
                  data.webhookSecretConfigured
                    ? 'Tracking webhooks are signature-verified.'
                    : 'SHIPROCKET_WEBHOOK_SECRET is not set — tracking webhooks are rejected, so order status will not update automatically.'
                }
              />
            </CardContent>
          </Card>

          {data.errors.length > 0 ? (
            <Card className="border-destructive/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-4 w-4" aria-hidden />
                  Needs attention
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.errors.map((e) => (
                  <div key={e.check} className="text-sm">
                    <p className="font-medium">{e.message}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{e.code}</span> · check: {e.check}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>Pickup addresses on this Shiprocket account</CardTitle>
            </CardHeader>
            <CardContent>
              {data.pickupLocations.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  None. Add and verify a pickup address in Shiprocket under Settings → Company →
                  Pickup Addresses, then re-check.
                </p>
              ) : (
                <ul className="divide-y">
                  {data.pickupLocations.map((loc) => (
                    <li key={loc.id} className="flex items-start justify-between gap-4 py-3">
                      <div className="text-sm">
                        {/* The nickname is the only value Shiprocket matches on, so it leads. */}
                        <p className="font-mono font-medium">{loc.name}</p>
                        <p className="text-muted-foreground">
                          {[loc.address, loc.city, loc.state, loc.pincode]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {loc.name === data.resolvedPickupLocation ? (
                          <span className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            In use
                          </span>
                        ) : null}
                        <span
                          className={
                            'rounded-full px-2 py-0.5 text-xs font-medium ' +
                            (loc.active
                              ? 'bg-muted text-muted-foreground'
                              : 'bg-destructive/10 text-destructive')
                          }
                        >
                          {loc.active ? 'Active' : 'Not verified'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-4 text-xs text-muted-foreground">
                To pin a specific address, set <code className="font-mono">
                  SHIPROCKET_PICKUP_LOCATION
                </code>{' '}
                on the API service to one of the names above, exactly. With a single active address
                it is selected automatically and the variable is optional.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
