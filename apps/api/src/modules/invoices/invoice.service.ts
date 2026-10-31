import { Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import {
  LEGACY_BUSINESS_IDENTITY,
  RETIRED_GSTINS,
  mentionsRetiredEntity,
  snapshotBusinessIdentity,
  type SellerSnapshot,
} from '@repo/types';
import { buildInvoiceModel, isValidGstin, stateCodeFromGstin } from './invoice-model';
import { renderInvoicePdf } from './invoice-pdf';
import { MediaStorageService } from '../media/media-storage.service';
import { OrdersRepository } from '../orders/orders.repository';
import { SettingsService } from '../settings/settings.service';
import { InvoicesRepository } from './invoices.repository';

/** Object-key prefix for invoice PDFs in R2. */
const INVOICE_PREFIX = 'invoices';

/**
 * Printed verbatim on every invoice.
 *
 * Deliberately generic and non-committal about the specifics of the returns
 * window, because the authoritative policy lives on the storefront and this
 * document must not contradict it or invent terms that were never agreed.
 */
const INVOICE_TERMS = [
  'This is a computer-generated tax invoice and does not require a physical signature.',
  'Goods sold are subject to the return and refund policy published on our website at the time of purchase.',
  'Please retain this invoice for warranty, return and exchange purposes.',
  'GST is charged as applicable under prevailing Indian tax rules and is included in the prices shown.',
];

/** Address block for the invoice, skipping fields the order did not record. */
function addressLines(addr: Record<string, string>): string[] {
  const cityState = [addr.city, addr.state].filter(Boolean).join(', ');
  return [
    addr.line1,
    addr.line2,
    addr.postalCode ? `${cityState} - ${addr.postalCode}` : cityState,
    addr.country && addr.country !== 'IN' ? addr.country : 'India',
  ].filter((line): line is string => Boolean(line && line.trim()));
}

function titleCase(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, ' ') : 'Pending';
}
/**
 * The supplier an already-issued invoice belongs to.
 *
 * Reads the snapshot written at issuance. A row without one (issued before
 * snapshots existed and not backfilled) is reproduced under the identity that
 * was in force then, keeping the GSTIN the row itself recorded — never the
 * current business identity.
 */
export function sellerForInvoice(invoice: {
  sellerSnapshot?: unknown;
  gstin?: string | null;
}): SellerSnapshot {
  const snap = invoice.sellerSnapshot as Partial<SellerSnapshot> | null | undefined;
  if (snap && typeof snap === 'object' && snap.legalName && snap.gstin) return snap as SellerSnapshot;
  return {
    ...LEGACY_BUSINESS_IDENTITY,
    gstin: invoice.gstin ?? LEGACY_BUSINESS_IDENTITY.gstin,
    version: 'legacy-pre-matosia',
  };
}

/**
 * Refuses to issue a new tax document under a retired supplier identity.
 *
 * Re-rendering an existing invoice legitimately uses an old identity; issuing a
 * new one never may. Failing closed means a reverted or mis-edited
 * BusinessIdentity surfaces as a logged error instead of tax invoices quietly
 * carrying a GSTIN the business no longer holds.
 */
export function assertIssuableSeller(seller: SellerSnapshot): void {
  if (RETIRED_GSTINS.has(seller.gstin.trim().toUpperCase()) || mentionsRetiredEntity(seller.legalName)) {
    throw new InternalServerErrorException(
      `Refusing to issue a tax document under the retired seller identity "${seller.legalName}" (${seller.gstin}).`,
    );
  }
}

/** How previous builds recorded a local-disk invoice path. */
const LEGACY_PATH_PREFIX = '/uploads/invoices/';

@Injectable()
export class InvoiceService {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly repo: InvoicesRepository,
    private readonly settings: SettingsService,
    private readonly storage: MediaStorageService,
  ) {}

  /**
   * A tax invoice is a legal document for a concluded sale, so it is issued
   * only once the sale exists: a prepaid order that has been paid, or a COD
   * order that has been accepted into fulfillment (COD collects on delivery, so
   * waiting for payment would deny the customer an invoice for the whole
   * journey). An abandoned or failed checkout never produces one.
   *
   * A later cancellation or refund does NOT withdraw the invoice — the original
   * document stands and is corrected by a credit note, which the returns module
   * owns.
   */
  private isInvoiceable(order: {
    status: string;
    paymentStatus: string;
    paymentMethod: string;
  }): boolean {
    if (order.paymentStatus === 'paid' || order.paymentStatus === 'partially_refunded' || order.paymentStatus === 'refunded') {
      return true;
    }
    return order.paymentMethod === 'cod' && !['pending', 'cancelled', 'failed'].includes(order.status);
  }

  async generate(orderId: string) {
    const [existing] = await this.repo.findByOrder(orderId);
    if (existing) return existing;

    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (!this.isInvoiceable(order)) {
      throw new NotFoundException(
        'No tax invoice is available for this order yet. An invoice is issued once payment is confirmed.',
      );
    }

    // Captured once, here, and stored with the invoice: this is what makes the
    // document immune to any later change of business identity.
    const seller = snapshotBusinessIdentity();
    assertIssuableSeller(seller);
    const { invoiceNumber, pdf, lineItems, gstin } = await this.render(orderId, undefined, seller);
    const pdfUrl = await this.persist(invoiceNumber, pdf);

    const [invoice] = await this.repo.create({
      orderId,
      invoiceNumber,
      pdfUrl,
      gstin,
      sellerSnapshot: seller,
      billingDetails: order.billingAddress ?? order.shippingAddress,
      lineItems,
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      totalAmount: order.totalAmount,
      // Pinned at issuance so the printed date is a stored fact, not one
      // re-derived from the order every time the PDF is regenerated.
      issuedAt: order.createdAt,
    } as never);

    return invoice;
  }

  async getForOrder(orderId: string) {
    const [invoice] = await this.repo.findByOrder(orderId);
    if (!invoice) return this.generate(orderId);
    return invoice;
  }

  /**
   * Bytes for an order's invoice, wherever it currently lives.
   *
   * Invoices used to be written to `process.cwd()/uploads/invoices` and the
   * local path stored as `pdfUrl`. Railway's filesystem is ephemeral, so those
   * files disappear on every redeploy and the download route's `existsSync`
   * check then threw "Invoice file not found" — at a single replica, and on
   * every replica once there is more than one.
   *
   * A legacy row is healed on first access rather than left broken: the PDF is
   * a pure function of order data, so it is re-rendered, uploaded to R2, and
   * the row repointed. Every subsequent download is a plain object read.
   */
  async getPdfBuffer(orderId: string): Promise<{ buffer: Buffer; invoiceNumber: string }> {
    const invoice = await this.getForOrder(orderId);
    if (!invoice?.pdfUrl) throw new NotFoundException('Invoice not found');

    if (!this.isLegacyPath(invoice.pdfUrl)) {
      return {
        buffer: await this.storage.downloadBuffer(this.toKey(invoice.pdfUrl)),
        invoiceNumber: invoice.invoiceNumber,
      };
    }

    // Legacy row. Serve the local file if this instance still happens to have
    // it, but migrate it to durable storage either way.
    const legacyPath = join(process.cwd(), invoice.pdfUrl.replace(/^\//, ''));
    // Re-render against the invoice's own recorded issue date, so healing a
    // legacy row never re-dates the document.
    // ...and under the supplier it was issued with, not today's.
    const { pdf } = await this.render(
      orderId,
      (invoice as { issuedAt?: Date | null }).issuedAt ?? undefined,
      sellerForInvoice(invoice),
    );

    if (this.storage.isConfigured) {
      try {
        const pdfUrl = await this.persist(invoice.invoiceNumber, pdf);
        await this.repo.updatePdfUrl(invoice.id, pdfUrl);
        this.logger.log(`Migrated invoice ${invoice.invoiceNumber} from local disk to ${pdfUrl}`);
      } catch (err) {
        // Migration is best-effort — the customer still gets their invoice below.
        this.logger.warn(
          `Could not migrate invoice ${invoice.invoiceNumber} to R2: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (existsSync(legacyPath)) {
      const chunks: Buffer[] = [];
      const stream = createReadStream(legacyPath);
      for await (const chunk of stream) chunks.push(chunk as Buffer);
      return { buffer: Buffer.concat(chunks), invoiceNumber: invoice.invoiceNumber };
    }
    return { buffer: pdf, invoiceNumber: invoice.invoiceNumber };
  }

  private isLegacyPath(pdfUrl: string) {
    return pdfUrl.startsWith(LEGACY_PATH_PREFIX);
  }

  /** Accepts either a bare object key or the full public URL we stored. */
  private toKey(pdfUrl: string) {
    if (!pdfUrl.startsWith('http')) return pdfUrl.replace(/^\//, '');
    const path = new URL(pdfUrl).pathname.replace(/^\//, '');
    const idx = path.indexOf(`${INVOICE_PREFIX}/`);
    return idx >= 0 ? path.slice(idx) : path;
  }

  /**
   * Stores the PDF and returns what goes in `invoices.pdf_url`.
   *
   * The object key is stored rather than a public URL: invoices are customer
   * financial documents and must never be readable by guessing a URL. The
   * download route streams them through the authenticated endpoint instead.
   */
  private async persist(invoiceNumber: string, pdf: Buffer): Promise<string> {
    const key = `${INVOICE_PREFIX}/${invoiceNumber}.pdf`;
    if (!this.storage.isConfigured) {
      // Local development without R2 credentials. Keep the legacy shape so the
      // download path still resolves; production asserts R2 config at boot.
      this.logger.warn(
        `R2 not configured — invoice ${invoiceNumber} will not be durably stored. This is only safe in development.`,
      );
      return `${LEGACY_PATH_PREFIX}${invoiceNumber}.pdf`;
    }
    await this.storage.uploadBuffer(key, pdf, 'application/pdf');
    return key;
  }

  /**
   * Renders the invoice PDF fully in memory — no filesystem involved.
   *
   * Every figure comes from the order snapshot written at purchase time, so a
   * later change to a product price, a GST rate or the company settings cannot
   * alter a historical invoice. The supplier identity is passed in by the
   * caller: the current BusinessIdentity for a new invoice, the stored snapshot
   * when an existing one is re-rendered. Only the support contact details are
   * read live.
   */
  private async render(orderId: string, issuedAtOverride: Date | string | undefined, seller: SellerSnapshot) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const items = await this.orders.getItems(orderId);
    const publicSettings = (await this.settings.getPublicSettings()) as Record<string, string>;

    const invoiceNumber = `INV-${order.orderNumber}`;
    const gstin = seller.gstin;

    if (gstin && !isValidGstin(gstin)) {
      // Do not silently transform it — an invoice carrying a malformed GSTIN is
      // a compliance problem the operator needs to see.
      this.logger.error(
        `Configured GSTIN "${gstin}" is not a structurally valid GSTIN; invoice ${invoiceNumber} will carry it as configured.`,
      );
    }

    const billing = (order.billingAddress ?? order.shippingAddress) as Record<string, string>;
    const shipping = order.shippingAddress as Record<string, string>;
    const sameAddress = JSON.stringify(billing) === JSON.stringify(shipping);

    const model = {
      items: items.map((i) => ({
        productName: i.productName,
        variantSku: i.variantSku,
        hsnCode: i.hsnCode,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
        discountAmount: i.discountAmount,
        gstRate: i.gstRate,
      })),
      order: {
        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        shippingAmount: order.shippingAmount,
        codFee: order.codFee,
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
      },
      sellerStateCode: stateCodeFromGstin(gstin),
      buyerState: shipping.state,
    };

    const { totals } = buildInvoiceModel(model);
    if (Math.abs(totals.reconciliationDelta) >= 0.01) {
      this.logger.error(
        `Invoice ${invoiceNumber} does not reconcile: computed ${totals.grandTotal} vs recorded ${totals.recordedTotal} (delta ${totals.reconciliationDelta}).`,
      );
    }

    const pdf = await renderInvoicePdf({
      ...model,
      invoiceNumber,
      orderNumber: order.orderNumber,
      // The business event, never the render time. Downloading an invoice a
      // second time must not change its date.
      issuedAt: issuedAtOverride ?? order.createdAt,
      seller: {
        brandName: seller.brandName,
        tagline: publicSettings.store_tagline ?? 'The Station of Joy',
        legalName: seller.legalName,
        gstin,
        address: seller.registeredAddress,
        stateName: seller.stateName,
        supportEmail: publicSettings.support_email ?? publicSettings.store_email ?? null,
        supportPhone: publicSettings.support_phone ?? null,
        website: publicSettings.company_website ?? null,
      },
      billTo: {
        name: billing.fullName ?? 'Customer',
        lines: addressLines(billing),
        phone: billing.phone ?? shipping.phone ?? null,
        email: billing.email ?? null,
      },
      shipTo: sameAddress
        ? null
        : { name: shipping.fullName ?? 'Customer', lines: addressLines(shipping) },
      payment: {
        status: order.paymentStatus === 'paid' ? 'Paid' : titleCase(order.paymentStatus),
        method: order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online',
        // Order reference only. Never a gateway token, card detail or OTP.
        transactionId: null,
      },
      terms: INVOICE_TERMS,
    });

    return {
      invoiceNumber,
      pdf,
      order,
      gstin,
      lineItems: items.map((i) => ({
        name: i.productName,
        sku: i.variantSku ?? null,
        hsn: i.hsnCode ?? null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountAmount: i.discountAmount ?? '0',
        totalPrice: i.totalPrice,
        gstRate: i.gstRate,
      })),
    };
  }
}
