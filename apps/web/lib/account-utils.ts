export function computeAccountCompletion(profile: {
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
}, hasAddress: boolean): number {
  const fields = [
    !!profile.firstName,
    !!profile.lastName,
    !!profile.phone,
    !!profile.avatarUrl,
    hasAddress,
  ];
  return Math.round((fields.filter(Boolean).length / fields.length) * 100);
}

export function isWithinReturnWindow(daysSinceDelivery: number | null, windowDays: number): boolean {
  if (daysSinceDelivery === null) return false;
  return daysSinceDelivery <= windowDays;
}
