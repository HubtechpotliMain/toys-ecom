import PDFDocument from 'pdfkit';
import { existsSync } from 'fs';
import { join } from 'path';
import {
  buildInvoiceModel,
  formatInvoiceDate,
  money,
  type BuildInvoiceModelInput,
  type InvoiceLine,
} from './invoice-model';

/**
 * Khilona Junction GST tax invoice, A4.
 *
 * Laid out by hand rather than with a template engine because the document must
 * be multi-page safe: the item table can run to any length, so the header band,
 * column headings and page footer are drawn per page, and the totals block is
 * only placed once there is room for it in full. Everything is vector text and
 * remains selectable and searchable in the PDF.
 *
 * Colour is decorative only. Every piece of information is legible in black and
 * white, because these get printed on warehouse and accounts printers.
 */

const PAGE = { width: 595.28, height: 841.89 };
const MARGIN = 40;
const CONTENT_WIDTH = PAGE.width - MARGIN * 2;

const INK = '#1B2A4A';
const MUTED = '#6B7690';
const RULE = '#DCE1EC';
const BRAND = '#F5A524';
const BRAND_SOFT = '#FEF6E7';

/** Item table columns, widths summing to CONTENT_WIDTH. */
const COLS = [
  { key: 'sn', label: '#', width: 16, align: 'left' as const },
  { key: 'desc', label: 'Description', width: 187, align: 'left' as const },
  { key: 'qty', label: 'Qty', width: 32, align: 'right' as const },
  { key: 'rate', label: 'Unit price', width: 72, align: 'right' as const },
  { key: 'taxable', label: 'Taxable', width: 72, align: 'right' as const },
  { key: 'gst', label: 'GST', width: 72, align: 'right' as const },
  { key: 'total', label: 'Total', width: 64, align: 'right' as const },
];

export interface InvoicePdfInput extends BuildInvoiceModelInput {
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: Date | string;
  seller: {
    brandName: string;
    tagline: string;
    legalName: string | null;
    gstin: string | null;
    address: string | null;
    stateName: string | null;
    supportEmail: string | null;
    supportPhone: string | null;
    website: string | null;
  };
  billTo: {
    name: string;
    lines: string[];
    phone: string | null;
    email: string | null;
  };
  shipTo: { name: string; lines: string[] } | null;
  payment: {
    status: string;
    method: string;
    transactionId: string | null;
  };
  terms: string[];
}

type Doc = InstanceType<typeof PDFDocument>;

export async function renderInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  const { lines, taxRows, totals } = buildInvoiceModel(input);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: MARGIN, bottom: MARGIN + 34, left: MARGIN, right: MARGIN },
      // Embedded document metadata, so the file is identifiable outside the page.
      info: {
        Title: `Tax Invoice ${input.invoiceNumber}`,
        Author: input.seller.legalName ?? input.seller.brandName,
        Subject: `Tax invoice for order ${input.orderNumber}`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // The footer must be stamped on every page, including ones the table
    // creates implicitly, so it is bound before any content is written.
    let pageCount = 0;
    const stampFooter = () => {
      pageCount += 1;
      drawFooter(doc, input, pageCount);
    };
    doc.on('pageAdded', stampFooter);
    stampFooter();

    drawHeader(doc, input);
    let y = drawParties(doc, input);
    y = drawItemsTable(doc, lines, y);
    y = drawTotals(doc, input, { taxRows, totals }, y);
    drawClosing(doc, input, y);

    doc.end();
  });
}

/**
 * Locates the real brand mark.
 *
 * Checked once and cached, because it is looked up on every page of every
 * invoice. The candidates cover running from `src` under ts-node, from `dist`
 * after a Nest build (with or without the asset-copy step), and from the
 * process working directory.
 */
let cachedLogo: string | null | undefined;
function resolveBrandLogo(): string | null {
  if (cachedLogo !== undefined) return cachedLogo;
  const candidates = [
    join(__dirname, '..', '..', '..', 'assets', 'brand-logo.png'),
    join(__dirname, '..', '..', 'assets', 'brand-logo.png'),
    join(process.cwd(), 'assets', 'brand-logo.png'),
    join(process.cwd(), 'apps', 'api', 'assets', 'brand-logo.png'),
  ];
  cachedLogo = candidates.find((p) => existsSync(p)) ?? null;
  return cachedLogo;
}

function drawHeader(doc: Doc, input: InvoicePdfInput) {
  const top = MARGIN;
  const logo = resolveBrandLogo();

  if (logo) {
    // The real brand asset, scaled to fit rather than redrawn as text.
    doc.image(logo, MARGIN, top, { fit: [128, 56] });
  } else {
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(input.seller.brandName, MARGIN, top + 8);
  }

  if (!logo) {
    // Only when the brand mark is unavailable — the logo asset already carries
    // its own tagline lockup, and printing a second one under it reads as a
    // duplicate.
    doc
      .fillColor(MUTED)
      .font('Helvetica')
      .fontSize(8)
      .text(input.seller.tagline, MARGIN, top + 34, { width: 200 });
  }

  // Right-hand title block.
  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(22)
    .text('TAX INVOICE', MARGIN, top + 4, { width: CONTENT_WIDTH, align: 'right' });

  doc.fillColor(MUTED).font('Helvetica').fontSize(8.5);
  const metaLines = [
    `Invoice No.  ${input.invoiceNumber}`,
    `Order No.  ${input.orderNumber}`,
    `Invoice Date  ${formatInvoiceDate(input.issuedAt)}`,
  ];
  metaLines.forEach((line, i) => {
    doc.text(line, MARGIN, top + 34 + i * 12, { width: CONTENT_WIDTH, align: 'right' });
  });

  // Brand rule under the header band.
  doc.rect(MARGIN, top + 78, CONTENT_WIDTH, 3).fill(BRAND);
}

function drawParties(doc: Doc, input: InvoicePdfInput): number {
  const top = MARGIN + 94;
  const colWidth = (CONTENT_WIDTH - 16) / 2;
  const rightX = MARGIN + colWidth + 16;

  /** Draws a titled address block at (x, blockTop) and returns its bottom y. */
  const block = (x: number, blockTop: number, heading: string, body: string[]) => {
    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(7.5).text(heading.toUpperCase(), x, blockTop, {
      width: colWidth,
      characterSpacing: 0.8,
    });
    doc.fillColor(INK).font('Helvetica').fontSize(8.5);
    let y = blockTop + 13;
    for (const [i, line] of body.entries()) {
      if (!line) continue;
      doc
        .font(i === 0 ? 'Helvetica-Bold' : 'Helvetica')
        .text(line, x, y, { width: colWidth });
      y = doc.y + 1;
    }
    return y;
  };

  const sellerBody = [
    input.seller.legalName ?? input.seller.brandName,
    input.seller.address ?? '',
    input.seller.stateName ? `${input.seller.stateName}, India` : 'India',
    input.seller.gstin ? `GSTIN: ${input.seller.gstin}` : '',
  ];

  const buyerBody = [input.billTo.name, ...input.billTo.lines];
  if (input.billTo.phone) buyerBody.push(`Phone: ${input.billTo.phone}`);
  if (input.billTo.email) buyerBody.push(input.billTo.email);

  const leftEnd = block(MARGIN, top, 'Sold by', sellerBody);
  const rightEnd = block(rightX, top, 'Billed to', buyerBody);

  // "Shipped to" stacks BELOW "Billed to" in the same column. Drawing both from
  // the same top overlapped the two addresses into an unreadable smear whenever
  // a customer shipped to an address other than the billing one.
  let y = Math.max(leftEnd, rightEnd) + 10;
  if (input.shipTo) {
    y = block(rightX, y, 'Shipped to', [input.shipTo.name, ...input.shipTo.lines]) + 10;
  }

  // Payment strip. Kept to status/method/reference — never card, bank or OTP data.
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, 26, 4).fill(BRAND_SOFT);
  doc.fillColor(INK).font('Helvetica').fontSize(8.5);
  const cells = [
    `Payment status:  ${input.payment.status}`,
    `Method:  ${input.payment.method}`,
    input.payment.transactionId ? `Reference:  ${input.payment.transactionId}` : null,
  ].filter(Boolean) as string[];
  const cellWidth = CONTENT_WIDTH / cells.length;
  cells.forEach((cell, i) => {
    doc.text(cell, MARGIN + 10 + i * cellWidth, y + 9, { width: cellWidth - 12 });
  });

  return y + 38;
}

function columnX(index: number): number {
  return MARGIN + COLS.slice(0, index).reduce((s, c) => s + c.width, 0);
}

function drawTableHead(doc: Doc, y: number): number {
  doc.rect(MARGIN, y, CONTENT_WIDTH, 18).fill(INK);
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.5);
  COLS.forEach((col, i) => {
    doc.text(col.label, columnX(i) + 4, y + 5.5, { width: col.width - 8, align: col.align });
  });
  return y + 18;
}

/** Where the table must stop on a page before continuing on the next one. */
const TABLE_BOTTOM = PAGE.height - MARGIN - 44;

function drawItemsTable(doc: Doc, lines: InvoiceLine[], startY: number): number {
  let y = drawTableHead(doc, startY);

  for (const [i, line] of lines.entries()) {
    // Measure first, so a row is never split across a page break.
    const descriptionParts = [line.sku ? `SKU: ${line.sku}` : null, line.hsn ? `HSN: ${line.hsn}` : null]
      .filter(Boolean)
      .join('   ');
    const nameHeight = doc.font('Helvetica-Bold').fontSize(8.5).heightOfString(line.name, {
      width: COLS[1]!.width - 8,
    });
    const rowHeight = Math.max(24, nameHeight + (descriptionParts ? 11 : 0) + 10);

    if (y + rowHeight > TABLE_BOTTOM) {
      doc.addPage();
      // Repeat the column headings so a continuation page is readable alone.
      y = drawTableHead(doc, MARGIN);
    }

    if (i % 2 === 1) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, rowHeight).fill('#FAFBFD');
    }

    doc.fillColor(INK).font('Helvetica').fontSize(8.5);
    doc.text(String(line.serial), columnX(0) + 2, y + 6, { width: COLS[0]!.width - 4 });

    doc.font('Helvetica-Bold').text(line.name, columnX(1) + 4, y + 5, { width: COLS[1]!.width - 8 });
    if (descriptionParts) {
      doc
        .fillColor(MUTED)
        .font('Helvetica')
        .fontSize(7)
        .text(descriptionParts, columnX(1) + 4, doc.y + 1, { width: COLS[1]!.width - 8 });
    }

    doc.fillColor(INK).font('Helvetica').fontSize(8.5);
    const cells: Array<[number, string]> = [
      [2, String(line.quantity)],
      [3, money(line.unitPrice)],
      [4, money(line.taxableValue)],
      [5, `${money(line.gstAmount)}\n${line.gstRate}%`],
      [6, money(line.lineTotal)],
    ];
    for (const [idx, text] of cells) {
      doc.text(text, columnX(idx) + 4, y + 6, {
        width: COLS[idx]!.width - 8,
        align: COLS[idx]!.align,
        lineGap: -1,
      });
    }

    y += rowHeight;
    doc.moveTo(MARGIN, y).lineTo(MARGIN + CONTENT_WIDTH, y).strokeColor(RULE).lineWidth(0.5).stroke();
  }

  return y + 12;
}

function drawTotals(
  doc: Doc,
  input: InvoicePdfInput,
  model: Pick<ReturnType<typeof buildInvoiceModel>, 'taxRows' | 'totals'>,
  startY: number,
): number {
  const { taxRows, totals } = model;
  const rows: Array<[string, string, boolean]> = [['Taxable value', money(totals.taxableValue), false]];

  for (const row of taxRows) {
    if (totals.interState) {
      rows.push([`IGST @ ${row.gstRate}%`, money(row.igst), false]);
    } else {
      rows.push([`CGST @ ${row.gstRate / 2}%`, money(row.cgst), false]);
      rows.push([`SGST @ ${row.gstRate / 2}%`, money(row.sgst), false]);
    }
  }
  if (totals.orderDiscount > 0) rows.push(['Discount', `- ${money(totals.orderDiscount)}`, false]);
  rows.push(['Shipping', totals.shipping > 0 ? money(totals.shipping) : 'FREE', false]);
  if (totals.codFee > 0) rows.push(['Payment handling fee (COD)', money(totals.codFee), false]);
  rows.push(['Grand total', money(totals.grandTotal), true]);

  const boxWidth = 230;
  const boxX = MARGIN + CONTENT_WIDTH - boxWidth;
  const boxHeight = rows.length * 15 + 18;

  // Keep the whole totals block together; push to a new page if it would split.
  let y = startY;
  if (y + boxHeight > TABLE_BOTTOM) {
    doc.addPage();
    y = MARGIN;
  }

  doc.roundedRect(boxX, y, boxWidth, boxHeight, 4).fillAndStroke('#FFFFFF', RULE);

  let rowY = y + 9;
  for (const [label, value, emphasis] of rows) {
    if (emphasis) {
      doc
        .moveTo(boxX + 10, rowY - 3)
        .lineTo(boxX + boxWidth - 10, rowY - 3)
        .strokeColor(RULE)
        .lineWidth(0.5)
        .stroke();
      rowY += 3;
    }
    doc
      .fillColor(emphasis ? INK : MUTED)
      .font(emphasis ? 'Helvetica-Bold' : 'Helvetica')
      .fontSize(emphasis ? 10.5 : 8.5)
      .text(label, boxX + 10, rowY, { width: boxWidth - 110 })
      .text(value, boxX + boxWidth - 110, rowY, { width: 100, align: 'right' });
    rowY += emphasis ? 16 : 15;
  }

  // Amount in words is conventional on Indian invoices and helps dispute
  // resolution when a figure is smudged in print.
  doc
    .fillColor(MUTED)
    .font('Helvetica-Oblique')
    .fontSize(8)
    .text(`Total tax: ${money(totals.totalTax)}   ·   ${totals.interState ? 'Inter-state supply (IGST)' : 'Intra-state supply (CGST + SGST)'}`, MARGIN, y + 6, {
      width: boxX - MARGIN - 16,
    });

  if (Math.abs(totals.reconciliationDelta) >= 0.01) {
    // The invoice must equal what the customer was charged. If it does not, say
    // so on the document rather than printing a figure nobody can reconcile.
    doc
      .fillColor('#B42318')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(
        `Recorded order total ${money(totals.recordedTotal)} — please contact support before filing.`,
        MARGIN,
        y + 24,
        { width: boxX - MARGIN - 16 },
      );
  }

  return y + boxHeight + 16;
}

function drawClosing(doc: Doc, input: InvoicePdfInput, startY: number) {
  const blockHeight = 22 + input.terms.length * 13 + 34;
  let y = startY;
  if (y + blockHeight > TABLE_BOTTOM) {
    doc.addPage();
    y = MARGIN;
  }
  // Anchor the closing block to the foot of the page when the invoice is short,
  // so a one-line order does not leave half an A4 sheet blank between the
  // totals and the footer.
  y = Math.max(y, TABLE_BOTTOM - blockHeight);

  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(7.5).text('TERMS & CONDITIONS', MARGIN, y, {
    characterSpacing: 0.8,
  });
  doc.fillColor(MUTED).font('Helvetica').fontSize(7.5);
  let termY = y + 12;
  for (const term of input.terms) {
    doc.text(`•  ${term}`, MARGIN, termY, { width: CONTENT_WIDTH - 180 });
    termY = doc.y + 2;
  }

  // Signature block, right-aligned opposite the terms.
  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7.5)
    .text(`For ${input.seller.legalName ?? input.seller.brandName}`, MARGIN + CONTENT_WIDTH - 170, y, {
      width: 170,
      align: 'right',
    });
  doc
    .moveTo(MARGIN + CONTENT_WIDTH - 150, y + 44)
    .lineTo(MARGIN + CONTENT_WIDTH, y + 44)
    .strokeColor(RULE)
    .lineWidth(0.5)
    .stroke();
  doc.text('Authorised signatory', MARGIN + CONTENT_WIDTH - 170, y + 48, { width: 170, align: 'right' });
}

/**
 * The footer is drawn deliberately below the text-flow bottom margin.
 *
 * PDFKit auto-paginates when written text crosses that margin, and because the
 * footer is written from inside the `pageAdded` handler, that produced an
 * infinite page-creation loop. Suppressing the bottom margin for the duration
 * of the footer keeps the band out of the flow entirely; everything here is
 * positioned absolutely, so nothing else depends on the margin.
 */
function drawFooter(doc: Doc, input: InvoicePdfInput, pageNumber: number) {
  const savedBottom = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  try {
    drawFooterBand(doc, input, pageNumber);
  } finally {
    doc.page.margins.bottom = savedBottom;
  }
}

function drawFooterBand(doc: Doc, input: InvoicePdfInput, pageNumber: number) {
  const y = PAGE.height - MARGIN - 26;
  doc.rect(MARGIN, y, CONTENT_WIDTH, 0.8).fill(RULE);

  doc
    .fillColor(INK)
    .font('Helvetica-Bold')
    .fontSize(8)
    .text(`Thank you for shopping with ${input.seller.brandName}`, MARGIN, y + 7, {
      width: CONTENT_WIDTH * 0.6,
    });

  const contact = [
    input.seller.supportEmail,
    input.seller.supportPhone,
    input.seller.website,
  ].filter(Boolean) as string[];

  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7)
    .text(
      `${input.seller.tagline}${contact.length ? `  ·  ${contact.join('  ·  ')}` : ''}`,
      MARGIN,
      y + 17,
      { width: CONTENT_WIDTH * 0.62 },
    );

  doc
    .fillColor(MUTED)
    .font('Helvetica')
    .fontSize(7)
    .text(
      `${input.seller.gstin ? `GSTIN ${input.seller.gstin}  ·  ` : ''}Computer-generated invoice  ·  Page ${pageNumber}`,
      MARGIN + CONTENT_WIDTH * 0.62,
      y + 12,
      { width: CONTENT_WIDTH * 0.38, align: 'right' },
    );
}
