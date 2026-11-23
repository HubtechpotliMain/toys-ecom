# Image SEO Audit

**Date:** 24 Nov 2026 · **Source:** 749 primary images (list API), 137 gallery images from the 30-product detail sample, live HTML of 13 templates, storefront code.

## 1. Measured

| Check | Result | Source |
|---|---|---|
| Products with a primary image | 749 / 749 | List API |
| Image host | `pub-464047ea22fc4a1fa55c05f30301a867.r2.dev` for all 749 | List API |
| Derivatives per image | thumbnail, small, medium, large, WebP, AVIF | Detail sample |
| Gallery images per product | 4 or more on all 30 | Detail sample |
| Smallest image width | 1080 px (none under 800) | Detail sample |
| **Stored alt text** | **0 of 137 gallery images** | Detail sample |
| `<img>` without an `alt` attribute | 0 on all 13 templates | Live HTML |
| `<img alt="">` | 12 on the homepage, 8 on each product page, 0 on listings | Live HTML |
| Lazy-loaded images | Homepage 102 of 106; product page 10 of 14; listing 36 of 42 | Live HTML |
| Images with `fetchpriority="high"` | 1 or 2 per page | Live HTML |
| Primary images in PNG | 38 | List API |
| Filenames like "Untitled…" or screenshots | 17 | List API |
| Third-party hot-linked image | 1: a homepage category tile from `m.media-amazon.com` | Live HTML |
| Image sitemap entries | 749 product images, 33 category, 21 blog, 7 explore, 3 collection | Live sitemaps |

## 2. What the storefront already does

- Uses `next/image`, served through Cloudflare Images, with responsive sizes and lazy loading below the fold.
- Marks one above-the-fold image as high priority.
- Builds a per-image alt fallback when none is stored (`productImageAlt` in `apps/web/lib/product-view/adapters.ts`): the product name for the first image, then the name plus what the upload filename describes, then the name plus "view N". So the four images of a product do not share identical alt text.
- The 8 empty alts on a product page are the thumbnail strip, which repeats the main images. Empty alt is correct for decorative duplicates.

**Conclusion:** rendering is sound. The gap is the stored alt text itself.

## 3. Findings

| ID | Priority | Finding | Action | Owner |
|---|---|---|---|---|
| IMG-1 | P1 | No gallery image has descriptive alt text. The fallback names the product but cannot say what the picture shows. | An image-aware alt-text task exists (`ImageAiService`): the model is sent the actual image and returns a draft. It runs **one image at a time from the product wizard**, on the Gemini/OpenAI vision chain, not on Claude. There is no batch run for about 3,400 images (749 products × about 4.5). | Build a batch job for it (design in SEO_AUTOMATION_ARCHITECTURE.md §4). Until then: per product, from the wizard. |
| IMG-2 | P2 | Images are served from an `r2.dev` development hostname. Cloudflare rate-limits that hostname and it carries no brand. | Attach a custom domain such as `images.khilonajunction.com` to the media bucket and switch the public base URL. Existing object keys stay the same. | **Approval queue.** Touches the media bucket's public settings, which this session is barred from changing. |
| IMG-3 | P2 | One homepage tile hot-links an Amazon-hosted image. It can break without notice and is not your asset. | Replace the tile image in the CMS with your own upload. | **Approval queue** (content you own). |
| IMG-4 | P3 | 38 primary images are PNG. | No action needed for delivery: derivatives are already WebP and AVIF. Prefer WebP or JPEG for new uploads. | — |
| IMG-5 | P3 | 17 files are named "Untitled…" or similar. | Leave existing files: renaming changes URLs. Name new uploads `<product-slug>-<n>`. | Upload convention |
| IMG-6 | P3 | The image sitemap lists only the primary image per product. | Listing all gallery images needs the gallery in the list API or a dedicated endpoint. See REMAINING_TASKS.md. | Engineering |
| IMG-7 | P3 | Cloudflare Images free tier allows 5,000 unique transformations a month; beyond that new sizes fail. | Confirm the plan covers about 3,400 images × the sizes in use. | Owner (billing) |

## 4. Changes made tonight

- **Merchant feed** now sends up to 10 `additional_image_link` entries per product from the real gallery. Before, Google received one image per product.
- **Admin SEO page** now counts gallery images without alt text. The old check looked only at the legacy `product_images` table and missed the gallery media.

No image file was modified, renamed or deleted.

## 5. Alt text rules for the vision run

The existing prompt and checks already apply rules 1, 3, 4 and 5. Rules 2 and 6 belong in the batch job:

1. Describe what is visible in this image, in 40 to 125 characters.
2. Unique within the product.
3. Not equal to the product name.
4. No claims that are not visible (age, material, certification, "best").
5. No keyword lists.
6. Fill empty alt directly; where alt text already exists, create a draft for review.
