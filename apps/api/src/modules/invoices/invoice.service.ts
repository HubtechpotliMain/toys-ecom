import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { createReadStream, existsSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import { MediaStorageService } from '../media/media-storage.service';
import { OrdersRepository } from '../orders/orders.repository';
import { SettingsService } from '../settings/settings.service';
import { InvoicesRepository } from './invoices.repository';

/** Object-key prefix for invoice PDFs in R2. */
const INVOICE_PREFIX = 'invoices';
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

  async generate(orderId: string) {
    const [existing] = await this.repo.findByOrder(orderId);
    if (existing) return existing;

    const { invoiceNumber, pdf, lineItems, order, gstin } = await this.render(orderId);
    const pdfUrl = await this.persist(invoiceNumber, pdf);

    const [invoice] = await this.repo.create({
      orderId,
      invoiceNumber,
      pdfUrl,
      gstin,
      billingDetails: order.billingAddress,
      lineItems,
      subtotal: order.subtotal,
      taxAmount: order.taxAmount,
      totalAmount: order.totalAmount,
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
    const { pdf } = await this.render(orderId);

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

  /** Renders the invoice PDF fully in memory — no filesystem involved. */
  private async render(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const items = await this.orders.getItems(orderId);
    const publicSettings = (await this.settings.getPublicSettings()) as Record<string, string>;

    const invoiceNumber = `INV-${order.orderNumber}`;

    const pdf = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text(publicSettings.store_name ?? 'Khilona Junction', { align: 'center' });
      doc.moveDown();
      doc.fontSize(12).text(`Invoice: ${invoiceNumber}`);
      doc.text(`Order: ${order.orderNumber}`);
      doc.text(`Date: ${new Date(order.createdAt).toLocaleDateString('en-IN')}`);
      doc.moveDown();
      const addr = order.shippingAddress as Record<string, string>;
      doc.text(`Bill To: ${addr.fullName ?? ''}`);
      doc.text(`${addr.line1 ?? ''}, ${addr.city ?? ''}, ${addr.state ?? ''} ${addr.postalCode ?? ''}`);
      doc.moveDown();
      doc.text('Items:');
      for (const item of items) {
        doc.text(`${item.productName} x${item.quantity} — ₹${item.totalPrice} (GST ${item.gstRate}%)`);
      }
      doc.moveDown();
      doc.text(`Subtotal: ₹${order.subtotal}`);
      doc.text(`Discount: ₹${order.discountAmount}`);
      doc.text(`Shipping: ₹${order.shippingAmount}`);
      doc.text(`Tax: ₹${order.taxAmount}`);
      doc.fontSize(14).text(`Total: ₹${order.totalAmount}`, { underline: true });
      if (publicSettings.gstin) doc.moveDown().text(`GSTIN: ${publicSettings.gstin}`);
      doc.end();
    });

    return {
      invoiceNumber,
      pdf,
      order,
      gstin: publicSettings.gstin ?? null,
      lineItems: items.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        totalPrice: i.totalPrice,
        gstRate: i.gstRate,
      })),
    };
  }
}
