import type { Request, Response, NextFunction } from 'express';
import { createGzip } from 'zlib';

const MIN_COMPRESS_BYTES = 1024;

/** Lightweight gzip compression for JSON/text responses */
export function compressionMiddleware(req: Request, res: Response, next: NextFunction) {
  const accept = req.headers['accept-encoding'] ?? '';
  if (!accept.includes('gzip')) {
    next();
    return;
  }

  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);
  const chunks: Buffer[] = [];

  res.write = ((chunk: unknown, ...args: unknown[]) => {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    return true;
  }) as typeof res.write;

  res.end = ((chunk?: unknown, ...args: unknown[]) => {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    const body = Buffer.concat(chunks);
    const contentType = String(res.getHeader('content-type') ?? '');
    const compressible =
      contentType.includes('json') ||
      contentType.includes('text') ||
      contentType.includes('javascript');

    if (body.length >= MIN_COMPRESS_BYTES && compressible) {
      const gzip = createGzip();
      res.setHeader('Content-Encoding', 'gzip');
      res.removeHeader('Content-Length');
      gzip.end(body);
      gzip.on('data', (data) => originalWrite(data));
      gzip.on('end', () => originalEnd());
      gzip.on('error', () => {
        res.removeHeader('Content-Encoding');
        originalEnd(body);
      });
      return res;
    }

    return originalEnd(body);
  }) as typeof res.end;

  next();
}
