import { z } from 'zod';
import {
  BUSINESS_IDENTITY,
  RETIRED_GSTINS,
  legalEntityLine,
  mentionsRetiredEntity,
} from './business-identity';

export const SITE_CHROME_DESTINATION_TYPES = [
  'policy',
  'page',
  'category',
  'product',
  'blog',
  'external',
] as const;

export type SiteChromeDestinationType = (typeof SITE_CHROME_DESTINATION_TYPES)[number];

export const siteChromeLinkSchema = z.object({
  label: z.string().min(1).max(80),
  destinationType: z.enum(SITE_CHROME_DESTINATION_TYPES).optional(),
  resourceId: z.string().max(100).optional(),
  href: z.string().max(500).optional(),
  description: z.string().max(200).optional(),
}).refine(
  (link) => Boolean(link.href?.trim()) || Boolean(link.destinationType && link.resourceId),
  { message: 'Link requires href or destinationType + resourceId' },
);

export type SiteChromeLinkResolver = {
  policy?: (id: string) => string | null;
  page?: (id: string) => string | null;
  blog?: (id: string) => string | null;
  category?: (id: string) => string | null;
  product?: (id: string) => string | null;
};

/** Resolve a footer link to its public href. Falls back to stored href for legacy links. */
export function resolveSiteChromeLinkHref(
  link: z.infer<typeof siteChromeLinkSchema>,
  resolver?: SiteChromeLinkResolver,
): string {
  const type = link.destinationType ?? (link.href ? 'external' : undefined);
  if (!type || type === 'external') return link.href?.trim() || '#';
  if (!link.resourceId) return link.href?.trim() || '#';
  const resolved = resolver?.[type]?.(link.resourceId);
  return resolved ?? (link.href?.trim() || '#');
}

export const siteChromeColumnSchema = z.object({
  title: z.string().min(1).max(40),
  links: z.array(siteChromeLinkSchema).max(20),
});

export const siteChromeBrandSchema = z.object({
  name: z.string().min(1).max(80),
  href: z.string().min(1).max(500),
  enabled: z.boolean().default(true),
});

export const siteChromePaymentSchema = z.object({
  label: z.string().min(1).max(40),
  enabled: z.boolean().default(true),
});

export const siteChromeSocialSchema = z.object({
  label: z.string().min(1).max(40),
  href: z.string().min(1).max(500),
  icon: z.string().min(1).max(40),
  enabled: z.boolean().default(true),
});

export const siteChromeSchema = z.object({
  brandTagline: z.string().max(200).default('Where every toy begins a journey'),
  ctaTitle: z.string().max(200).default('Ready for your next adventure?'),
  ctaSubtitle: z
    .string()
    .max(300)
    .default('Discover thousands of toys loved by kids across India.'),
  ctaButtonLabel: z.string().max(60).default('Shop Now'),
  ctaButtonHref: z.string().max(500).default('/products'),
  newsletterTitle: z.string().max(200).default('Join Khilona Junction Club'),
  newsletterSubtitle: z
    .string()
    .max(300)
    .default('Get station updates delivered to your inbox.'),
  newsletterBenefits: z
    .array(z.string().max(80))
    .default(['Exclusive Offers', 'Early Access', 'Birthday Coupons', 'New Arrivals']),
  newsletterPlaceholder: z.string().max(80).default('Email address'),
  newsletterButtonLabel: z.string().max(60).default('Subscribe'),
  newsletterSuccessMessage: z
    .string()
    .max(200)
    .default("You're on the train — welcome aboard!"),
  columns: z.array(siteChromeColumnSchema).max(6).default([]),
  brands: z.array(siteChromeBrandSchema).max(24).default([]),
  payments: z.array(siteChromePaymentSchema).max(20).default([]),
  social: z.array(siteChromeSocialSchema).max(12).default([]),
  contactEmail: z.string().max(120).default('care@khilonajunction.com'),
  contactPhone: z.string().max(60).default('+91 99114 75599'),
  contactAddress: z
    .string()
    .max(300)
    .default('C-52A, LGF, Kalkaji, New Delhi 110019'),
  contactGstin: z.string().max(20).default(BUSINESS_IDENTITY.gstin),
  businessHours: z.string().max(120).default('Mon–Sat, 10:00–19:00 IST'),
  copyrightText: z.string().max(200).default('Khilona Junction'),
  legalEntityText: z
    .string()
    .max(200)
    .default(legalEntityLine()),
  madeInText: z.string().max(120).default('Made with ♥ in India'),
  versionText: z.string().max(40).default('Version 1.0'),
});

export type SiteChromeConfig = z.infer<typeof siteChromeSchema>;

export const SITE_CHROME_SETTING_KEY = 'site.chrome';

/** Placeholder and retired contact values — replace with current company identity. */
const STALE_CONTACT_PHONES = new Set([
  '+91 1800-123-5466',
  '1800-123-5466',
  '+9118001235466',
  // Customer-care line before October 2026.
  '+91 94303 96688',
]);
const STALE_CONTACT_ADDRESSES = new Set([
  'Khilona Junction HQ, Bengaluru, Karnataka',
  'Khilona Junction HQ, 4th Floor, Playhouse Hub, Bengaluru, Karnataka 560001',
]);

export function normalizeSiteChromeContact(chrome: SiteChromeConfig): SiteChromeConfig {
  return {
    ...chrome,
    contactPhone: STALE_CONTACT_PHONES.has(chrome.contactPhone)
      ? DEFAULT_SITE_CHROME.contactPhone
      : chrome.contactPhone,
    contactAddress: STALE_CONTACT_ADDRESSES.has(chrome.contactAddress)
      ? DEFAULT_SITE_CHROME.contactAddress
      : chrome.contactAddress,
    contactGstin:
      !chrome.contactGstin || RETIRED_GSTINS.has(chrome.contactGstin.trim().toUpperCase())
        ? DEFAULT_SITE_CHROME.contactGstin
        : chrome.contactGstin,
    // A copy saved in the CMS before the migration still names the retired
    // entity; treat it as unset rather than keep showing it.
    legalEntityText:
      chrome.legalEntityText?.trim() && !mentionsRetiredEntity(chrome.legalEntityText)
      ? chrome.legalEntityText
      : DEFAULT_SITE_CHROME.legalEntityText,
  };
}

export const DEFAULT_SITE_CHROME: SiteChromeConfig = {
  brandTagline: 'Where every toy begins a journey',
  ctaTitle: 'Ready for your next adventure?',
  ctaSubtitle: 'Discover thousands of toys loved by kids across India.',
  ctaButtonLabel: 'Shop Now',
  ctaButtonHref: '/products',
  newsletterTitle: 'Join Khilona Junction Club',
  newsletterSubtitle: 'Get station updates delivered to your inbox.',
  newsletterBenefits: ['Exclusive Offers', 'Early Access', 'Birthday Coupons', 'New Arrivals'],
  newsletterPlaceholder: 'Email address',
  newsletterButtonLabel: 'Subscribe',
  newsletterSuccessMessage: "You're on the train — welcome aboard!",
  columns: [
    {
      title: 'Shop',
      links: [
        { label: 'All Toys', href: '/products' },
        { label: 'Educational Toys', href: '/categories' },
        { label: 'RC Cars', href: '/search?q=rc+cars' },
        { label: 'STEM Toys', href: '/search?q=stem' },
        { label: 'Baby Toys', href: '/explore/age/0-12-months' },
        { label: 'Board Games', href: '/search?q=board+games' },
        { label: 'Outdoor Toys', href: '/search?q=outdoor' },
        { label: 'Soft Toys', href: '/search?q=soft+toys' },
      ],
    },
    {
      title: 'Help',
      links: [
        { label: 'Contact', href: '/contact' },
        { label: 'FAQs', href: '/faq' },
        { label: 'Track Order', href: '/track-order' },
        { label: 'Shipping', href: '/policies/shipping-policy', destinationType: 'external' as const },
        { label: 'Returns', href: '/returns', destinationType: 'external' as const },
        { label: 'Cancellation', href: '/policies/cancellation-policy', destinationType: 'external' as const },
        { label: 'Gift Cards', href: '/gift-cards' },
        { label: 'Support', href: '/support' },
      ],
    },
    {
      title: 'Company',
      links: [
        { label: 'About Us', href: '/about' },
        { label: 'Careers', href: '/careers' },
        { label: 'Become Seller', href: '/become-seller' },
        { label: 'Blog', href: '/blog' },
        { label: 'Affiliate', href: '/affiliate' },
        { label: 'Store Locator', href: '/store-locator' },
        { label: 'Press', href: '/press' },
        { label: 'Investor', href: '/investor' },
      ],
    },
    {
      title: 'Policies',
      links: [
        { label: 'Privacy Policy', href: '/policies/privacy-policy', destinationType: 'external' as const },
        { label: 'Terms', href: '/policies/terms-of-service', destinationType: 'external' as const },
        { label: 'Refund Policy', href: '/policies/refund-policy', destinationType: 'external' as const },
        { label: 'Shipping Policy', href: '/policies/shipping-policy', destinationType: 'external' as const },
        { label: 'Cookies', href: '/cookies', destinationType: 'external' as const },
        { label: 'Security', href: '/security', destinationType: 'external' as const },
        { label: 'Compliance', href: '/compliance', destinationType: 'external' as const },
      ],
    },
  ],
  // Brands the shop stocks, each linking to its own brand page. The previous
  // default (LEGO, Hot Wheels, Funskool, Mattel, Hasbro, Barbie, Fisher-Price,
  // Skillmatics → /brands) named brands that are not sold. A saved admin
  // value still overrides this list.
  brands: [
    { name: 'Khilona Junction', href: '/brands/khilona-junction', enabled: true },
    { name: 'Ekta', href: '/brands/ekta', enabled: true },
    { name: 'Manku', href: '/brands/manku', enabled: true },
    { name: 'Centy', href: '/brands/centy', enabled: true },
    { name: 'TNS', href: '/brands/tns', enabled: true },
    { name: 'Alia', href: '/brands/alia', enabled: true },
  ],
  payments: [
    { label: 'Visa', enabled: true },
    { label: 'Mastercard', enabled: true },
    { label: 'RuPay', enabled: true },
    { label: 'UPI', enabled: true },
    { label: 'Paytm', enabled: true },
    { label: 'PhonePe', enabled: true },
    { label: 'Google Pay', enabled: true },
    { label: 'Cash on Delivery', enabled: true },
  ],
  social: [
    { label: 'Instagram', href: 'https://www.instagram.com/', icon: 'instagram', enabled: true },
    { label: 'Facebook', href: 'https://www.facebook.com/', icon: 'facebook', enabled: true },
    { label: 'YouTube', href: 'https://www.youtube.com/', icon: 'youtube', enabled: true },
    { label: 'Pinterest', href: 'https://www.pinterest.com/', icon: 'pinterest', enabled: true },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/', icon: 'linkedin', enabled: true },
    { label: 'Twitter', href: 'https://twitter.com/', icon: 'twitter', enabled: true },
  ],
  contactEmail: 'care@khilonajunction.com',
  contactPhone: '+91 99114 75599',
  contactAddress: 'C-52A, LGF, Kalkaji, New Delhi 110019',
  contactGstin: BUSINESS_IDENTITY.gstin,
  businessHours: 'Mon–Sat, 10:00–19:00 IST',
  copyrightText: 'Khilona Junction',
  legalEntityText: legalEntityLine(),
  madeInText: 'Made with ♥ in India',
  versionText: 'Version 1.0',
};
