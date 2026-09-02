import {
  DEFAULT_SITE_CHROME,
  normalizeSiteChromeContact,
  resolveSiteChromeLinkHref,
  type SiteChromeConfig,
  type SiteChromeLinkResolver,
  policyPublicPath,
} from '@repo/types';
import { cmsApi } from '@/lib/api';

export async function fetchSiteChrome(): Promise<SiteChromeConfig> {
  try {
    const [chromeRes, policiesRes, pagesRes, blogsRes] = await Promise.all([
      cmsApi.getSiteChrome(),
      cmsApi.getPolicies().catch(() => ({ data: [] as Array<{ id: string; slug: string }> })),
      cmsApi.getPublishedPages().catch(() => ({ data: [] as Array<{ id: string; slug: string }> })),
      cmsApi.getBlogs().catch(() => ({ data: [] as Array<{ id: string; slug: string }> })),
    ]);

    const raw = chromeRes.data ?? DEFAULT_SITE_CHROME;
    const parsed = normalizeSiteChromeContact({
      ...DEFAULT_SITE_CHROME,
      ...raw,
      columns: raw.columns?.length ? raw.columns : DEFAULT_SITE_CHROME.columns,
      brands: raw.brands?.length ? raw.brands : DEFAULT_SITE_CHROME.brands,
      payments: raw.payments?.length ? raw.payments : DEFAULT_SITE_CHROME.payments,
      social: raw.social?.length ? raw.social : DEFAULT_SITE_CHROME.social,
      newsletterBenefits: raw.newsletterBenefits?.length
        ? raw.newsletterBenefits
        : DEFAULT_SITE_CHROME.newsletterBenefits,
    });

    const policyMap = new Map(
      (policiesRes.data ?? []).map((p) => [p.id, policyPublicPath(p.slug)]),
    );
    const pageMap = new Map(
      (pagesRes.data ?? []).map((p) => [p.id, `/pages/${p.slug}`]),
    );
    const blogMap = new Map(
      (blogsRes.data ?? []).map((b) => [b.id, `/blog/${b.slug}`]),
    );

    const resolver: SiteChromeLinkResolver = {
      policy: (id) => policyMap.get(id) ?? null,
      page: (id) => pageMap.get(id) ?? null,
      blog: (id) => blogMap.get(id) ?? null,
      category: (id) => `/categories/${id}`,
      product: (id) => `/products/${id}`,
    };

    return {
      ...parsed,
      columns: parsed.columns.map((col) => ({
        ...col,
        links: col.links.map((link) => ({
          ...link,
          href: resolveSiteChromeLinkHref(link, resolver),
        })),
      })),
    };
  } catch {
    return DEFAULT_SITE_CHROME;
  }
}
