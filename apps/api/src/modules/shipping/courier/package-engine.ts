import { BadRequestException } from '@nestjs/common';

/**
 * Package entry, validation and chargeable-weight maths for every courier.
 *
 * Pure and dependency-light on purpose: the admin form mirrors these rules so
 * staff see an error while typing, and the API re-applies them so a hand-made
 * request cannot get a nonsense parcel to a courier. Anything that would make a
 * courier bill us for a parcel we did not actually send is either rejected
 * (hard error) or flagged for explicit acknowledgement (warning).
 */

export type WeightUnit = 'g' | 'kg';
export type LengthUnit = 'cm' | 'in';

export const PACKAGE_TYPES = ['BOX', 'POLY_MAILER', 'ENVELOPE', 'TUBE', 'OTHER'] as const;
export type PackageType = (typeof PACKAGE_TYPES)[number];

export interface PackageDraft {
  weight: number | string;
  weightUnit: WeightUnit;
  length: number | string;
  width: number | string;
  height: number | string;
  dimensionUnit: LengthUnit;
  packageType?: PackageType;
  material?: string | null;
  declaredValue?: number | string | null;
  contents?: string | null;
  fragile?: boolean;
  instructions?: string | null;
}

/** A parcel in canonical units (grams / centimetres), plus the handling metadata. */
export interface NormalizedPackage {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  packageType: PackageType;
  material: string | null;
  declaredValue: number | null;
  contents: string | null;
  fragile: boolean;
  instructions: string | null;
  /** What was typed, so a correction can show "you entered 2 kg". */
  entered: Pick<PackageDraft, 'weight' | 'weightUnit' | 'length' | 'width' | 'height' | 'dimensionUnit'>;
}

export const CM_PER_INCH = 2.54;

/** Hard ceilings. Providers may declare tighter ones through their capabilities. */
export const PACKAGE_HARD_LIMITS = {
  weightGrams: 50_000,
  edgeCm: 300,
  /** Sum of the two shorter edges plus the longest, a common courier "girth" cap. */
  maxDeclaredValue: 1_000_000,
} as const;

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

export const toGrams = (value: number, unit: WeightUnit) => Math.round(unit === 'kg' ? value * 1000 : value);
export const toCm = (value: number, unit: LengthUnit) => round2(unit === 'in' ? value * CM_PER_INCH : value);

export type PackageField = 'weight' | 'length' | 'width' | 'height' | 'declaredValue' | 'packageType';

export interface PackageWarning {
  /** Stable code the admin acknowledges and the audit log records. */
  code:
    | 'WEIGHT_LOOKS_LIKE_GRAMS'
    | 'WEIGHT_LOOKS_LIKE_KG'
    | 'WEIGHT_FAR_FROM_CATALOGUE'
    | 'BOX_MUCH_BIGGER_THAN_WEIGHT'
    | 'VERY_LARGE_PARCEL'
    | 'DIMENSIONS_LOOK_LIKE_INCHES'
    | 'DECLARED_VALUE_MISMATCH';
  message: string;
}

export interface PackageValidation {
  ok: boolean;
  errors: Partial<Record<PackageField, string>>;
  package: NormalizedPackage | null;
  warnings: PackageWarning[];
}

export interface PackageContext {
  /** What the catalogue says the order weighs, for the "far from catalogue" check. */
  catalogueWeightGrams?: number | null;
  /** Order value, to catch a declared value typed with an extra zero. */
  orderValue?: number | null;
}

function parsePositive(raw: number | string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'string' && raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : Number.NaN;
}

/**
 * Validates one package and converts it to canonical units.
 *
 * Errors block. Warnings do not, but each one must be acknowledged by the admin
 * before booking — they exist for the mistakes that are valid numbers but
 * almost certainly wrong (2000 typed as kg, inches typed as centimetres).
 */
export function validatePackage(draft: PackageDraft, ctx: PackageContext = {}): PackageValidation {
  const errors: PackageValidation['errors'] = {};
  const warnings: PackageWarning[] = [];

  const w = parsePositive(draft.weight);
  const l = parsePositive(draft.length);
  const wd = parsePositive(draft.width);
  const h = parsePositive(draft.height);

  const check = (field: PackageField, label: string, n: number | null, max: number, unit: string) => {
    if (n === null) errors[field] = `${label} is required.`;
    else if (Number.isNaN(n)) errors[field] = `${label} must be a number.`;
    else if (n <= 0) errors[field] = `${label} must be greater than 0.`;
    else if (n > max) errors[field] = `${label} must be at most ${round3(max)} ${unit}.`;
  };

  const maxWeight = draft.weightUnit === 'kg' ? PACKAGE_HARD_LIMITS.weightGrams / 1000 : PACKAGE_HARD_LIMITS.weightGrams;
  const maxEdge = draft.dimensionUnit === 'in' ? PACKAGE_HARD_LIMITS.edgeCm / CM_PER_INCH : PACKAGE_HARD_LIMITS.edgeCm;
  check('weight', 'Weight', w, maxWeight, draft.weightUnit);
  check('length', 'Length', l, maxEdge, draft.dimensionUnit);
  check('width', 'Width', wd, maxEdge, draft.dimensionUnit);
  check('height', 'Height', h, maxEdge, draft.dimensionUnit);

  if (draft.packageType !== undefined && !PACKAGE_TYPES.includes(draft.packageType)) {
    errors.packageType = 'Unknown package type.';
  }

  const declared = parsePositive(draft.declaredValue ?? null);
  if (declared !== null) {
    if (Number.isNaN(declared) || declared < 0) errors.declaredValue = 'Declared value must be a positive number.';
    else if (declared > PACKAGE_HARD_LIMITS.maxDeclaredValue) errors.declaredValue = 'Declared value is unrealistically high.';
  }

  if (Object.keys(errors).length > 0 || w === null || l === null || wd === null || h === null) {
    return { ok: false, errors, package: null, warnings };
  }

  const weightGrams = toGrams(w, draft.weightUnit);
  const lengthCm = toCm(l, draft.dimensionUnit);
  const widthCm = toCm(wd, draft.dimensionUnit);
  const heightCm = toCm(h, draft.dimensionUnit);

  if (weightGrams < 1) errors.weight = 'Weight must be at least 1 g.';
  if (lengthCm < 0.1 || widthCm < 0.1 || heightCm < 0.1) errors.length = 'Dimensions must be at least 0.1 cm.';
  if (Object.keys(errors).length > 0) return { ok: false, errors, package: null, warnings };

  // ── Warnings: valid numbers that are probably a slip ──────────────────────
  if (draft.weightUnit === 'kg' && w > 25) {
    warnings.push({
      code: 'WEIGHT_LOOKS_LIKE_GRAMS',
      message: `${w} kg is very heavy for a toy parcel. Did you type grams into the kg field?`,
    });
  }
  if (draft.weightUnit === 'g' && weightGrams < 20) {
    warnings.push({
      code: 'WEIGHT_LOOKS_LIKE_KG',
      message: `${weightGrams} g is extremely light. Did you type kilograms into the g field?`,
    });
  }
  const longest = Math.max(lengthCm, widthCm, heightCm);
  if (longest >= 120) {
    warnings.push({ code: 'VERY_LARGE_PARCEL', message: `The longest side is ${longest} cm — please confirm the measurements.` });
  }
  if (draft.dimensionUnit === 'cm' && longest <= 4) {
    warnings.push({
      code: 'DIMENSIONS_LOOK_LIKE_INCHES',
      message: 'Every side is 4 cm or less. Were these measured in inches?',
    });
  }
  const catalogue = ctx.catalogueWeightGrams ?? 0;
  if (catalogue > 0) {
    // Packaging adds weight, so only flag an actual weight far outside a sane band.
    if (weightGrams < catalogue * 0.6 || weightGrams > catalogue * 3 + 500) {
      warnings.push({
        code: 'WEIGHT_FAR_FROM_CATALOGUE',
        message: `Entered ${weightGrams} g but the items in this order weigh about ${Math.round(catalogue)} g before packaging.`,
      });
    }
  }
  const volumetricKg = (lengthCm * widthCm * heightCm) / 5000;
  if (volumetricKg > 8 * (weightGrams / 1000) && volumetricKg > 3) {
    warnings.push({
      code: 'BOX_MUCH_BIGGER_THAN_WEIGHT',
      message: 'The box is much larger than its contents suggest. You will be billed for volume, not weight — consider a smaller carton.',
    });
  }
  if (declared !== null && ctx.orderValue && ctx.orderValue > 0 && declared > ctx.orderValue * 2) {
    warnings.push({
      code: 'DECLARED_VALUE_MISMATCH',
      message: `Declared value ₹${declared} is more than twice the order value ₹${ctx.orderValue}.`,
    });
  }

  return {
    ok: true,
    errors,
    warnings,
    package: {
      weightGrams,
      lengthCm,
      widthCm,
      heightCm,
      packageType: draft.packageType ?? 'BOX',
      material: draft.material?.trim() || null,
      declaredValue: declared,
      contents: draft.contents?.trim() || null,
      fragile: Boolean(draft.fragile),
      instructions: draft.instructions?.trim() || null,
      entered: {
        weight: draft.weight,
        weightUnit: draft.weightUnit,
        length: draft.length,
        width: draft.width,
        height: draft.height,
        dimensionUnit: draft.dimensionUnit,
      },
    },
  };
}

/** Throws the same structured 400 shape the admin already understands. */
export function assertValidPackages(
  drafts: PackageDraft[],
  ctx: PackageContext = {},
  maxPackages = 10,
): { packages: NormalizedPackage[]; warnings: PackageWarning[] } {
  if (!Array.isArray(drafts) || drafts.length < 1 || drafts.length > maxPackages) {
    throw new BadRequestException({
      statusCode: 400,
      code: 'INVALID_PACKAGE_COUNT',
      message: `Provide between 1 and ${maxPackages} packages.`,
    });
  }
  const packages: NormalizedPackage[] = [];
  const warnings: PackageWarning[] = [];
  const errors: string[] = [];
  drafts.forEach((d, i) => {
    const res = validatePackage(d, ctx);
    if (!res.ok || !res.package) {
      for (const msg of Object.values(res.errors)) errors.push(drafts.length > 1 ? `Package ${i + 1}: ${msg}` : String(msg));
      return;
    }
    packages.push(res.package);
    warnings.push(...res.warnings);
  });
  if (errors.length) {
    throw new BadRequestException({
      statusCode: 400,
      code: 'INVALID_PACKAGE_MEASUREMENTS',
      message: errors.join(' '),
      details: errors.map((m) => ({ field: 'package', message: m })),
    });
  }
  return { packages, warnings };
}

// ─── Chargeable weight ────────────────────────────────────────────────────────

export type RoundingMode = 'CEIL_TO_SLAB' | 'NEAREST_SLAB' | 'NONE';

/** How one courier converts a parcel into a billable weight. */
export interface WeightPolicy {
  /** Volumetric kg = L×W×H cm ÷ divisor. Courier-specific; 5000 is only a common default. */
  volumetricDivisor: number;
  slabKg: number;
  rounding: RoundingMode;
  /** False when the figures are our assumption, not read from the courier's rate card. */
  verified: boolean;
  source: string;
}

export interface ChargeableBreakdown {
  actualKg: number;
  volumetricKg: number;
  billableKg: number;
  chargeableKg: number;
  basis: 'actual' | 'volumetric';
  divisor: number;
  slabKg: number;
  rounding: RoundingMode;
  verified: boolean;
  policySource: string;
  /** One sentence for the admin: why this weight is being billed. */
  explanation: string;
  /** What the courier itself reported on a quote, when it did. */
  courierReportedKg: number | null;
}

export function roundToSlab(kg: number, slabKg: number, mode: RoundingMode): number {
  if (mode === 'NONE' || slabKg <= 0) return round3(kg);
  const slabs = kg / slabKg;
  // The -1e-9 stops float noise (1.5000000001) from jumping a whole slab.
  const n = mode === 'CEIL_TO_SLAB' ? Math.ceil(slabs - 1e-9) : Math.round(slabs);
  return round3(Math.max(slabKg, n * slabKg));
}

export function computeChargeable(
  pkgs: Array<Pick<NormalizedPackage, 'weightGrams' | 'lengthCm' | 'widthCm' | 'heightCm'>>,
  policy: WeightPolicy,
  courierReportedKg: number | null = null,
): ChargeableBreakdown {
  const actualKg = pkgs.reduce((s, p) => s + p.weightGrams / 1000, 0);
  const volumetricKg = pkgs.reduce((s, p) => s + (p.lengthCm * p.widthCm * p.heightCm) / policy.volumetricDivisor, 0);
  const billableKg = Math.max(actualKg, volumetricKg);
  const chargeableKg = roundToSlab(billableKg, policy.slabKg, policy.rounding);
  const basis = volumetricKg > actualKg ? 'volumetric' : 'actual';

  const explanation =
    basis === 'volumetric'
      ? `The box is bulky for its weight: ${fmt(volumetricKg)} kg volumetric (L×W×H ÷ ${policy.volumetricDivisor}) is more than the ${fmt(actualKg)} kg actual weight, so the courier bills the volumetric weight.`
      : `The parcel is dense enough that its ${fmt(actualKg)} kg actual weight is more than the ${fmt(volumetricKg)} kg volumetric weight (÷ ${policy.volumetricDivisor}), so the courier bills the actual weight.`;

  return {
    actualKg: round3(actualKg),
    volumetricKg: round3(volumetricKg),
    billableKg: round3(billableKg),
    chargeableKg,
    basis,
    divisor: policy.volumetricDivisor,
    slabKg: policy.slabKg,
    rounding: policy.rounding,
    verified: policy.verified,
    policySource: policy.source,
    explanation:
      explanation +
      (policy.verified ? '' : ' (Divisor and rounding are our assumption for this courier — the courier quote is final.)'),
    courierReportedKg,
  };
}

const fmt = (n: number) => String(round3(n));
