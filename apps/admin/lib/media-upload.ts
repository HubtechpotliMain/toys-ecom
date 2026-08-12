import { ApiError } from '@/lib/api-client';
import { getAdminMediaUploadBase } from '@/lib/api-base';
import { getAdminAccessToken } from '@/lib/auth-store';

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

/**
 * XHR multipart upload with progress — fetch cannot report upload bytes.
 */
export function uploadMediaWithProgress(
  file: File,
  onProgress?: UploadProgressCallback,
  opts?: { folderId?: string; sha256?: string },
): Promise<MediaUploadResult> {
  const API_BASE = getAdminMediaUploadBase();
  const typed =
    file.type && file.type !== 'application/octet-stream'
      ? file
      : new File([file], file.name, {
          type: guessImageMime(file.name) ?? 'image/jpeg',
          lastModified: file.lastModified,
        });

  const form = new FormData();
  form.append('file', typed);
  if (opts?.folderId) form.append('folderId', opts.folderId);
  if (opts?.sha256) form.append('sha256', opts.sha256);

  const token = getAdminAccessToken();
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (typeof document !== 'undefined') {
    const csrf = document.cookie.match(/(?:^|; )csrf_token=([^;]*)/)?.[1];
    if (csrf) headers['X-CSRF-Token'] = decodeURIComponent(csrf);
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}/admin/media/upload`);
    xhr.withCredentials = true;
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);

    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable || !onProgress) return;
      onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };

    xhr.onload = () => {
      type UploadJson = {
        success?: boolean;
        data?: MediaUploadResult;
        error?: { message?: string; code?: string; details?: unknown };
      };

      let json: UploadJson | null = null;
      try {
        json = JSON.parse(xhr.responseText) as UploadJson;
      } catch {
        /* ignore */
      }

      if (xhr.status >= 200 && xhr.status < 300 && json?.success && json.data) {
        onProgress?.(100);
        resolve(json.data);
        return;
      }

      const fallback =
        xhr.status === 413
          ? 'File is too large for upload. Use a PNG/WebP under ~40MB (recommended 1000×1000).'
          : xhr.status === 404
            ? `Upload failed (404) at ${API_BASE}/admin/media/upload.`
            : `Upload failed (${xhr.status}) at ${API_BASE}`;

      reject(
        new ApiError(
          json?.error?.message ?? fallback,
          json?.error?.code ?? (xhr.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_FAILED'),
          xhr.status,
        ),
      );
    };

    xhr.onerror = () => {
      reject(
        new ApiError(
          `Cannot reach API at ${API_BASE}. Check NEXT_PUBLIC_API_URL / Railway API health.`,
          'NETWORK_ERROR',
          0,
        ),
      );
    };

    xhr.send(form);
  });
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
