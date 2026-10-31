import { describe, expect, it } from 'vitest';
import { inflateSync } from 'zlib';
import { resolve } from 'path';
import { BUSINESS_IDENTITY, LEGACY_BUSINESS_IDENTITY, snapshotBusinessIdentity } from '@repo/types';
import { InvoiceService, assertIssuableSeller } from '../src/modules/invoices/invoice.service';

/**
 * The seller printed on a NEW invoice must be the current BusinessIdentity,
 * whatever the settings table still holds; an invoice that already exists must
 * never be relabelled.
 *
 * The production settings rows still carry the TECHPOTLI name and GSTIN (0091
 * wrote them, and 0094's backfill depends on them staying put), so every
 * fixture here deliberately serves those stale values to prove the PDF does not
 * read them.
 */

const STALE_DB_SETTINGS = {
  store_name: 'Khilona Junction',
  gstin: LEGACY_BUSINESS_IDENTITY.gstin,
  company_legal_name: LEGACY_BUSINESS_IDENTITY.legalName,
  company_address: LEGACY_BUSINESS_IDENTITY.registeredAddress,
  company_state: 'Delhi',
};

const ITEMS = [{ productName: 'Wooden Train', quantity: 1, unitPrice: '299.00', totalPrice: '299.00', gstRate: '18.00' }];

function order(kind: 'prepaid' | 'cod') {
  return {
    id: `order-${kind}`,
    orderNumber: kind === 'prepaid' ? '20001' : '20002',
    createdAt: new Date('2026-10-30T18:00:00Z'),
    status: 'confirmed',
    paymentStatus: kind === 'prepaid' ? 'paid' : 'pending',
    paymentMethod: kind === 'prepaid' ? 'online' : 'cod',
    subtotal: '299.00',
    discountAmount: '0.00',
    shippingAmount: '49.00',
    codFee: kind === 'cod' ? '10.00' : '0.00',
    taxAmount: '45.61',
    totalAmount: kind === 'cod' ? '358.00' : '348.00',
    shippingAddress: { fullName: 'A Customer', line1: '1 Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001' },
    billingAddress: null,
  };
}

function build(kind: 'prepaid' | 'cod', existingInvoice: Record<string, unknown> | null = null) {
  const objects = new Map<string, Buffer>();
  const rows: Array<Record<string, unknown>> = [];
  let existing = existingInvoice;

  const storage = {
    isConfigured: true,
    uploadBuffer: async (key: string, buffer: Buffer) => {
      objects.set(key, buffer);
      return { key };
    },
    downloadBuffer: async (key: string) => {
      const hit = objects.get(key);
      if (!hit) throw new Error(`NoSuchKey: ${key}`);
      return hit;
    },
  };
  const repo = {
    findByOrder: async () => (existing ? [existing] : []),
    create: async (row: Record<string, unknown>) => {
      rows.push(row);
      existing = { ...row, id: 'inv-1' };
      return [existing];
    },
    updatePdfUrl: async () => undefined,
  };
  const orders = { findById: async () => [order(kind)], getItems: async () => ITEMS };
  const settings = { getPublicSettings: async () => STALE_DB_SETTINGS };

  const service = new InvoiceService(orders as never, repo as never, settings as never, storage as never);
  return { service, objects, rows };
}

/** Text drawn on the pages of a PDFKit document (standard fonts, Flate streams). */
function pdfText(pdf: Buffer): string {
  const raw = pdf.toString('latin1');
  const out: string[] = [];
  let from = 0;
  for (;;) {
    const start = raw.indexOf('stream\n', from);
    if (start < 0) break;
    const end = raw.indexOf('\nendstream', start);
    if (end < 0) break;
    from = end + 10;
    let content: string;
    try {
      content = inflateSync(pdf.subarray(start + 7, end)).toString('latin1');
    } catch {
      continue;
    }
    for (const tj of content.matchAll(/\[([^\]]*)\]\s*TJ/g)) {
      const hex = [...tj[1]!.matchAll(/<([0-9a-fA-F]*)>/g)].map((m) => m[1]).join('');
      out.push(Buffer.from(hex, 'hex').toString('latin1'));
    }
  }
  return out.join('\n');
}

describe('new invoices carry the current seller identity', () => {
  for (const kind of ['prepaid', 'cod'] as const) {
    it(`a new ${kind} invoice prints Matosia Infotech even though the settings rows still say TECHPOTLI`, async () => {
      const { service, objects, rows } = build(kind);

      await service.generate(`order-${kind}`);

      const pdf = [...objects.values()][0]!;
      const text = pdfText(pdf);
      expect(text).toContain(BUSINESS_IDENTITY.legalName);
      expect(text).toContain(`GSTIN: ${BUSINESS_IDENTITY.gstin}`);
      expect(text).toContain(BUSINESS_IDENTITY.registeredAddress);
      expect(text).not.toMatch(/techpotli/i);
      expect(text).not.toContain(LEGACY_BUSINESS_IDENTITY.gstin);

      // The stored row agrees with the printed document.
      expect(rows[0]?.gstin).toBe(BUSINESS_IDENTITY.gstin);
      expect(rows[0]?.sellerSnapshot).toMatchObject({
        legalName: BUSINESS_IDENTITY.legalName,
        gstin: BUSINESS_IDENTITY.gstin,
        registeredAddress: BUSINESS_IDENTITY.registeredAddress,
      });
    });
  }

  it('downloads the same stored document that was issued (customer and admin routes share this path)', async () => {
    const { service, objects } = build('prepaid');
    await service.generate('order-prepaid');
    const { buffer } = await service.getPdfBuffer('order-prepaid');
    expect(buffer.equals([...objects.values()][0]!)).toBe(true);
    expect(pdfText(buffer)).toContain(BUSINESS_IDENTITY.legalName);
  });
});

describe('already-issued invoices are never relabelled', () => {
  it('serves a historical invoice as its stored bytes, untouched', async () => {
    const issuedBytes = Buffer.from('%PDF-1.3 historical TECHPOTLI document');
    const { service, objects, rows } = build('prepaid', {
      id: 'inv-old',
      invoiceNumber: 'INV-20001',
      pdfUrl: 'invoices/INV-20001.pdf',
      gstin: LEGACY_BUSINESS_IDENTITY.gstin,
      sellerSnapshot: { ...LEGACY_BUSINESS_IDENTITY, version: 'legacy-pre-matosia' },
    });
    objects.set('invoices/INV-20001.pdf', issuedBytes);

    const { buffer } = await service.getPdfBuffer('order-prepaid');

    expect(buffer.equals(issuedBytes)).toBe(true);
    expect(rows).toHaveLength(0);
    expect(objects.get('invoices/INV-20001.pdf')!.equals(issuedBytes)).toBe(true);
  });

  it('re-renders a legacy local-disk invoice under the identity it was issued with', async () => {
    const { service, objects } = build('prepaid', {
      id: 'inv-old',
      invoiceNumber: 'INV-20001',
      pdfUrl: '/uploads/invoices/INV-20001.pdf',
      gstin: LEGACY_BUSINESS_IDENTITY.gstin,
      sellerSnapshot: null,
    });

    const { buffer } = await service.getPdfBuffer('order-prepaid');

    const text = pdfText(buffer);
    expect(text).toContain(LEGACY_BUSINESS_IDENTITY.legalName);
    expect(text).toContain(`GSTIN: ${LEGACY_BUSINESS_IDENTITY.gstin}`);
    expect(text).not.toContain(BUSINESS_IDENTITY.gstin);
    expect(pdfText(objects.get('invoices/INV-20001.pdf')!)).toContain(LEGACY_BUSINESS_IDENTITY.legalName);
  });
});

describe('credit notes are issued by the supplier of the invoice they correct', () => {
  async function creditNoteFor(invoice: Record<string, unknown> | null) {
    const { RefundEngineService } = await import('../src/modules/returns/refund-engine.service');
    const uploaded = new Map<string, Buffer>();
    const created: Array<Record<string, unknown>> = [];
    const service = new RefundEngineService(
      {
        findCreditNoteByRefund: async () => [],
        countCreditNotes: async () => [{ count: 0 }],
        createCreditNote: async (row: Record<string, unknown>) => {
          created.push(row);
          return [row];
        },
      } as never,
      { findById: async () => [{ ...order('prepaid'), billingAddress: order('prepaid').shippingAddress }] } as never,
      {} as never,
      {} as never,
      { findByOrder: async () => (invoice ? [invoice] : []) } as never,
      {} as never,
      { getPublicSettings: async () => STALE_DB_SETTINGS } as never,
      {} as never,
      {} as never,
      {
        isConfigured: true,
        uploadBuffer: async (key: string, buffer: Buffer) => {
          uploaded.set(key, buffer);
        },
      } as never,
      {} as never,
    );
    await service.issueCreditNote({ orderId: 'order-prepaid', refundId: 'refund-1', amount: 100 });
    return { text: pdfText([...uploaded.values()][0]!), row: created[0]! };
  }

  it('a credit note against a Matosia invoice carries Matosia', async () => {
    const { text, row } = await creditNoteFor({
      id: 'inv-new',
      invoiceNumber: 'INV-20001',
      gstin: BUSINESS_IDENTITY.gstin,
      sellerSnapshot: snapshotBusinessIdentity(),
    });
    expect(text).toContain(BUSINESS_IDENTITY.legalName);
    expect(text).toContain(`GSTIN: ${BUSINESS_IDENTITY.gstin}`);
    expect(text).not.toMatch(/techpotli/i);
    expect(row.gstin).toBe(BUSINESS_IDENTITY.gstin);
  });

  it('a credit note against a pre-migration invoice stays with TECHPOTLI', async () => {
    const { text, row } = await creditNoteFor({
      id: 'inv-old',
      invoiceNumber: 'INV-10001',
      gstin: LEGACY_BUSINESS_IDENTITY.gstin,
      sellerSnapshot: { ...LEGACY_BUSINESS_IDENTITY, version: 'legacy-pre-matosia' },
    });
    expect(text).toContain(LEGACY_BUSINESS_IDENTITY.legalName);
    expect(text).toContain(`GSTIN: ${LEGACY_BUSINESS_IDENTITY.gstin}`);
    expect(row.gstin).toBe(LEGACY_BUSINESS_IDENTITY.gstin);
  });

  it('an order with no invoice gets a credit note under the current identity', async () => {
    const { text } = await creditNoteFor(null);
    expect(text).toContain(BUSINESS_IDENTITY.legalName);
    expect(text).not.toMatch(/techpotli/i);
  });
});

describe('issuing under a retired identity fails closed', () => {
  it('accepts the current identity', () => {
    expect(() => assertIssuableSeller(snapshotBusinessIdentity())).not.toThrow();
  });

  it('refuses the TECHPOTLI identity', () => {
    expect(() => assertIssuableSeller(snapshotBusinessIdentity(LEGACY_BUSINESS_IDENTITY))).toThrow(/retired seller identity/);
  });

  it('refuses a retired GSTIN even under the new name', () => {
    const mixed = { ...snapshotBusinessIdentity(), gstin: ' 07aamct2923c1z9 ' };
    expect(() => assertIssuableSeller(mixed)).toThrow(/retired seller identity/);
  });
});

describe('boot-time schema guarantee', () => {
  it('ensures seller_snapshot exists even if the journal skipped 0094, without replaying its backfill', async () => {
    const { ensureCriticalSchema } = require('../../../database/scripts/run-migrate.cjs') as {
      ensureCriticalSchema: (client: unknown, folder: string) => Promise<void>;
    };
    const statements: string[] = [];
    const client = {
      unsafe: async (sql: string) => {
        statements.push(sql);
        return [];
      },
    };

    await ensureCriticalSchema(client, resolve(__dirname, '../../../database/drizzle'));

    const all = statements.join('\n');
    expect(all).toContain('ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "seller_snapshot" jsonb');
    expect(all).toContain('ALTER TABLE "credit_notes" ADD COLUMN IF NOT EXISTS "seller_snapshot" jsonb');
    expect(all).not.toMatch(/UPDATE\s+invoices[\s\S]*seller_snapshot\s*=/i);
  });
});
