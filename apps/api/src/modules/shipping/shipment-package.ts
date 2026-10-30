import { BadRequestException } from '@nestjs/common';
import { estimatePackage, type PackageLineItem, type PackageVariantDims } from './package-estimator';

/**
 * Where a shipment's package measurements came from. Ordered by authority:
 * a physically measured parcel always beats a computed estimate.
 */
export type ShipmentPackageSource = 'ADMIN_PACKAGE' | 'MEASURED_PACKING' | 'ORDER_OVERRIDE' | 'VARIANT_DEFAULT';

export interface ShipmentPackage {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  source: ShipmentPackageSource;
}

export interface ShipmentPackageMissing {
  weight: boolean;
  length: boolean;
  width: boolean;
  height: boolean;
}

export interface ShipmentPackageResolution {
  ready: boolean;
  package: ShipmentPackage | null;
  missing: ShipmentPackageMissing;
  /** Variant SKUs lacking a usable weight, for the admin's "fix the catalog" path. */
  variantsMissingWeight: string[];
  /** Variant SKUs lacking a complete L/W/H set. */
  variantsMissingDimensions: string[];
  /** What the variant defaults alone would have produced, for the admin UI. */
  estimatedFromVariants: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number };
}

/** A stored numeric column that may be null, empty, or a non-numeric string. */
type MaybeNumeric = string | number | null | undefined;

function positive(value: MaybeNumeric): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function kgToGrams(kg: number | null): number | undefined {
  return kg == null ? undefined : Math.round(kg * 1000);
}

export interface MeasuredPackageRow {
  packageWeightKg?: MaybeNumeric;
  lengthCm?: MaybeNumeric;
  breadthCm?: MaybeNumeric;
  heightCm?: MaybeNumeric;
}

export interface ResolveShipmentPackageInput {
  items: PackageLineItem[];
  variants: Array<{ variant: PackageVariantDims }>;
  /** Measured parcel recorded on the packing job. Kilograms, as stored. */
  packing?: MeasuredPackageRow | null;
  /** Per-order override already persisted on the shipment row. */
  override?: MeasuredPackageRow | null;
  /**
   * Final packed parcel an admin entered in the multi-courier shipping panel
   * (order_shipment_packages), already in grams/cm. When present it wins: it is
   * the most recent deliberate human statement of what is in the box.
   */
  adminPackage?: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number } | null;
}

/**
 * The one place that decides what package a shipment is made of.
 *
 * Precedence is applied to the package as a whole rather than field by field,
 * so a carton is never assembled out of a measured weight and unrelated
 * estimated dimensions:
 *
 *   0. ADMIN_PACKAGE     — an admin entered the final packed parcel in the shipping panel
 *   1. MEASURED_PACKING  — warehouse staff physically weighed and measured it
 *   2. ORDER_OVERRIDE    — package already persisted against this shipment
 *   3. VARIANT_DEFAULT   — computed from the catalog per-variant logistics data
 *   4. otherwise: not ready — the caller must block, never substitute defaults
 *
 * Rate quoting, shipment creation, courier selection, AWB assignment, label
 * generation and the admin readiness panel all call this, so no two parts of
 * the system can disagree about what is in the box.
 */
export function resolveShipmentPackage(input: ResolveShipmentPackageInput): ShipmentPackageResolution {
  const estimate = estimatePackage(input.items, input.variants);
  const estimatedFromVariants = {
    weightGrams: Math.round(estimate.weightKg * 1000),
    lengthCm: estimate.length,
    widthCm: estimate.breadth,
    heightCm: estimate.height,
  };

  const candidates: Array<{ source: ShipmentPackageSource; pkg: Partial<ShipmentPackage> }> = [
    {
      source: 'ADMIN_PACKAGE',
      pkg: {
        weightGrams: positive(input.adminPackage?.weightGrams) ?? undefined,
        lengthCm: positive(input.adminPackage?.lengthCm) ?? undefined,
        widthCm: positive(input.adminPackage?.widthCm) ?? undefined,
        heightCm: positive(input.adminPackage?.heightCm) ?? undefined,
      },
    },
    { source: 'MEASURED_PACKING', pkg: fromRow(input.packing) },
    { source: 'ORDER_OVERRIDE', pkg: fromRow(input.override) },
    {
      source: 'VARIANT_DEFAULT',
      pkg: {
        weightGrams: positive(estimatedFromVariants.weightGrams) ?? undefined,
        lengthCm: positive(estimatedFromVariants.lengthCm) ?? undefined,
        widthCm: positive(estimatedFromVariants.widthCm) ?? undefined,
        heightCm: positive(estimatedFromVariants.heightCm) ?? undefined,
      },
    },
  ];

  for (const candidate of candidates) {
    const { weightGrams, lengthCm, widthCm, heightCm } = candidate.pkg;
    if (weightGrams && lengthCm && widthCm && heightCm) {
      return {
        ready: true,
        package: { weightGrams, lengthCm, widthCm, heightCm, source: candidate.source },
        missing: { weight: false, length: false, width: false, height: false },
        variantsMissingWeight: estimate.itemsMissingWeight,
        variantsMissingDimensions: estimate.itemsMissingDims,
        estimatedFromVariants,
      };
    }
  }

  // Nothing complete. Report per-field gaps against the best data available so
  // the admin form can pre-fill what we do know and ask only for the rest.
  const best = candidates.reduce<Partial<ShipmentPackage>>(
    (acc, c) => ({
      weightGrams: acc.weightGrams ?? c.pkg.weightGrams,
      lengthCm: acc.lengthCm ?? c.pkg.lengthCm,
      widthCm: acc.widthCm ?? c.pkg.widthCm,
      heightCm: acc.heightCm ?? c.pkg.heightCm,
    }),
    {},
  );

  return {
    ready: false,
    package: null,
    missing: {
      weight: !best.weightGrams,
      length: !best.lengthCm,
      width: !best.widthCm,
      height: !best.heightCm,
    },
    variantsMissingWeight: estimate.itemsMissingWeight,
    variantsMissingDimensions: estimate.itemsMissingDims,
    estimatedFromVariants,
  };
}

function fromRow(row: MeasuredPackageRow | null | undefined): Partial<ShipmentPackage> {
  return {
    weightGrams: kgToGrams(positive(row?.packageWeightKg)),
    lengthCm: positive(row?.lengthCm) ?? undefined,
    widthCm: positive(row?.breadthCm) ?? undefined,
    heightCm: positive(row?.heightCm) ?? undefined,
  };
}

/**
 * Structured 400 for an unshippable package.
 *
 * The admin UI renders a package-entry form from `missing` directly. It must
 * never have to parse the human-readable message to work out which fields to
 * show — that coupling breaks the moment the wording changes.
 */
export class ShipmentPackageDataMissingException extends BadRequestException {
  constructor(resolution: ShipmentPackageResolution) {
    const gaps = (['weight', 'length', 'width', 'height'] as const).filter((k) => resolution.missing[k]);
    super({
      statusCode: 400,
      code: 'SHIPMENT_PACKAGE_DATA_MISSING',
      message: 'Package information is required before creating the shipment.',
      missing: resolution.missing,
      missingFields: gaps,
      variantsMissingWeight: resolution.variantsMissingWeight,
      variantsMissingDimensions: resolution.variantsMissingDimensions,
      estimatedFromVariants: resolution.estimatedFromVariants,
    });
  }
}

const MEASUREMENT_LIMITS = {
  weightGrams: { max: 50_000, label: 'Weight', unit: 'g' },
  lengthCm: { max: 300, label: 'Length', unit: 'cm' },
  widthCm: { max: 300, label: 'Width', unit: 'cm' },
  heightCm: { max: 300, label: 'Height', unit: 'cm' },
} as const;

type MeasurementKey = keyof typeof MEASUREMENT_LIMITS;

/** Reject nonsense before it reaches the database or Shiprocket. */
export function validateMeasuredPackage(input: {
  weightGrams?: unknown;
  lengthCm?: unknown;
  widthCm?: unknown;
  heightCm?: unknown;
}): Record<MeasurementKey, number> {
  const out = {} as Record<MeasurementKey, number>;
  const errors: string[] = [];

  for (const key of Object.keys(MEASUREMENT_LIMITS) as MeasurementKey[]) {
    const { max, label, unit } = MEASUREMENT_LIMITS[key];
    const raw = input[key];
    if (raw === null || raw === undefined || raw === '') {
      errors.push(`${label} is required.`);
      continue;
    }
    const n = Number(raw);
    if (!Number.isFinite(n)) errors.push(`${label} must be a number.`);
    else if (n <= 0) errors.push(`${label} must be greater than 0.`);
    else if (n > max) errors.push(`${label} must be at most ${max}${unit}.`);
    else out[key] = Math.round(n * 1000) / 1000;
  }

  if (errors.length) {
    throw new BadRequestException({
      statusCode: 400,
      code: 'INVALID_PACKAGE_MEASUREMENTS',
      message: errors.join(' '),
      errors,
    });
  }
  return out;
}
