import { PDFDocument } from 'pdf-lib';

export interface MergeInput {
  shipmentId: string;
  label: string;
  format: 'PDF' | 'PNG' | 'ZPL';
  bytes: Buffer;
}

export interface MergeResult {
  pdf: Buffer | null;
  included: string[];
  skipped: Array<{ shipmentId: string; label: string; reason: string }>;
}

/** 4 x 6 inch in PDF points (72 pt/in), the standard thermal label page. */
const THERMAL_W = 288;
const THERMAL_H = 432;

/**
 * Concatenates courier labels into one printable PDF for bulk printing.
 *
 * Each label's pages are copied as-is — nothing is redrawn, cropped or edited,
 * so barcodes and mandatory courier text are untouched. A PNG label is placed
 * unscaled-in-aspect on a 4×6 page (it is already the courier's image). ZPL is
 * printer-language, not a document, so it is reported as skipped rather than
 * mangled. One unreadable label never spoils the rest.
 */
export async function mergeLabelDocuments(items: MergeInput[]): Promise<MergeResult> {
  const out = await PDFDocument.create();
  const included: string[] = [];
  const skipped: MergeResult['skipped'] = [];

  for (const it of items) {
    try {
      if (it.format === 'PDF') {
        const src = await PDFDocument.load(it.bytes, { ignoreEncryption: false });
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
      } else if (it.format === 'PNG') {
        const img = await out.embedPng(it.bytes);
        const page = out.addPage([THERMAL_W, THERMAL_H]);
        const scale = Math.min(THERMAL_W / img.width, THERMAL_H / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        page.drawImage(img, { x: (THERMAL_W - w) / 2, y: THERMAL_H - h, width: w, height: h });
      } else {
        skipped.push({ shipmentId: it.shipmentId, label: it.label, reason: 'ZPL labels print directly on a Zebra printer; they cannot be combined into a PDF.' });
        continue;
      }
      included.push(it.shipmentId);
    } catch (err) {
      skipped.push({ shipmentId: it.shipmentId, label: it.label, reason: err instanceof Error ? `Unreadable label (${err.message})` : 'Unreadable label' });
    }
  }

  return { pdf: included.length ? Buffer.from(await out.save()) : null, included, skipped };
}
