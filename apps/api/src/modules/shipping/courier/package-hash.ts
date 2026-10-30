import { createHash } from 'crypto';
import type { NormalizedPackage } from './package-engine';

/**
 * Fingerprint of what is physically in the box (weight + dimensions only).
 *
 * A quote is bound to this hash. Edit the package and every earlier quote stops
 * matching, so a price fetched for a 1 kg parcel can never be booked against a
 * 4 kg one. Handling notes (fragile, instructions) are deliberately excluded:
 * they do not change the price.
 */
export function hashPackages(pkgs: Array<Pick<NormalizedPackage, 'weightGrams' | 'lengthCm' | 'widthCm' | 'heightCm'>>): string {
  const canon = pkgs.map((p) => [Math.round(p.weightGrams), round2(p.lengthCm), round2(p.widthCm), round2(p.heightCm)]);
  return createHash('sha256').update(JSON.stringify(canon)).digest('hex');
}

const round2 = (n: number) => Math.round(n * 100) / 100;
