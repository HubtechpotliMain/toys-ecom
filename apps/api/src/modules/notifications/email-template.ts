/**
 * Shared branded transactional email template for Khilona Junction.
 *
 * Renders a single production-safe HTML shell (table-based layout, inline CSS) used by every
 * outbound Resend email — OTP, password reset, order/payment/shipment updates, etc. — so
 * customers see one consistent, branded look instead of bare unstyled strings.
 */

export interface BrandedEmailOptions {
  /** Short preview text shown in inbox lists (hidden in the rendered body). */
  preheader?: string;
  /** Main heading, e.g. "Welcome to Khilona Junction 🎉" */
  heading: string;
  /** Body paragraphs, rendered in order. Each entry is escaped-safe plain text or pre-built HTML via `raw`. */
  paragraphs?: string[];
  /** Optional large, centered code block (e.g. the OTP digits). */
  code?: string;
  /** Optional call-to-action button. */
  cta?: { label: string; url: string };
  /** Optional fine-print note shown under the code/CTA (e.g. expiry, "ignore if not you"). */
  footnote?: string;
  /** Absolute base URL of the storefront, used for the logo asset and footer links. */
  webAppUrl: string;
}

const BRAND_NAME = 'Khilona Junction';
const BRAND_TAGLINE = 'Your premium toy destination';
const BRAND_COLOR = '#1d4ed8';
const BRAND_COLOR_DARK = '#0b1220';

/** Escapes plain text for safe interpolation into HTML. Only used for values that are NOT already trusted HTML. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderBrandedEmail(opts: BrandedEmailOptions): string {
  const logoUrl = `${opts.webAppUrl.replace(/\/$/, '')}/branding/logo.png`;
  const paragraphsHtml = (opts.paragraphs ?? [])
    .map(
      (p) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#374151;">${escapeHtml(p)}</p>`,
    )
    .join('\n');

  const codeHtml = opts.code
    ? `<div style="margin:24px 0;text-align:center;">
        <span style="display:inline-block;padding:14px 28px;font-size:32px;font-weight:700;letter-spacing:8px;color:${BRAND_COLOR_DARK};background:#f3f4f6;border-radius:10px;font-family:'SFMono-Regular',Consolas,Menlo,monospace;">${escapeHtml(opts.code)}</span>
      </div>`
    : '';

  const ctaHtml = opts.cta
    ? `<div style="margin:24px 0;text-align:center;">
        <a href="${opts.cta.url}" style="display:inline-block;padding:12px 28px;background:${BRAND_COLOR};color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;border-radius:8px;">${escapeHtml(opts.cta.label)}</a>
      </div>`
    : '';

  const footnoteHtml = opts.footnote
    ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.6;color:#9ca3af;">${escapeHtml(opts.footnote)}</p>`
    : '';

  const preheaderHtml = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(opts.preheader)}</div>`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(BRAND_NAME)}</title>
  </head>
  <body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    ${preheaderHtml}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
            <tr>
              <td style="padding:28px 32px 0;text-align:center;">
                <img src="${logoUrl}" alt="${escapeHtml(BRAND_NAME)}" height="36" style="height:36px;width:auto;" />
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 8px;">
                <h1 style="margin:0 0 16px;font-size:20px;line-height:1.4;color:${BRAND_COLOR_DARK};text-align:center;">${escapeHtml(opts.heading)}</h1>
                ${paragraphsHtml}
                ${codeHtml}
                ${ctaHtml}
                ${footnoteHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:24px 32px 28px;">
                <hr style="border:none;border-top:1px solid #e5e7eb;margin:0 0 20px;" />
                <p style="margin:0 0 4px;font-size:13px;font-weight:600;color:${BRAND_COLOR_DARK};text-align:center;">${escapeHtml(BRAND_NAME)}</p>
                <p style="margin:0 0 12px;font-size:12px;color:#9ca3af;text-align:center;">${escapeHtml(BRAND_TAGLINE)}</p>
                <p style="margin:0;font-size:12px;text-align:center;">
                  <a href="${opts.webAppUrl}" style="color:${BRAND_COLOR};text-decoration:none;">Shop Toys</a>
                  <span style="color:#d1d5db;"> &nbsp;|&nbsp; </span>
                  <a href="${opts.webAppUrl}/account/orders" style="color:${BRAND_COLOR};text-decoration:none;">Track Order</a>
                  <span style="color:#d1d5db;"> &nbsp;|&nbsp; </span>
                  <a href="${opts.webAppUrl}/help" style="color:${BRAND_COLOR};text-decoration:none;">Help &amp; Support</a>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}
