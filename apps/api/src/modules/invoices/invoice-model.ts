/**
 * The invoice's data model and arithmetic.
 *
 * Kept separate from rendering so the numbers can be unit-tested without
 * producing a PDF, and so the PDF layer never does arithmetic of its own. This
 * is deliberately NOT a second pricing engine: every figure is read from the
 * order snapshot that was written when the order was placed, and the only
 * computation performed is the GST split that Indian invoices are required to
 * show. A historical invoice therefore cannot move when catalog prices, GST
 * rates or company settings change later.
 */

/** Indian state → GST state code, for deciding CGST+SGST vs IGST. */
const STATE_CODES: Record<string, string> = {
  'andaman and nicobar islands': '35',
  'andhra pradesh': '37',
  'arunachal pradesh': '12',
  assam: '18',
  bihar: '10',
  chandigarh: '04',
  chhattisgarh: '22',
  'dadra and nagar haveli and daman and diu': '26',
  delhi: '07',
  goa: '30',
  gujarat: '24',
  haryana: '06',
  'himachal pradesh': '02',
  'jammu and kashmir': '01',
  jharkhand: '20',
  karnataka: '29',
  kerala: '32',
  ladakh: '38',
  lakshadweep: '31',
  'madhya pradesh': '23',
  maharashtra: '27',
  manipur: '14',
  meghalaya: '17',
  mizoram: '15',
  nagaland: '13',
  odisha: '21',
  puducherry: '34',
  punjab: '03',
  rajasthan: '08',
  sikkim: '11',
  'tamil nadu': '33',
  telangana: '36',
  tripura: '16',
  'uttar pradesh': '09',
  uttarakhand: '05',
  'west bengal': '19',
};

export function stateCodeFor(state: string | null | undefined): string | null {
  if (!state) return null;
  return STATE_CODES[state.trim().toLowerCase()] ?? null;
}

/** `07AAMCT2923C1Z9` → `07`. The first two digits are the state code. */
export function stateCodeFromGstin(gstin: string | null | undefined): string | null {
  const match = (gstin ?? '').trim().match(/^(\d{2})/);
  return match ? match[1]! : null;
}

/** Structural GSTIN check. Does not verify the checksum with any authority. */
export function isValidGstin(gstin: string | null | undefined): boolean {
  return /^\d{2}[A-Z]{5}\d{4}[A-Z]{1}[A-Z\d]{1}[Z]{1}[A-Z\d]{1}$/.test((gstin ?? '').trim().toUpperCase());
}

export interface InvoiceLine {
  serial: number;
  name: string;
  sku: string | null;
  hsn: string | null;
  quantity: number;
  /** GST-inclusive unit price actually charged. */
  unitPrice: number;
  /** Line-level discount already applied in the order snapshot. */
  discount: number;
  /** GST-inclusive line total actually charged. */
  lineTotal: number;
  gstRate: number;
  /** Pre-tax value of the line, extracted from lineTotal. */
  taxableValue: number;
  gstAmount: number;
}

export interface InvoiceTaxRow {
  gstRate: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
}

export interface InvoiceTotals {
  /** Sum of GST-inclusive line totals. */
  itemsTotal: number;
  orderDiscount: number;
  shipping: number;
  /** Cash-on-delivery handling fee (0 for prepaid orders). */
  codFee: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  grandTotal: number;
  /** Order snapshot's authoritative total, for reconciliation. */
  recordedTotal: number;
  /** grandTotal - recordedTotal, in rupees. Non-zero means something drifted. */
  reconciliationDelta: number;
  interState: boolean;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export interface BuildInvoiceModelInput {
  items: Array<{
    productName: string;
    variantSku?: string | null;
    hsnCode?: string | null;
    quantity: number;
    unitPrice: string | number;
    totalPrice: string | number;
    discountAmount?: string | number | null;
    gstRate: string | number;
  }>;
  order: {
    subtotal: string | number;
    discountAmount: string | number;
    shippingAmount: string | number;
    codFee?: string | number | null;
    taxAmount: string | number;
    totalAmount: string | number;
  };
  /** Seller's GST state code, taken from the configured GSTIN. */
  sellerStateCode: string | null;
  /** Place of supply — the customer's delivery state. */
  buyerState: string | null | undefined;
}

/**
 * Builds the line, tax-rate and totals views of an invoice.
 *
 * Prices in this store are GST-INCLUSIVE (see packages/utils/src/gst.ts), so
 * tax is extracted from the charged amount rather than added on top. That keeps
 * the invoice's grand total identical to what the customer actually paid — the
 * reconciliation check below asserts exactly that and surfaces any drift rather
 * than papering over it.
 */
export function buildInvoiceModel(input: BuildInvoiceModelInput): {
  lines: InvoiceLine[];
  taxRows: InvoiceTaxRow[];
  totals: InvoiceTotals;
} {
  const buyerCode = stateCodeFor(input.buyerState);
  // Unknown buyer state is treated as intra-state, matching the seller's own
  // registration, rather than guessing at an inter-state supply.
  const interState = Boolean(input.sellerStateCode && buyerCode && buyerCode !== input.sellerStateCode);

  const lines: InvoiceLine[] = input.items.map((item, i) => {
    const lineTotal = round2(num(item.totalPrice));
    const gstRate = num(item.gstRate);
    const taxableValue = round2(lineTotal / (1 + gstRate / 100));
    return {
      serial: i + 1,
      name: item.productName,
      sku: item.variantSku ?? null,
      hsn: item.hsnCode ?? null,
      quantity: item.quantity,
      unitPrice: round2(num(item.unitPrice)),
      discount: round2(num(item.discountAmount ?? 0)),
      lineTotal,
      gstRate,
      taxableValue,
      gstAmount: round2(lineTotal - taxableValue),
    };
  });

  // Group by rate: a GST invoice must show the taxable value and tax per slab,
  // not one blended figure.
  const byRate = new Map<number, InvoiceTaxRow>();
  for (const line of lines) {
    const row = byRate.get(line.gstRate) ?? {
      gstRate: line.gstRate,
      taxableValue: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
    };
    row.taxableValue = round2(row.taxableValue + line.taxableValue);
    if (interState) {
      row.igst = round2(row.igst + line.gstAmount);
    } else {
      const half = round2(line.gstAmount / 2);
      row.cgst = round2(row.cgst + half);
      row.sgst = round2(row.sgst + (line.gstAmount - half));
    }
    byRate.set(line.gstRate, row);
  }
  const taxRows = [...byRate.values()].sort((a, b) => a.gstRate - b.gstRate);

  const itemsTotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const orderDiscount = round2(num(input.order.discountAmount));
  const shipping = round2(num(input.order.shippingAmount));
  const codFee = round2(num(input.order.codFee));
  const cgst = round2(taxRows.reduce((s, r) => s + r.cgst, 0));
  const sgst = round2(taxRows.reduce((s, r) => s + r.sgst, 0));
  const igst = round2(taxRows.reduce((s, r) => s + r.igst, 0));
  const totalTax = round2(cgst + sgst + igst);
  const taxableValue = round2(taxRows.reduce((s, r) => s + r.taxableValue, 0));
  const grandTotal = round2(itemsTotal - orderDiscount + shipping + codFee);
  const recordedTotal = round2(num(input.order.totalAmount));

  return {
    lines,
    taxRows,
    totals: {
      itemsTotal,
      orderDiscount,
      shipping,
      codFee,
      taxableValue,
      cgst,
      sgst,
      igst,
      totalTax,
      grandTotal,
      recordedTotal,
      reconciliationDelta: round2(grandTotal - recordedTotal),
      interState,
    },
  };
}

/**
 * Money for print.
 *
 * "INR" rather than the rupee sign: PDFKit's built-in Helvetica is WinAnsi-
 * encoded and has no glyph for U+20B9, so every amount on the previous invoice
 * lost its currency marker silently. Embedding a Unicode font would restore the
 * symbol; until one is vetted and added, an explicit ISO code is unambiguous,
 * prints cleanly in black and white, and is standard on Indian tax invoices.
 */
export function money(amount: number): string {
  const fixed = Math.abs(amount).toFixed(2);
  const [whole, decimals] = fixed.split('.') as [string, string];
  // Indian digit grouping: 12,34,567.89
  const lastThree = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest ? `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${lastThree}` : lastThree;
  return `${amount < 0 ? '-' : ''}INR ${grouped}.${decimals}`;
}

/** `29 September 2026` in IST, from a stored timestamp. */
export function formatInvoiceDate(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}
