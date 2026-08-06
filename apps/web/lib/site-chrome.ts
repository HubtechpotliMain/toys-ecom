import { DEFAULT_SITE_CHROME, normalizeSiteChromeContact, type SiteChromeConfig } from '@repo/types';
import { cmsApi } from '@/lib/api';

export async function fetchSiteChrome(): Promise<SiteChromeConfig> {
  try {
    const res = await cmsApi.getSiteChrome();
    return normalizeSiteChromeContact(res.data ?? DEFAULT_SITE_CHROME);
  } catch {
    return DEFAULT_SITE_CHROME;
  }
}
