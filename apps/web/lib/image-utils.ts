/** 1x1 neutral gray JPEG — lightweight blur placeholder for next/image */
export const IMAGE_BLUR_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';

export const IMAGE_SIZE_PRESETS = {
  productCard: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw',
  productGallery: '(max-width: 1024px) 100vw, 50vw',
  productThumb: '80px',
  hero: '100vw',
  category: '(max-width: 768px) 50vw, 25vw',
  brand: '120px',
  avatar: '48px',
} as const;

export function pickBlurHash(blurHash?: string | null): string | undefined {
  if (!blurHash?.startsWith('data:')) return undefined;
  return blurHash;
}
