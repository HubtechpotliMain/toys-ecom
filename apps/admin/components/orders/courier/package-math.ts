import type { LengthUnit, PackageDraft, WeightUnit } from '@/lib/api/courier';

/**
 * Live, in-browser mirror of apps/api/.../courier/package-engine.ts.
 *
 * It exists so staff see a mistake while typing. The API re-applies every rule,
 * so nothing here is trusted — a drift only means a different message, never a
 * bad parcel reaching a courier. Both sides are checked against the same worked
 * example (40×30×20 cm, 2 kg, ÷5000 → 4.8 kg volumetric).
 */

export const CM_PER_INCH = 2.54;
const HARD = { weightGrams: 50_000, edgeCm: 300 } as const;

export interface FieldErrors {
  weight?: string;
  length?: string;
  width?: string;
  height?: string;
  declaredValue?: string;
}

export interface LiveWarning {
  code: string;
  message: string;
}

const num = (raw: number | string | null | undefined): number | null => {
  if (raw === null || raw === undefined || (typeof raw === 'string' && raw.trim() === '')) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : Number.NaN;
};

export const toGrams = (v: number, u: WeightUnit) => Math.round(u === 'kg' ? v * 1000 : v);
export const toCm = (v: number, u: LengthUnit) => Math.round((u === 'in' ? v * CM_PER_INCH : v) * 100) / 100;

/** Re-expresses a typed number in another unit so the physical size does not change when the toggle flips. */
export function convertWeight(raw: string, from: WeightUnit, to: WeightUnit): string {
  const n = num(raw);
  if (n === null || Number.isNaN(n) || from === to) return raw;
  return String(Math.round((from === 'kg' ? n * 1000 : n / 1000) * 1000) / 1000);
}
export function convertLength(raw: string, from: LengthUnit, to: LengthUnit): string {
  const n = num(raw);
  if (n === null || Number.isNaN(n) || from === to) return raw;
  return String(Math.round((from === 'cm' ? n / CM_PER_INCH : n * CM_PER_INCH) * 100) / 100);
}

export function validateDraft(d: PackageDraft): FieldErrors {
  const e: FieldErrors = {};
  const check = (key: 'weight' | 'length' | 'width' | 'height', label: string, max: number, unit: string) => {
    const n = num(d[key]);
    if (n === null) e[key] = `${label} is required.`;
    else if (Number.isNaN(n)) e[key] = `${label} must be a number.`;
    else if (n <= 0) e[key] = `${label} must be greater than 0.`;
    else if (n > max) e[key] = `${label} must be at most ${Math.round(max * 1000) / 1000} ${unit}.`;
  };
  check('weight', 'Weight', d.weightUnit === 'kg' ? HARD.weightGrams / 1000 : HARD.weightGrams, d.weightUnit);
  const edge = d.dimensionUnit === 'in' ? HARD.edgeCm / CM_PER_INCH : HARD.edgeCm;
  check('length', 'Length', edge, d.dimensionUnit);
  check('width', 'Width', edge, d.dimensionUnit);
  check('height', 'Height', edge, d.dimensionUnit);
  return e;
}

export interface Normalized {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export function normalizeDraft(d: PackageDraft): Normalized | null {
  if (Object.keys(validateDraft(d)).length) return null;
  return {
    weightGrams: toGrams(Number(d.weight), d.weightUnit),
    lengthCm: toCm(Number(d.length), d.dimensionUnit),
    widthCm: toCm(Number(d.width), d.dimensionUnit),
    heightCm: toCm(Number(d.height), d.dimensionUnit),
  };
}

/** Same sanity checks the API raises as acknowledgeable warnings, shown before the save is attempted. */
export function liveWarnings(d: PackageDraft, catalogueWeightGrams: number): LiveWarning[] {
  const n = normalizeDraft(d);
  if (!n) return [];
  const out: LiveWarning[] = [];
  if (d.weightUnit === 'kg' && Number(d.weight) > 25) out.push({ code: 'WEIGHT_LOOKS_LIKE_GRAMS', message: `${d.weight} kg is very heavy for a toy parcel. Did you type grams into the kg field?` });
  if (d.weightUnit === 'g' && n.weightGrams < 20) out.push({ code: 'WEIGHT_LOOKS_LIKE_KG', message: `${n.weightGrams} g is extremely light. Did you type kilograms into the g field?` });
  const longest = Math.max(n.lengthCm, n.widthCm, n.heightCm);
  if (longest >= 120) out.push({ code: 'VERY_LARGE_PARCEL', message: `The longest side is ${longest} cm — please confirm the measurements.` });
  if (d.dimensionUnit === 'cm' && longest <= 4) out.push({ code: 'DIMENSIONS_LOOK_LIKE_INCHES', message: 'Every side is 4 cm or less. Were these measured in inches?' });
  if (catalogueWeightGrams > 0 && (n.weightGrams < catalogueWeightGrams * 0.6 || n.weightGrams > catalogueWeightGrams * 3 + 500)) {
    out.push({ code: 'WEIGHT_FAR_FROM_CATALOGUE', message: `Entered ${n.weightGrams} g but the items in this order weigh about ${Math.round(catalogueWeightGrams)} g before packaging.` });
  }
  const volKg = (n.lengthCm * n.widthCm * n.heightCm) / 5000;
  if (volKg > 8 * (n.weightGrams / 1000) && volKg > 3) {
    out.push({ code: 'BOX_MUCH_BIGGER_THAN_WEIGHT', message: 'The box is much larger than its contents suggest. You will be billed for volume, not weight — consider a smaller carton.' });
  }
  return out;
}

export interface VolumetricView {
  actualKg: number;
  volumetricKg: number;
  chargeableKg: number;
  basis: 'actual' | 'volumetric';
  divisor: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function volumetric(n: Normalized, divisor: number, slabKg: number): VolumetricView {
  const actualKg = n.weightGrams / 1000;
  const volumetricKg = (n.lengthCm * n.widthCm * n.heightCm) / divisor;
  const billable = Math.max(actualKg, volumetricKg);
  return {
    actualKg: r3(actualKg),
    volumetricKg: r3(volumetricKg),
    chargeableKg: r3(Math.max(slabKg, Math.ceil(billable / slabKg - 1e-9) * slabKg)),
    basis: volumetricKg > actualKg ? 'volumetric' : 'actual',
    divisor,
  };
}

export const emptyDraft = (): PackageDraft => ({
  weight: '',
  weightUnit: 'kg',
  length: '',
  width: '',
  height: '',
  dimensionUnit: 'cm',
  packageType: 'BOX',
  material: '',
  declaredValue: '',
  contents: '',
  fragile: false,
  instructions: '',
});

/** A saved/suggested parcel (grams, cm) as editable form text. Weight shown in kg, the unit staff weigh in. */
export function draftFromGrams(p: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number } & Partial<PackageDraft>): PackageDraft {
  return {
    ...emptyDraft(),
    weight: String(r3(p.weightGrams / 1000)),
    length: String(p.lengthCm),
    width: String(p.widthCm),
    height: String(p.heightCm),
    packageType: p.packageType ?? 'BOX',
    material: p.material ?? '',
    declaredValue: p.declaredValue ?? '',
    contents: p.contents ?? '',
    fragile: p.fragile ?? false,
    instructions: p.instructions ?? '',
  };
}
