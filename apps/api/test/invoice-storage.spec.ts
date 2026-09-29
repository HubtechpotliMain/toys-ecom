import { describe, expect, it, beforeEach } from 'vitest';
import { InvoiceService } from '../src/modules/invoices/invoice.service';

/**
 * Invoices must survive a redeploy.
 *
 * They used to be written to `process.cwd()/uploads/invoices` with that local
 * path stored as `pdf_url`. Railway's filesystem is ephemeral, so every invoice
 * became a "file not found" error on the next deploy — at a single replica, and
 * on every replica once there is more than one. These tests pin the durable
 * behaviour and, just as importantly, the healing path for rows written by the
 * old code.
 */

const ORDER = {
  id: 'order-1',
  orderNumber: '10001',
  createdAt: new Date('2026-01-15T10:00:00Z'),
  // A tax invoice is only issued for a concluded sale, so the fixture is a
  // completed prepaid order.
  status: 'delivered',
  paymentStatus: 'paid',
  paymentMethod: 'online',
  // Consistent by construction: 1000 of goods (GST-inclusive) + 50 shipping.
  // The fixture previously claimed a 1230 total against a 1050 order, which the
  // invoice reconciliation check now flags.
  subtotal: '1000.00',
  discountAmount: '0.00',
  shippingAmount: '50.00',
  taxAmount: '152.54',
  totalAmount: '1050.00',
  shippingAddress: { fullName: 'A Customer', line1: '1 Road', city: 'Pune', state: 'MH', postalCode: '411001' },
  billingAddress: { fullName: 'A Customer' },
};

const ITEMS = [
  { productName: 'Wooden Train', quantity: 1, unitPrice: '1000.00', totalPrice: '1000.00', gstRate: '18.00' },
];

function build(opts: { r2: boolean; existingInvoice?: Record<string, unknown> | null }) {
  const uploaded: Array<{ key: string; contentType: string; size: number }> = [];
  const rows: Array<Record<string, unknown>> = [];
  const updates: Array<{ id: string; pdfUrl: string }> = [];
  let existing = opts.existingInvoice ?? null;

  const storage = {
    isConfigured: opts.r2,
    uploadBuffer: async (key: string, buffer: Buffer, contentType: string) => {
      uploaded.push({ key, contentType, size: buffer.length });
      return { key, publicUrl: `https://cdn.example/${key}`, sizeBytes: buffer.length };
    },
    downloadBuffer: async (key: string) => {
      const hit = uploaded.find((u) => u.key === key);
      if (!hit) throw new Error(`NoSuchKey: ${key}`);
      return Buffer.from('%PDF-stored');
    },
  };

  const repo = {
    findByOrder: async () => (existing ? [existing] : []),
    create: async (row: Record<string, unknown>) => {
      rows.push(row);
      existing = { ...row, id: 'inv-1' };
      return [existing];
    },
    updatePdfUrl: async (id: string, pdfUrl: string) => {
      updates.push({ id, pdfUrl });
      if (existing) existing.pdfUrl = pdfUrl;
    },
  };

  const orders = { findById: async () => [ORDER], getItems: async () => ITEMS };
  const settings = { getPublicSettings: async () => ({ store_name: 'Khilona Junction', gstin: '27ABCDE1234F1Z5' }) };

  const service = new InvoiceService(
    orders as never,
    repo as never,
    settings as never,
    storage as never,
  );
  return { service, uploaded, rows, updates, getExisting: () => existing };
}

describe('invoice storage', () => {
  it('uploads the PDF to R2 and stores the object key, not a local path', async () => {
    const { service, uploaded, rows } = build({ r2: true });

    const invoice = await service.generate('order-1');

    expect(uploaded).toHaveLength(1);
    expect(uploaded[0]?.key).toBe('invoices/INV-10001.pdf');
    expect(uploaded[0]?.contentType).toBe('application/pdf');
    expect(uploaded[0]?.size).toBeGreaterThan(500);
    expect(rows[0]?.pdfUrl).toBe('invoices/INV-10001.pdf');
    // Never a filesystem path — that is the whole point of the change.
    expect(String(invoice?.pdfUrl)).not.toContain('uploads');
  });

  it('renders a real PDF without touching the filesystem', async () => {
    const { service } = build({ r2: true });
    await service.generate('order-1');
    const { buffer, invoiceNumber } = await service.getPdfBuffer('order-1');
    expect(invoiceNumber).toBe('INV-10001');
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('serves an existing invoice by reading its object back', async () => {
    const { service, uploaded } = build({ r2: true });
    await service.generate('order-1');
    const before = uploaded.length;

    const { buffer } = await service.getPdfBuffer('order-1');

    expect(buffer.toString()).toBe('%PDF-stored');
    // A second download must not re-render or re-upload.
    expect(uploaded).toHaveLength(before);
  });

  it('heals a legacy local-disk row by migrating it to R2 on first access', async () => {
    const { service, uploaded, updates, getExisting } = build({
      r2: true,
      existingInvoice: {
        id: 'inv-legacy',
        invoiceNumber: 'INV-10001',
        pdfUrl: '/uploads/invoices/INV-10001.pdf',
      },
    });

    const { buffer } = await service.getPdfBuffer('order-1');

    // Customer still gets a valid PDF even though the file is long gone.
    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(uploaded[0]?.key).toBe('invoices/INV-10001.pdf');
    expect(updates).toEqual([{ id: 'inv-legacy', pdfUrl: 'invoices/INV-10001.pdf' }]);
    expect(getExisting()?.pdfUrl).toBe('invoices/INV-10001.pdf');
  });

  it('still serves the invoice when R2 is unavailable for the migration', async () => {
    const { service, updates } = build({
      r2: false,
      existingInvoice: {
        id: 'inv-legacy',
        invoiceNumber: 'INV-10001',
        pdfUrl: '/uploads/invoices/INV-10001.pdf',
      },
    });

    const { buffer } = await service.getPdfBuffer('order-1');

    expect(buffer.subarray(0, 4).toString()).toBe('%PDF');
    expect(updates).toHaveLength(0);
  });

  it('does not regenerate an invoice that already exists', async () => {
    const { service, rows } = build({ r2: true });
    await service.generate('order-1');
    await service.generate('order-1');
    expect(rows).toHaveLength(1);
  });

  it('resolves a stored full public URL back to its object key', async () => {
    const { service, uploaded } = build({ r2: true });
    await service.generate('order-1');
    // Simulate a row written by a build that stored the public URL instead.
    const invoice = { pdfUrl: 'https://cdn.example/invoices/INV-10001.pdf' };
    const key = (service as unknown as { toKey(u: string): string }).toKey(invoice.pdfUrl);
    expect(key).toBe('invoices/INV-10001.pdf');
    expect(uploaded.some((u) => u.key === key)).toBe(true);
  });
});
