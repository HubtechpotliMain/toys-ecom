import { aiApi } from './api';
import { getQueryErrorMessage } from './api-client';

interface CategoryPageSeoInput {
  name: string;
  slug: string;
  description?: string;
}

export interface CategoryPageSeoResult {
  metaTitle: string;
  metaDescription: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export async function generateCategoryPageSeo(
  input: CategoryPageSeoInput,
): Promise<CategoryPageSeoResult> {
  try {
    const slug = input.slug.trim() || slugify(input.name);
    const response = await aiApi.seoPageMeta({
      pageType: 'category',
      title: input.name.trim(),
      path: `/categories/${slug}`,
      description: input.description?.trim() || undefined,
      fields: ['meta_title', 'meta_description'],
    });
    const data = response.data as {
      metaTitle?: string | null;
      metaDescription?: string | null;
    } | null;
    const metaTitle = data?.metaTitle?.trim() ?? '';
    const metaDescription = data?.metaDescription?.trim() ?? '';

    if (!metaTitle || !metaDescription) {
      throw new Error('AI returned incomplete SEO. Try again or enter the fields manually.');
    }

    return { metaTitle, metaDescription };
  } catch (error) {
    throw new Error(getQueryErrorMessage(error));
  }
}
