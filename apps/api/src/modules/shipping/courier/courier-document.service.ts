import { createHash } from 'crypto';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { MediaStorageService } from '../../media/media-storage.service';
import { OrdersRepository } from '../../orders/orders.repository';
import { CourierRepository, type CourierShipmentRow } from './courier.repository';
import { CourierProviderRegistry } from './courier-provider.registry';
import { mergeLabelDocuments, type MergeInput, type MergeResult } from './label-merge';

type DocFormat = 'PDF' | 'PNG' | 'ZPL';

const MIME: Record<DocFormat, string> = { PDF: 'application/pdf', PNG: 'image/png', ZPL: 'text/plain; charset=utf-8' };
const EXT: Record<DocFormat, string> = { PDF: 'pdf', PNG: 'png', ZPL: 'zpl' };

export interface StoredLabel {
  bytes: Buffer;
  format: DocFormat;
  mime: string;
  filename: string;
  /** 'stored' = our R2 copy; 'provider' = re-fetched live from the courier. */
  source: 'stored' | 'provider';
}

/**
 * Provider-issued documents, kept exactly as received.
 *
 * The bytes Amazon returns are written to R2 untouched (hashed, never re-encoded
 * or edited) — a label is a courier-controlled artefact with a barcode the
 * sorting hubs scan, so we never redraw it. Reprinting reads the stored copy and
 * never creates a booking.
 */
@Injectable()
export class CourierDocumentService {
  private readonly logger = new Logger(CourierDocumentService.name);

  constructor(
    private readonly storage: MediaStorageService,
    private readonly orders: OrdersRepository,
    private readonly repo: CourierRepository,
    private readonly registry: CourierProviderRegistry,
  ) {}

  private key(orderNumber: string, shipmentId: string, type: string, format: DocFormat) {
    const safe = orderNumber.replace(/[^A-Za-z0-9_-]/g, '_');
    return `shipping/documents/${safe}/${shipmentId}-${type.toLowerCase()}.${EXT[format]}`;
  }

  /** Stores one document. Returns false (and logs) if R2 is unavailable — the booking itself must not fail for that. */
  async store(shipment: CourierShipmentRow, orderNumber: string, doc: { type: string; format: DocFormat; content: Buffer }): Promise<boolean> {
    if (!this.storage.isConfigured) {
      this.logger.warn(`COURIER_DOC_NOT_STORED shipment=${shipment.id} reason=r2_not_configured — label can be re-fetched from the courier`);
      return false;
    }
    const key = this.key(orderNumber, shipment.id, doc.type, doc.format);
    try {
      await this.storage.uploadBuffer(key, doc.content, MIME[doc.format], 'private, max-age=0');
      await this.repo.upsertDocument({
        shipmentId: shipment.id,
        type: doc.type,
        format: doc.format,
        r2Key: key,
        sha256: createHash('sha256').update(doc.content).digest('hex'),
        sizeBytes: doc.content.length,
      });
      return true;
    } catch (err) {
      this.logger.error(`COURIER_DOC_STORE_FAILED shipment=${shipment.id} reason=${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /**
   * The label bytes for printing. Prefers our stored original; if it is missing
   * (R2 was down at booking, or not configured) it asks the courier for the same
   * document again and stores it — still no new booking.
   */
  async getLabel(shipmentId: string, format?: DocFormat): Promise<StoredLabel> {
    const shipment = await this.repo.getShipment(shipmentId);
    if (!shipment) throw new NotFoundException('Shipment not found');
    const [order] = await this.orders.findById(shipment.orderId);
    const orderNumber = order?.orderNumber ?? shipment.orderId;

    const doc = await this.repo.getDocument(shipmentId, 'LABEL', format);
    if (doc && this.storage.isConfigured) {
      try {
        const bytes = await this.storage.downloadBuffer(doc.r2Key);
        const digest = createHash('sha256').update(bytes).digest('hex');
        if (digest === doc.sha256) {
          return { bytes, format: doc.format as DocFormat, mime: MIME[doc.format as DocFormat], filename: this.filename(shipment, doc.format as DocFormat), source: 'stored' };
        }
        this.logger.error(`COURIER_DOC_HASH_MISMATCH shipment=${shipmentId} — stored label differs from what was received; re-fetching`);
      } catch (err) {
        this.logger.warn(`COURIER_DOC_READ_FAILED shipment=${shipmentId} reason=${err instanceof Error ? err.message : String(err)}`);
      }
    }
    return this.refetch(shipment, orderNumber, format ?? 'PDF');
  }

  /** One PDF of many labels for bulk printing; per-label failures are reported, not fatal. */
  async mergeLabels(shipmentIds: string[]): Promise<MergeResult> {
    const items: MergeInput[] = [];
    const failed: MergeResult['skipped'] = [];
    for (const id of [...new Set(shipmentIds)]) {
      try {
        const l = await this.getLabel(id);
        items.push({ shipmentId: id, label: l.filename, format: l.format, bytes: l.bytes });
      } catch (err) {
        failed.push({ shipmentId: id, label: id, reason: err instanceof Error ? err.message : 'No label' });
      }
    }
    const merged = await mergeLabelDocuments(items);
    return { ...merged, skipped: [...failed, ...merged.skipped] };
  }

  private async refetch(shipment: CourierShipmentRow, orderNumber: string, format: DocFormat): Promise<StoredLabel> {
    if (shipment.provider !== 'amazon_shipping' || !shipment.providerShipmentId) {
      throw new NotFoundException('No stored label for this shipment, and the courier cannot re-issue it.');
    }
    const docs = await this.registry.amazonProvider.fetchDocuments(shipment.providerShipmentId, `${orderNumber}-1`, format);
    const label = docs.find((d) => d.type === 'LABEL') ?? docs[0];
    if (!label) throw new NotFoundException('The courier returned no label for this shipment.');
    await this.store(shipment, orderNumber, { type: 'LABEL', format: label.format, content: label.content });
    await this.repo.transitionShipmentStatus(shipment.id, ['BOOKED'], 'LABEL_GENERATED');
    return { bytes: label.content, format: label.format, mime: MIME[label.format], filename: this.filename(shipment, label.format), source: 'provider' };
  }

  private filename(s: CourierShipmentRow, format: DocFormat) {
    return `label-${s.trackingId ?? s.id}.${EXT[format]}`;
  }
}
