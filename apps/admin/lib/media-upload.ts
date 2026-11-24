import { uploadWithAuth } from '@/lib/api/transfer';

function guessImageMime(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'avif':
      return 'image/avif';
    case 'svg':
      return 'image/svg+xml';
    default:
      return null;
  }
}

export type MediaUploadResult = {
  publicUrl?: string;
  url?: string;
  id?: string;
};

export type UploadProgressCallback = (pct: number) => void;

/** A browser may report no type for a dragged file; the API needs one. */
export function withImageMimeType(file: File): File {
  if (file.type && file.type !== 'application/octet-stream') return file;
  return new File([file], file.name, {
    type: guessImageMime(file.name) ?? 'image/jpeg',
    lastModified: file.lastModified,
  });
}

/**
 * Upload one file to the media library, with progress.
 *
 * Every image upload in the admin app — product photos, gallery, blog, banner,
 * category, brand, CMS — ends up here, and from here in the central
 * authenticated transport: the access token is renewed first if it is close to
 * expiring, and a 401 is answered with one refresh and one retry.
 */
export function uploadMediaWithProgress(
  file: File,
  onProgress?: UploadProgressCallback,
  opts?: { folderId?: string; sha256?: string },
): Promise<MediaUploadResult> {
  const form = new FormData();
  form.append('file', withImageMimeType(file));
  if (opts?.folderId) form.append('folderId', opts.folderId);
  if (opts?.sha256) form.append('sha256', opts.sha256);
  return uploadWithAuth<MediaUploadResult>('/media/upload', form, { onProgress });
}

/** Run async tasks with bounded concurrency. */
export async function mapWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]!, i);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}
