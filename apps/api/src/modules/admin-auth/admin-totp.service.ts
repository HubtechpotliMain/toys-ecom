import { Injectable, Logger } from '@nestjs/common';
import { compareSync, hashSync } from 'bcryptjs';
import {
  buildTotpUri,
  decryptAesGcm,
  encryptAesGcm,
  generateRecoveryCodes,
  generateTotpSecret,
  hashToken,
  normalizeRecoveryCode,
  verifyTotp,
} from '@repo/utils';
import { AppConfigService } from '../../config/config.service';
import { AdminSecurityRepository } from './admin-security.repository';
import { ADMIN_RECOVERY_CODE_COUNT } from '../../common/constants';

export interface TotpEnrolment {
  /** Base32 secret, shown once during setup so the user can type it manually. */
  secret: string;
  /** `otpauth://` URI for the QR code. */
  uri: string;
  /** Ciphertext to persist. The plaintext secret is never stored. */
  encryptedSecret: string;
}

/**
 * TOTP enrolment and verification, plus single-use recovery codes.
 *
 * Secrets are encrypted at rest with AES-256-GCM under a key derived from the
 * admin signing secret (`AppConfigService.adminEncryptionKey`). A database
 * compromise alone therefore does not yield working second factors — the
 * attacker also needs the application's key material.
 */
@Injectable()
export class AdminTotpService {
  private readonly logger = new Logger(AdminTotpService.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly securityRepo: AdminSecurityRepository,
  ) {}

  /** Create a fresh secret. Nothing is persisted here — the caller decides when. */
  createEnrolment(accountEmail: string): TotpEnrolment {
    const secret = generateTotpSecret();
    return {
      secret,
      uri: buildTotpUri({
        secret,
        accountName: accountEmail,
        issuer: 'Khilona Junction Admin',
      }),
      encryptedSecret: encryptAesGcm(secret, this.config.adminEncryptionKey),
    };
  }

  encryptSecret(secret: string): string {
    return encryptAesGcm(secret, this.config.adminEncryptionKey);
  }

  /**
   * Decrypt a stored secret. Returns null rather than throwing when the
   * ciphertext cannot be read (key rotated, row corrupted) so that verification
   * fails closed instead of 500-ing the login endpoint.
   */
  private decryptSecret(encrypted: string): string | null {
    try {
      return decryptAesGcm(encrypted, this.config.adminEncryptionKey);
    } catch (err) {
      this.logger.error(
        `Unable to decrypt a stored TOTP secret — key rotation or data corruption. ${
          err instanceof Error ? err.message : ''
        }`,
      );
      return null;
    }
  }

  /** Verify a 6-digit code against a stored (encrypted) secret. */
  verifyCode(encryptedSecret: string | null | undefined, code: string): boolean {
    if (!encryptedSecret) return false;
    const secret = this.decryptSecret(encryptedSecret);
    if (!secret) return false;
    return verifyTotp(secret, code) !== null;
  }

  /** Verify against a plaintext secret held only in the enrolment round-trip. */
  verifyCodeAgainstSecret(secret: string, code: string): boolean {
    return verifyTotp(secret, code) !== null;
  }

  // ─── Recovery codes ────────────────────────────────────────────────────────

  /**
   * Issue a fresh set of backup codes, replacing any that exist.
   *
   * Returns the plaintext codes — the ONLY time they exist outside the user's
   * hands. They are bcrypt-hashed before storage, are never logged, and are
   * never sent by email.
   */
  async issueRecoveryCodes(adminUserId: string): Promise<string[]> {
    const codes = generateRecoveryCodes(ADMIN_RECOVERY_CODE_COUNT);
    await this.securityRepo.deleteRecoveryCodes(adminUserId);
    await this.securityRepo.insertRecoveryCodes(
      codes.map((code) => ({
        adminUserId,
        // bcrypt rather than SHA-256: recovery codes are ~50 bits of entropy,
        // low enough that a fast hash over a stolen table would be brute-forceable.
        codeHash: hashSync(normalizeRecoveryCode(code), 10),
      })),
    );
    return codes;
  }

  /**
   * Spend a recovery code. Returns true only if an unused code matched and was
   * atomically consumed — a code cannot be redeemed twice, including by two
   * simultaneous requests.
   */
  async consumeRecoveryCode(adminUserId: string, candidate: string): Promise<boolean> {
    const normalized = normalizeRecoveryCode(candidate);
    if (normalized.length < 8) return false;

    const rows = await this.securityRepo.listUnusedRecoveryCodes(adminUserId);
    for (const row of rows) {
      if (!compareSync(normalized, row.codeHash)) continue;
      const consumed = await this.securityRepo.consumeRecoveryCode(row.id);
      return consumed !== null;
    }
    return false;
  }

  countRemainingRecoveryCodes(adminUserId: string): Promise<number> {
    return this.securityRepo.countUnusedRecoveryCodes(adminUserId);
  }

  /**
   * Destroy every backup code without issuing replacements. Used when the
   * authenticator they backed up is removed — leaving them alive would keep a
   * standing password-only bypass on an account with no second factor.
   */
  clearRecoveryCodes(adminUserId: string) {
    return this.securityRepo.deleteRecoveryCodes(adminUserId);
  }

  /** Opaque handle used to carry an in-progress enrolment between two requests. */
  enrolmentFingerprint(encryptedSecret: string): string {
    return hashToken(encryptedSecret).slice(0, 32);
  }
}
