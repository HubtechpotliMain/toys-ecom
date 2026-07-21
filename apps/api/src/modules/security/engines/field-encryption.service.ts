import { Injectable } from '@nestjs/common';
import { encryptAesGcm, decryptAesGcm } from '@repo/utils';
import { AppConfigService } from '../../../config/config.service';

const PII_FIELDS = ['phone', 'email', 'addressLine1', 'addressLine2', 'pan', 'gstin'] as const;

/**
 * Field-level AES-256-GCM encryption for PII.
 * Uses FIELD_ENCRYPTION_KEY (falls back to derived JWT secret in non-prod).
 */
@Injectable()
export class FieldEncryptionService {
  constructor(private readonly config: AppConfigService) {}

  get piiFields() {
    return PII_FIELDS;
  }

  encrypt(plaintext: string): string {
    return encryptAesGcm(plaintext, this.config.fieldEncryptionKey);
  }

  decrypt(ciphertext: string): string {
    if (!ciphertext.startsWith('v1:')) return ciphertext;
    return decryptAesGcm(ciphertext, this.config.fieldEncryptionKey);
  }

  encryptObject<T extends Record<string, unknown>>(
    obj: T,
    fields: readonly string[] = PII_FIELDS,
  ): T {
    const out = { ...obj };
    for (const field of fields) {
      const val = out[field];
      if (typeof val === 'string' && val.length > 0 && !val.startsWith('v1:')) {
        (out as Record<string, unknown>)[field] = this.encrypt(val);
      }
    }
    return out;
  }

  decryptObject<T extends Record<string, unknown>>(
    obj: T,
    fields: readonly string[] = PII_FIELDS,
  ): T {
    const out = { ...obj };
    for (const field of fields) {
      const val = out[field];
      if (typeof val === 'string' && val.startsWith('v1:')) {
        try {
          (out as Record<string, unknown>)[field] = this.decrypt(val);
        } catch {
          // leave encrypted if key mismatch
        }
      }
    }
    return out;
  }
}
