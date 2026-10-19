/**
 * Chargeable (billable) weight of a parcel.
 *
 * Couriers bill on max(actual, volumetric). Volumetric weight is
 * L × W × H (cm) ÷ divisor, in kg. 5000 is the divisor Shiprocket documents for
 * its standard surface/air rate cards; individual couriers behind Shiprocket may
 * use a different one (commonly 4000–5000). This repository holds no per-courier
 * divisor table, so the figure shown to staff is an estimate and the booking
 * quote from Shiprocket remains the authority on what is actually charged.
 */
export const VOLUMETRIC_DIVISOR = 5000;

/** Shiprocket rounds billable weight up to the next 0.5 kg slab. */
export const WEIGHT_SLAB_KG = 0.5;

export interface ChargeableWeight {
  actualKg: number;
  volumetricKg: number;
  /** The larger of actual and volumetric, unrounded. */
  billableKg: number;
  /** Billable weight rounded up to the courier's slab. */
  chargeableKg: number;
  basis: 'actual' | 'volumetric';
  divisor: number;
  /** True: an estimate from the standard divisor, not a courier quote. */
  estimated: true;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function computeChargeableWeight(pkg: {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}): ChargeableWeight {
  const actualKg = pkg.weightGrams / 1000;
  const volumetricKg = (pkg.lengthCm * pkg.widthCm * pkg.heightCm) / VOLUMETRIC_DIVISOR;
  const billableKg = Math.max(actualKg, volumetricKg);
  return {
    actualKg: round3(actualKg),
    volumetricKg: round3(volumetricKg),
    billableKg: round3(billableKg),
    // Subtract a hair before ceil so 1.5000000001 from float noise does not jump a slab.
    chargeableKg: Math.max(WEIGHT_SLAB_KG, Math.ceil(billableKg / WEIGHT_SLAB_KG - 1e-9) * WEIGHT_SLAB_KG),
    basis: volumetricKg > actualKg ? 'volumetric' : 'actual',
    divisor: VOLUMETRIC_DIVISOR,
    estimated: true,
  };
}
