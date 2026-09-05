/** Age range copy shared with the web (`apps/web/lib/format-age.ts` semantics). */
export function formatAgeRange(ageMin: number | null | undefined, ageMax: number | null | undefined): string | null {
  if (ageMin == null && ageMax == null) return null;
  const fmt = (months: number) => {
    if (months < 12) return `${months} mo`;
    const y = months / 12;
    return Number.isInteger(y) ? `${y} yr` : `${y.toFixed(1)} yr`;
  };
  if (ageMin != null && ageMax != null) {
    if (ageMax >= 216) return `${fmt(ageMin)}+`;
    return `${fmt(ageMin)} – ${fmt(ageMax)}`;
  }
  if (ageMin != null) return `${fmt(ageMin)}+`;
  return `Up to ${fmt(ageMax as number)}`;
}
