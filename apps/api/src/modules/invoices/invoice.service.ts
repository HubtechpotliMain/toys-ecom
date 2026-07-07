import { Injectable, NotFoundException } from '@nestjs/common';
import { createWriteStream, existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import PDFDocument from 'pdfkit';
import { OrdersRepository } from '../orders/orders.repository';
import { SettingsService } from '../settings/settings.service';
import { InvoicesRepository } from './invoices.repository';

@Injectable()
export class InvoiceService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly repo: InvoicesRepository,
    private readonly settings: SettingsService,
  ) {}

  async generate(orderId: string) {
    const [existing] = await this.repo.findByOrder(orderId);
    if (existing) return existing;

    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const items = await this.orders.getItems(orderId);
    const publicSettings = await this.settings.getPublicSettings() as Record<string, string>;

    const invoiceNumber = `INV-${order.orderNumber}`;
    const uploadsDir = join(process.cwd(), 'uploads', 'invoices');
    if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });
    const filePath = join(uploadsDir, `${invoiceNumber}.pdf`);

    await new Promise<void>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const stream = createWriteStream(filePath);
      doc.pipe(stream);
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
      stream.on('finish', () => resolve());
      stream.on('error', reject);
    });

    const lineItems = items.map((i) => ({
      name: i.productName,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.totalPrice,
      gstRate: i.gstRate,
    }));

    const [invoice] = await this.repo.create({
      orderId,
      invoiceNumber,
      pdfUrl: `/uploads/invoices/${invoiceNumber}.pdf`,
      gstin: publicSettings.gstin ?? null,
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
}
