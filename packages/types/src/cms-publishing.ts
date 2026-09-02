/** Display helpers for CMS publishing states across policies, pages, and blogs. */

export type CmsEntityKind = 'policy' | 'page' | 'blog';

export type CmsPublishLabel = 'Draft' | 'Published' | 'Unpublished' | 'Scheduled' | 'Archived';

export function getPolicyPublishLabel(isActive: boolean): CmsPublishLabel {
  return isActive ? 'Published' : 'Unpublished';
}

export function getPagePublishLabel(status: string, isPublished: boolean): CmsPublishLabel {
  if (status === 'scheduled') return 'Scheduled';
  if (status === 'archived') return 'Archived';
  if (status === 'published' && isPublished) return 'Published';
  return 'Draft';
}

export function getBlogPublishLabel(isPublished: boolean): CmsPublishLabel {
  return isPublished ? 'Published' : 'Draft';
}

export function getCmsPublishLabel(
  kind: CmsEntityKind,
  state: { isActive?: boolean; status?: string; isPublished?: boolean },
): CmsPublishLabel {
  if (kind === 'policy') return getPolicyPublishLabel(Boolean(state.isActive));
  if (kind === 'blog') return getBlogPublishLabel(Boolean(state.isPublished));
  return getPagePublishLabel(state.status ?? 'draft', Boolean(state.isPublished));
}

export const POLICY_TYPES = ['privacy', 'terms', 'shipping', 'returns', 'cancellation', 'refund', 'custom'] as const;
export type PolicyType = (typeof POLICY_TYPES)[number];

export const POLICY_TYPE_LABELS: Record<PolicyType, string> = {
  privacy: 'Privacy Policy',
  terms: 'Terms of Service',
  shipping: 'Shipping Policy',
  returns: 'Returns Policy',
  cancellation: 'Cancellation Policy',
  refund: 'Refund Policy',
  custom: 'Custom Policy',
};

export const LEGACY_POLICY_REDIRECTS: Record<string, string> = {
  '/privacy': '/policies/privacy-policy',
  '/terms': '/policies/terms-of-service',
  '/refund': '/policies/refund-policy',
  '/shipping-policy': '/policies/shipping-policy',
  '/cancellation': '/policies/cancellation-policy',
};

export function policyPublicPath(slug: string): string {
  return `/policies/${slug}`;
}
