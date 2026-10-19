/**
 * Live chargeable-weight preview for the package editor.
 *
 * This mirrors apps/api/src/modules/shipping/chargeable-weight.ts (volumetric =
 * L×W×H cm ÷ 5000, billed to the next 0.5 kg slab) so staff see the effect of a
 * correction while typing. It is an estimate: the saved package's figure comes
 * from the API, and the courier's booking quote stays the authority. Both sides
 * are asserted against the same worked example in their tests.
 */
export const VOLUMETRIC_DIVISOR = 5000;
export const WEIGHT_SLAB_KG = 0.5;

/** Same limits the API enforces (validateMeasuredPackage). */
export const PACKAGE_LIMITS = {
  weightKg: { max: 50, label: 'Weight' },
  lengthCm: { max: 300, label: 'Length' },
  widthCm: { max: 300, label: 'Width' },
  heightCm: { max: 300, label: 'Height' },
} as const;
export type PackageField = keyof typeof PACKAGE_LIMITS;

export interface PackageInput {
  weightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
}

/** Field → error message, for every field that is not a finite number in (0, max]. */
export function validatePackageInput(input: PackageInput): Partial<Record<PackageField, string>> {
  const errors: Partial<Record<PackageField, string>> = {};
  for (const key of Object.keys(PACKAGE_LIMITS) as PackageField[]) {
    const { max, label } = PACKAGE_LIMITS[key];
    const raw = input[key].trim();
    const n = Number(raw);
    if (raw === '') errors[key] = `${label} is required.`;
    else if (!Number.isFinite(n)) errors[key] = `${label} must be a number.`;
    else if (n <= 0) errors[key] = `${label} must be greater than 0.`;
    else if (n > max) errors[key] = `${label} must be at most ${max}${key === 'weightKg' ? ' kg' : ' cm'}.`;
  }
  return errors;
}

export function estimateChargeable(input: PackageInput) {
  const kg = Number(input.weightKg);
  const volumetricKg = (Number(input.lengthCm) * Number(input.widthCm) * Number(input.heightCm)) / VOLUMETRIC_DIVISOR;
  const billable = Math.max(kg, volumetricKg);
  return {
    actualKg: Math.round(kg * 1000) / 1000,
    volumetricKg: Math.round(volumetricKg * 1000) / 1000,
    chargeableKg: Math.max(WEIGHT_SLAB_KG, Math.ceil(billable / WEIGHT_SLAB_KG - 1e-9) * WEIGHT_SLAB_KG),
    basis: volumetricKg > kg ? ('volumetric' as const) : ('actual' as const),
  };
}

/** Grams for the API; rounded so 0.7500000001 kg never becomes 750.0000001 g. */
export const kgToGrams = (kg: string) => Math.round(Number(kg) * 1000);
