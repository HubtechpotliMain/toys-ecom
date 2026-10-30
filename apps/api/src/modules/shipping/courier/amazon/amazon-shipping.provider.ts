import { Injectable } from '@nestjs/common';
import { AmazonShippingClient } from './amazon-shipping.client';
import {
  AMAZON_DEFAULT_WEIGHT_POLICY,
  AMAZON_QUOTE_TTL_MINUTES,
  buildPurchaseRequest,
  buildRatesRequest,
  looksLikeFormat,
  parsePurchaseResponse,
  parseRatesResponse,
  parseTrackingResponse,
  preflightProblems,
  type AmazonRate,
} from './amazon-mapper';
import { CourierSettingsService } from '../courier-settings.service';
import {
  OutcomeUncertainError,
  ProviderRejectedError,
  type BookingContext,
  type BookingOutcome,
  type ProviderCapabilities,
  type ProviderStatus,
  type RateFetchResult,
  type ShipmentInput,
  type ShippingProvider,
  type ShippingRate,
  type TrackingSnapshot,
} from '../provider.types';

const CAPABILITIES: ProviderCapabilities = {
  rates: true,
  booking: true,
  // purchaseShipment returns the label in the same response.
  labelOnBooking: true,
  labelFormats: ['PDF', 'PNG', 'ZPL'],
  tracking: true,
  // Amazon offers push notifications, but they need an AWS-side destination
  // (SQS/EventBridge) that this deployment does not have. We poll instead.
  trackingPush: false,
  cancel: true,
  // The v2 API has no pickup-scheduling operation; pickup is arranged by Amazon from the booking.
  pickupScheduling: false,
  cod: true,
  prepaid: true,
  // Amazon: "Each shipment supports only one package".
  maxPackagesPerShipment: 1,
  quoteTtlMinutes: AMAZON_QUOTE_TTL_MINUTES,
  rebookAfterCancel: true,
};

@Injectable()
export class AmazonShippingProvider implements ShippingProvider {
  readonly key = 'amazon_shipping' as const;
  readonly displayName = 'Amazon Shipping';
  readonly capabilities = CAPABILITIES;

  constructor(
    private readonly client: AmazonShippingClient,
    private readonly settings: CourierSettingsService,
  ) {}

  async describe(): Promise<ProviderStatus> {
    const row = await this.settings.get(this.key);
    const env = this.client.environment;
    const missing = this.client.missingConfig();
    const verified =
      Boolean(row.lastVerifiedAt) && row.verifiedEnvironment === env && missing.length === 0;

    const blockers: string[] = [];
    if (missing.length) blockers.push(`Missing environment variables: ${missing.join(', ')}.`);
    if (!missing.length && !verified) {
      blockers.push(
        row.lastVerifiedAt && row.verifiedEnvironment !== env
          ? `Last verified against ${row.verifiedEnvironment}, but the API is now set to ${env}. Run "Test connection" again.`
          : 'Not verified. Run "Test connection" with a probe PIN code to confirm the Shipping API role is granted.',
      );
    }
    if (row.lastError) blockers.push(`Last error: ${row.lastError}`);

    return {
      provider: this.key,
      displayName: this.displayName,
      configured: missing.length === 0,
      enabled: row.enabled,
      environment: env,
      verified,
      requiresVerification: true,
      blockers,
      capabilities: CAPABILITIES,
      weightPolicy: await this.settings.weightPolicy(this.key, AMAZON_DEFAULT_WEIGHT_POLICY),
    };
  }

  async getRates(input: ShipmentInput): Promise<RateFetchResult> {
    const problems = preflightProblems(input);
    if (problems.length) throw new ProviderRejectedError(problems.join(' '), 'AMAZON_PREFLIGHT');

    const policy = await this.settings.weightPolicy(this.key, AMAZON_DEFAULT_WEIGHT_POLICY);
    const res = await this.client.request({
      method: 'POST',
      path: '/shipping/v2/shipments/rates',
      body: buildRatesRequest(input),
      retries: 2,
    });
    const parsed = parseRatesResponse(res.data, input, policy);
    await this.settings.recordSuccess(this.key, this.client.environment, { verify: true });
    return {
      rates: parsed.rates.map(({ rate, amazon }) => ({
        ...rate,
        providerRequestRef: parsed.requestToken,
        providerRateRef: amazon.rateId ?? null,
        rawRate: amazon,
      })),
      ineligible: parsed.ineligible,
      raw: res.data,
    };
  }

  async book(input: ShipmentInput, rate: ShippingRate, ctx: BookingContext): Promise<BookingOutcome> {
    if (!ctx.providerRequestRef || !ctx.providerRateRef) {
      throw new ProviderRejectedError('This quote has no Amazon rate reference; fetch rates again.', 'AMAZON_NO_RATE_REF');
    }
    const body = buildPurchaseRequest({
      requestToken: ctx.providerRequestRef,
      rateId: ctx.providerRateRef,
      amazonRate: ctx.rawRate as AmazonRate,
      isCod: input.isCod,
      preference: ctx.labelPreference,
    });
    if (!body) {
      throw new ProviderRejectedError('Amazon listed no label format for this rate; it cannot be booked.', 'AMAZON_NO_LABEL_SPEC');
    }

    // mutating + retries:0 — a replayed purchase could buy a second label.
    const res = await this.client.request({
      method: 'POST',
      path: '/shipping/v2/shipments',
      body,
      retries: 0,
      mutating: true,
    });

    let parsed;
    try {
      parsed = parsePurchaseResponse(res.data);
    } catch (err) {
      // Amazon answered 2xx but without a shipment id: money may have moved.
      throw new OutcomeUncertainError(err instanceof Error ? err.message : 'Unreadable Amazon purchase response.', err);
    }

    // The shipment exists at Amazon from here on. A label that does not look like
    // the format Amazon claimed is dropped (never stored, never "fixed") and
    // flagged, so the booking is kept and the label can be re-fetched — the
    // alternative, throwing, would invite a second purchase.
    const unreadable = parsed.documents.filter((d) => !looksLikeFormat(d.format, d.content)).map((d) => `${d.type}/${d.format}`);
    const documents = parsed.documents.filter((d) => looksLikeFormat(d.format, d.content));

    await this.settings.recordSuccess(this.key, this.client.environment);
    return {
      providerShipmentId: parsed.shipmentId,
      trackingId: parsed.trackingId,
      carrierId: rate.courierId,
      carrierName: rate.courierName,
      confirmedTotal: parsed.confirmedTotal,
      documents,
      raw: {
        shipmentId: parsed.shipmentId,
        trackingId: parsed.trackingId,
        ...(unreadable.length ? { labelProblem: `Unreadable document(s) from Amazon: ${unreadable.join(', ')}` } : {}),
      },
    };
  }

  /** Re-downloads a label from Amazon (used only if our stored copy is lost). */
  async fetchDocuments(
    providerShipmentId: string,
    packageClientReferenceId: string,
    format: 'PDF' | 'PNG' | 'ZPL',
  ): Promise<Array<{ type: string; format: 'PDF' | 'PNG' | 'ZPL'; content: Buffer }>> {
    const res = await this.client.request<{ payload?: unknown }>({
      method: 'GET',
      path: `/shipping/v2/shipments/${encodeURIComponent(providerShipmentId)}/documents`,
      query: { packageClientReferenceId, format },
    });
    const p = ((res.data as { payload?: unknown }).payload ?? res.data) as {
      packageDocumentDetail?: { packageDocuments?: Array<{ type?: string; format?: string; contents?: string }> };
    };
    return (p.packageDocumentDetail?.packageDocuments ?? [])
      .filter((d) => d.contents && d.format && d.type)
      .map((d) => ({ type: d.type!, format: d.format as 'PDF' | 'PNG' | 'ZPL', content: Buffer.from(d.contents!, 'base64') }));
  }

  async track(ref: { trackingId: string; carrierId: string | null }): Promise<TrackingSnapshot> {
    const res = await this.client.request({
      method: 'GET',
      path: '/shipping/v2/tracking',
      query: { trackingId: ref.trackingId, carrierId: ref.carrierId ?? 'ATS' },
    });
    return parseTrackingResponse(res.data, ref.trackingId);
  }

  async cancel(ref: { providerShipmentId: string }): Promise<void> {
    await this.client.request({
      method: 'PUT',
      path: `/shipping/v2/shipments/${encodeURIComponent(ref.providerShipmentId)}/cancel`,
      retries: 0,
      mutating: true,
    });
    await this.settings.recordSuccess(this.key, this.client.environment);
  }

  async testConnection(probe?: ShipmentInput) {
    const missing = this.client.missingConfig();
    if (missing.length) {
      return { ok: false, verified: false, message: `Missing environment variables: ${missing.join(', ')}.` };
    }
    try {
      await this.client.getAccessToken(true);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Amazon login failed.';
      await this.settings.recordFailure(this.key, message);
      return { ok: false, verified: false, message };
    }
    if (!probe) {
      return {
        ok: true,
        verified: false,
        message:
          'Amazon accepted the credentials. The Shipping API itself is not proven yet — run the test again with a probe PIN code to fetch a real rate.',
      };
    }
    try {
      const out = await this.getRates(probe); // marks verified on success
      return {
        ok: true,
        verified: true,
        message: `Rates call succeeded against ${this.client.environment} (${out.rates.length} service${out.rates.length === 1 ? '' : 's'} returned).${this.client.environment === 'sandbox' ? ' Sandbox data is test data, not real prices.' : ''}`,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Rates call failed.';
      await this.settings.recordFailure(this.key, message);
      return { ok: false, verified: false, message };
    }
  }
}
