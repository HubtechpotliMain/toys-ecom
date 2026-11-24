import { getAdminApiBase, getAdminUploadBases } from '../api-base';
import { mutatingRequestHeaders } from '../auth/access-token';
import { runAuthorized } from '../auth/authorized-request';
import { ApiError } from './api-error';
import { createRequestId, logApiRequest } from './logger';

/**
 * Multipart uploads and binary downloads for the admin app.
 *
 * These cannot use the JSON request path (one sends a file, the other receives
 * bytes), and each feature used to hand-roll its own fetch or XHR with a token
 * read straight from the store. None of those copies renewed an expired token,
 * so an upload after a quiet quarter of an hour answered 401, and a 401 inside
 * a mutation signed the admin out. Both now run through `runAuthorized`, the
 * same wrapper every JSON request uses.
 */

/** Renew before an upload unless the token is good for this long. */
const UPLOAD_MIN_TOKEN_VALIDITY_MS = 2 * 60_000;
const DEFAULT_UPLOAD_TIMEOUT_MS = 5 * 60_000;

interface RawResponse {
  status: number;
  text: string;
}

interface UploadJson<T> {
  success?: boolean;
  data?: T;
  error?: { message?: string; code?: string; details?: { field: string; message: string }[] };
}

export interface UploadOptions {
  /** 0-100, called as bytes leave the browser. */
  onProgress?: (percent: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
}

function xhrPost(
  url: string,
  headers: Record<string, string>,
  form: FormData,
  options: UploadOptions,
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.withCredentials = true;
    xhr.timeout = options.timeoutMs ?? DEFAULT_UPLOAD_TIMEOUT_MS;
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !options.onProgress) return;
      // Hold at 99 until the server has actually answered.
      options.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
    };
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new ApiError(`Cannot reach the upload server at ${url}.`, 'NETWORK_ERROR', 0));
    xhr.ontimeout = () =>
      reject(new ApiError('The upload timed out. Check your connection and try again.', 'TIMEOUT', 0));
    xhr.onabort = () => reject(new ApiError('Upload cancelled.', 'ABORTED', 0));

    if (options.signal) {
      if (options.signal.aborted) {
        xhr.abort();
        return;
      }
      options.signal.addEventListener('abort', () => xhr.abort(), { once: true });
    }
    xhr.send(form);
  });
}

function parseJson<T>(text: string): UploadJson<T> | null {
  try {
    return JSON.parse(text) as UploadJson<T>;
  } catch {
    return null;
  }
}

/**
 * The API answers this when the request carried a valid access token but no
 * session cookie at all. For an upload that means the upload HOST is one the
 * browser will not send the session cookie to — a routing problem, not an
 * expired session — so the next host is tried instead of signing anyone out.
 */
function sessionCookieDidNotArrive(response: RawResponse): boolean {
  if (response.status !== 401) return false;
  return /session cookie required/i.test(parseJson(response.text)?.error?.message ?? '');
}

/** The upload host that last worked, so later uploads skip the dead one. */
let preferredUploadBase = 0;

/**
 * POST a multipart form to an admin endpoint.
 *
 * The same FormData is re-sent on a retry. That cannot store a file twice: the
 * only automatic retries follow a 401, which the API issues before it reads the
 * body. A network failure mid-upload is surfaced, never silently retried.
 */
export async function uploadWithAuth<T>(
  path: string,
  form: FormData,
  options: UploadOptions = {},
): Promise<T> {
  const bases = getAdminUploadBases();
  const requestId = createRequestId();
  const startedAt = Date.now();
  let usedUrl = '';

  const send = async (token: string | null): Promise<RawResponse> => {
    const headers: Record<string, string> = {
      'X-Request-Id': requestId,
      ...mutatingRequestHeaders(),
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    let index = Math.min(preferredUploadBase, bases.length - 1);
    for (;;) {
      usedUrl = `${bases[index]}/admin${path}`;
      const response = await xhrPost(usedUrl, headers, form, options);
      if (sessionCookieDidNotArrive(response) && index + 1 < bases.length) {
        console.warn('[admin-auth]', {
          event: 'upload_host_without_session_cookie',
          host: bases[index],
          fallback: bases[index + 1],
        });
        index += 1;
        preferredUploadBase = index;
        continue;
      }
      return response;
    }
  };

  const response = await runAuthorized(send, (r) => r.status, {
    minValidityMs: UPLOAD_MIN_TOKEN_VALIDITY_MS,
  });
  const json = parseJson<T>(response.text);
  const ok = response.status >= 200 && response.status < 300 && json?.success && json.data != null;

  logApiRequest({
    url: usedUrl,
    method: 'POST',
    status: response.status,
    durationMs: Date.now() - startedAt,
    requestId,
    // Only the server's own message — never the token or the file bytes.
    error: ok ? undefined : (json?.error?.message ?? `HTTP ${response.status}`),
  });

  if (ok) {
    options.onProgress?.(100);
    return json!.data as T;
  }

  const fallback =
    response.status === 413
      ? 'File is too large for upload. Use a PNG/WebP under ~40MB (recommended 1000×1000).'
      : `Upload failed (${response.status}).`;
  throw new ApiError(
    json?.error?.message ?? fallback,
    json?.error?.code ?? (response.status === 413 ? 'PAYLOAD_TOO_LARGE' : 'UPLOAD_FAILED'),
    response.status,
    json?.error?.details,
  );
}

export interface DownloadOptions {
  method?: 'GET' | 'POST';
  /** Sent as JSON. */
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

/**
 * Fetch a non-JSON response (PDF, CSV, label) from an admin endpoint. Resolves
 * with the raw `Response` so callers can read headers as well as the bytes.
 * `path` is the full API path, e.g. `/admin/orders/:id/invoice`.
 */
export async function downloadWithAuth(path: string, options: DownloadOptions = {}): Promise<Response> {
  const method = options.method ?? 'GET';
  const url = new URL(
    `${getAdminApiBase()}${path}`,
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost',
  );
  for (const [key, value] of Object.entries(options.params ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }

  const send = async (token: string | null): Promise<Response> => {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (method !== 'GET') Object.assign(headers, mutatingRequestHeaders());
    try {
      return await fetch(url.toString(), {
        method,
        headers,
        credentials: 'include',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'network error';
      throw new ApiError(`Download failed: cannot reach the server (${detail}).`, 'NETWORK_ERROR', 0);
    }
  };

  const response = await runAuthorized(send, (r) => r.status);
  if (!response.ok) {
    // Errors still arrive as the JSON envelope; surface the API's own message.
    const json = (await response.json().catch(() => null)) as {
      error?: { code?: string; message?: string; meta?: Record<string, unknown> };
    } | null;
    throw new ApiError(
      json?.error?.message ?? `Download failed (${response.status}).`,
      json?.error?.code ?? 'DOWNLOAD_FAILED',
      response.status,
      undefined,
      json?.error?.meta,
    );
  }
  return response;
}

/** Hand a downloaded blob to the browser's save dialog. */
export function saveBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

/** @internal test helper */
export function _resetUploadRoutingForTests(): void {
  preferredUploadBase = 0;
}
