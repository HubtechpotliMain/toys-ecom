import { Injectable, Logger } from '@nestjs/common';
import * as net from 'net';
import { AppConfigService } from '../../../config/config.service';

/**
 * Virus scan providers: stub | clamav (INSTREAM) | cloud HTTP API.
 */
@Injectable()
export class VirusScannerService {
  private readonly logger = new Logger(VirusScannerService.name);

  constructor(private readonly config: AppConfigService) {}

  async scan(input: {
    buffer?: Buffer;
    filename?: string;
    mimeType?: string;
    sizeBytes?: number;
  }): Promise<{
    status: 'clean' | 'infected' | 'skipped' | 'error';
    provider: string;
    detail?: string;
  }> {
    const { provider } = this.config.virusScan;

    if (provider === 'stub') {
      return {
        status: 'clean',
        provider: 'stub',
        detail: 'No scanner configured — policy hook passed',
      };
    }

    if (provider === 'clamav') {
      if (!input.buffer) return { status: 'skipped', provider: 'clamav', detail: 'no_buffer' };
      return this.scanClamav(input.buffer, input.filename);
    }

    if (provider === 'cloud') {
      return this.scanCloud(input);
    }

    return { status: 'skipped', provider };
  }

  private async scanClamav(buffer: Buffer, filename?: string) {
    const host = this.config.virusScan.clamavHost ?? '127.0.0.1';
    const port = this.config.virusScan.clamavPort ?? 3310;

    return new Promise<{
      status: 'clean' | 'infected' | 'error';
      provider: string;
      detail?: string;
    }>((resolve) => {
      const socket = net.createConnection({ host, port }, () => {
        // zINSTREAM protocol
        socket.write('zINSTREAM\0');
        const size = Buffer.alloc(4);
        size.writeUInt32BE(buffer.length, 0);
        socket.write(size);
        socket.write(buffer);
        const end = Buffer.alloc(4);
        end.writeUInt32BE(0, 0);
        socket.write(end);
      });

      let response = '';
      socket.setTimeout(10_000);
      socket.on('data', (chunk) => {
        response += chunk.toString('utf8');
      });
      socket.on('end', () => {
        const infected = /FOUND/i.test(response) && !/OK/i.test(response);
        resolve({
          status: infected ? 'infected' : 'clean',
          provider: 'clamav',
          detail: `${filename ?? 'file'}: ${response.trim()}`,
        });
      });
      socket.on('error', (err) => {
        this.logger.warn(`ClamAV error: ${err.message}`);
        resolve({ status: 'error', provider: 'clamav', detail: err.message });
      });
      socket.on('timeout', () => {
        socket.destroy();
        resolve({ status: 'error', provider: 'clamav', detail: 'timeout' });
      });
    });
  }

  private async scanCloud(input: {
    buffer?: Buffer;
    filename?: string;
    mimeType?: string;
    sizeBytes?: number;
  }) {
    const { cloudUrl, cloudApiKey } = this.config.virusScan;
    if (!cloudUrl) {
      return { status: 'skipped' as const, provider: 'cloud', detail: 'missing_url' };
    }
    try {
      const res = await fetch(cloudUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cloudApiKey ? { Authorization: `Bearer ${cloudApiKey}` } : {}),
        },
        body: JSON.stringify({
          filename: input.filename,
          mimeType: input.mimeType,
          sizeBytes: input.sizeBytes ?? input.buffer?.length,
          // Base64 only for small files; large uploads should use signed cloud scan
          contentBase64:
            input.buffer && input.buffer.length < 2_000_000
              ? input.buffer.toString('base64')
              : undefined,
        }),
      });
      if (!res.ok) {
        return { status: 'error' as const, provider: 'cloud', detail: `http_${res.status}` };
      }
      const data = (await res.json()) as { clean?: boolean; status?: string; detail?: string };
      if (data.clean === false || data.status === 'infected') {
        return { status: 'infected' as const, provider: 'cloud', detail: data.detail };
      }
      return { status: 'clean' as const, provider: 'cloud', detail: data.detail };
    } catch (err) {
      this.logger.warn(`Cloud virus scan failed: ${(err as Error).message}`);
      return { status: 'error' as const, provider: 'cloud', detail: (err as Error).message };
    }
  }
}
