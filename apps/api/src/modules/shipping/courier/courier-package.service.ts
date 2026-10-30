import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { OrdersRepository } from '../../orders/orders.repository';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { ShippingRepository } from '../shipping.repository';
import { ShippingService } from '../shipping.service';
import { estimatePackage } from '../package-estimator';
import { CourierRepository } from './courier.repository';
import {
  assertValidPackages,
  PACKAGE_TYPES,
  type NormalizedPackage,
  type PackageDraft,
  type PackageWarning,
} from './package-engine';
import { hashPackages } from './package-hash';

export interface SavePackagesInput {
  packages: PackageDraft[];
  reason?: string;
  /** Warning codes the admin has seen and accepted. Unacknowledged warnings block the save. */
  acknowledgedWarnings?: string[];
}

/**
 * Package entry for the multi-courier panel.
 *
 * The product's own dimensions (catalogue) and the final packed parcel are kept
 * apart: the catalogue estimate is only ever a suggestion, never silently used
 * as the parcel. Every edit is validated, must acknowledge any sanity warning,
 * and lands in an append-only revision log with who/when/why/before/after.
 */
@Injectable()
export class CourierPackageService {
  constructor(
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly repo: CourierRepository,
    private readonly legacyRepo: ShippingRepository,
    private readonly shipping: ShippingService,
  ) {}

  private async loadOrder(orderId: string) {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  /** Catalogue-derived estimate: the "original product dimensions", never the parcel. */
  private async catalogueEstimate(orderId: string) {
    const items = await this.orders.getItems(orderId);
    const variants = await this.orders.getVariants(items.map((i) => i.variantId));
    const est = estimatePackage(
      items.map((i) => ({ variantId: i.variantId, quantity: i.quantity, variantSku: i.variantSku })),
      variants as never,
    );
    return {
      weightGrams: Math.round(est.weightKg * 1000),
      lengthCm: est.length,
      widthCm: est.breadth,
      heightCm: est.height,
      itemsMissingWeight: est.itemsMissingWeight,
      itemsMissingDimensions: est.itemsMissingDims,
    };
  }

  /** Why the package cannot be edited right now, or null. */
  async lockReason(orderId: string): Promise<{ code: string; message: string; provider: string; cancellable: boolean } | null> {
    const active = await this.repo.getActiveShipmentForOrder(orderId);
    if (active) {
      const cancellable = ['BOOKED', 'LABEL_GENERATED', 'PICKUP_SCHEDULED', 'BOOKING_UNCERTAIN'].includes(active.status);
      return {
        code: 'PACKAGE_LOCKED_SHIPMENT_BOOKED',
        provider: active.provider,
        cancellable,
        message: cancellable
          ? `A ${active.provider} booking exists (${active.status}). Cancel it, then correct the package and book again — the courier bills what it was told at booking.`
          : `A ${active.provider} shipment is already ${active.status}; its package can no longer be changed here.`,
      };
    }
    const [legacy] = await this.legacyRepo.findByOrder(orderId);
    if (legacy && (legacy.shiprocketShipmentId || legacy.status === 'create_pending')) {
      return {
        code: 'PACKAGE_LOCKED_SHIPMENT_BOOKED',
        provider: 'shiprocket',
        cancellable: false,
        message: `A Shiprocket shipment is already booked${legacy.awbCode ? ` (AWB ${legacy.awbCode})` : ''}. Cancel it in the Shiprocket dashboard, then correct the package here and book again.`,
      };
    }
    return null;
  }

  async getForOrder(orderId: string) {
    const order = await this.loadOrder(orderId);
    const [saved, estimate, resolution, revisions, templates, lock] = await Promise.all([
      this.repo.getPackages(orderId),
      this.catalogueEstimate(orderId),
      this.shipping.resolveOrderPackage(orderId),
      this.repo.listRevisions(orderId),
      this.repo.listTemplates(),
      this.lockReason(orderId),
    ]);
    return {
      orderId,
      orderValue: Number(order.totalAmount),
      saved: saved
        ? { packages: saved.packages as NormalizedPackage[], packageHash: saved.packageHash, revision: saved.revision, updatedAt: saved.updatedAt }
        : null,
      /** Best available figures to pre-fill the form (measured packing, then catalogue). */
      suggestion: resolution.package
        ? {
            weightGrams: resolution.package.weightGrams,
            lengthCm: resolution.package.lengthCm,
            widthCm: resolution.package.widthCm,
            heightCm: resolution.package.heightCm,
            source: resolution.package.source,
          }
        : null,
      catalogueEstimate: estimate,
      revisions,
      templates,
      packageTypes: PACKAGE_TYPES,
      locked: lock,
    };
  }

  async save(orderId: string, input: SavePackagesInput, adminId?: string) {
    const order = await this.loadOrder(orderId);

    const lock = await this.lockReason(orderId);
    if (lock) throw new ConflictException({ statusCode: 409, code: lock.code, message: lock.message, meta: { provider: lock.provider, cancellable: lock.cancellable } });

    const estimate = await this.catalogueEstimate(orderId);
    const { packages, warnings } = assertValidPackages(input.packages, {
      catalogueWeightGrams: estimate.weightGrams,
      orderValue: Number(order.totalAmount),
    });

    const ack = new Set(input.acknowledgedWarnings ?? []);
    const unacknowledged: PackageWarning[] = warnings.filter((w) => !ack.has(w.code));
    if (unacknowledged.length) {
      throw new ConflictException({
        statusCode: 409,
        code: 'PACKAGE_WARNINGS_UNACKNOWLEDGED',
        message: 'Please confirm these measurements are correct before saving.',
        // The exception filter forwards only code/message/details/meta, so the list rides in meta.
        meta: { warnings: unacknowledged },
      });
    }

    const current = await this.repo.getPackages(orderId);
    const packageHash = hashPackages(packages);
    const changed = !current || current.packageHash !== packageHash;
    if (current && changed && (input.reason ?? '').trim().length < 3) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'PACKAGE_CORRECTION_REASON_REQUIRED',
        message: 'Say why the package is being corrected (at least 3 characters) — it is kept in the order history.',
      });
    }
    if (current && !changed) {
      // Handling notes may still have changed; store them without minting a new price-relevant revision.
      await this.repo.savePackages({
        orderId,
        packages,
        packageHash,
        catalogueEstimate: estimate,
        reason: input.reason?.trim() || 'Handling details updated',
        acknowledgedWarnings: [...ack],
        adminId,
      });
      return { ...(await this.getForOrder(orderId)), changed: false };
    }

    const { revision, previous } = await this.repo.savePackages({
      orderId,
      packages,
      packageHash,
      catalogueEstimate: estimate,
      reason: input.reason?.trim() || null,
      acknowledgedWarnings: [...ack],
      adminId,
    });

    const brief = (list: Array<{ weightGrams: number; lengthCm: number; widthCm: number; heightCm: number }>) =>
      list.map((p) => `${p.weightGrams} g, ${p.lengthCm}×${p.widthCm}×${p.heightCm} cm`).join(' + ');
    await this.orderEngine.appendNote(
      orderId,
      previous
        ? `Shipping package corrected (rev ${revision}): ${brief(previous.packages as never)} → ${brief(packages)}. Reason: ${input.reason?.trim()}`
        : `Shipping package recorded (rev ${revision}): ${brief(packages)}`,
      adminId,
      'admin',
      { packageHash, revision, acknowledgedWarnings: [...ack] },
    );

    return { ...(await this.getForOrder(orderId)), changed: true };
  }

  // ─── Templates ──────────────────────────────────────────────────────────────
  listTemplates(includeInactive = false) {
    return this.repo.listTemplates(includeInactive);
  }

  async createTemplate(
    dto: { name: string; packageType?: string; material?: string; lengthCm: number; widthCm: number; heightCm: number; tareGrams?: number },
    adminId?: string,
  ) {
    const first = assertValidPackages([{ weight: 1, weightUnit: 'g', length: dto.lengthCm, width: dto.widthCm, height: dto.heightCm, dimensionUnit: 'cm' }]).packages[0];
    if (!first) throw new BadRequestException('Invalid dimensions.');
    if (!dto.name?.trim()) throw new BadRequestException('Give the preset a name.');
    if (dto.packageType && !(PACKAGE_TYPES as readonly string[]).includes(dto.packageType)) throw new BadRequestException('Unknown package type.');
    try {
      const [row] = await this.repo.createTemplate({
        name: dto.name.trim().slice(0, 80),
        packageType: dto.packageType ?? 'BOX',
        material: dto.material?.trim() || null,
        lengthCm: String(first.lengthCm),
        widthCm: String(first.widthCm),
        heightCm: String(first.heightCm),
        tareGrams: Math.max(0, Math.round(dto.tareGrams ?? 0)),
        createdBy: adminId ?? null,
      });
      return row;
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw new ConflictException('A preset with this name already exists.');
      throw err;
    }
  }

  async setTemplateActive(id: string, active: boolean) {
    const t = await this.repo.getTemplate(id);
    if (!t) throw new NotFoundException('Preset not found');
    const [row] = await this.repo.updateTemplate(id, { active });
    return row;
  }
}
