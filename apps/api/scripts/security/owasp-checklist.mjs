#!/usr/bin/env node
/**
 * OWASP Top 10 continuous validation checklist (CI-friendly).
 * Exit 0 when required control markers exist in the codebase.
 */
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
// apps/api/scripts/security → monorepo root
const root = join(__dirname, '..', '..', '..', '..');

const checks = [
  {
    id: 'A01:2021',
    title: 'Broken Access Control — PermissionsGuard',
    file: 'apps/api/src/common/guards/permissions.guard.ts',
  },
  {
    id: 'A02:2021',
    title: 'Cryptographic Failures — AES field encryption',
    file: 'packages/utils/src/crypto.ts',
    contains: 'encryptAesGcm',
  },
  {
    id: 'A03:2021',
    title: 'Injection — ValidationPipe whitelist',
    file: 'apps/api/src/main.ts',
    contains: 'forbidNonWhitelisted',
  },
  {
    id: 'A04:2021',
    title: 'Insecure Design — Fraud / velocity engines',
    file: 'apps/api/src/modules/security/engines/velocity-engine.service.ts',
  },
  {
    id: 'A05:2021',
    title: 'Security Misconfiguration — Helmet + headers',
    file: 'apps/api/src/common/middleware/security-headers.middleware.ts',
  },
  {
    id: 'A07:2021',
    title: 'Auth Failures — lockout + magic link + OAuth',
    file: 'apps/api/src/modules/security/engines/oauth-engine.service.ts',
  },
  {
    id: 'A08:2021',
    title: 'Software Integrity — signed requests',
    file: 'apps/api/src/common/guards/signed-request.guard.ts',
  },
  {
    id: 'A09:2021',
    title: 'Logging Failures — security audit gateway',
    file: 'apps/api/src/modules/security/engines/security-audit-gateway.service.ts',
  },
  {
    id: 'A10:2021',
    title: 'SSRF — file validation + virus scan',
    file: 'apps/api/src/modules/security/engines/virus-scanner.service.ts',
  },
];

let failed = 0;
for (const check of checks) {
  const path = join(root, check.file);
  if (!existsSync(path)) {
    console.error(`FAIL ${check.id} missing file: ${check.file} (resolved ${path})`);
    failed++;
    continue;
  }
  if (check.contains) {
    const content = readFileSync(path, 'utf8');
    if (!content.includes(check.contains)) {
      console.error(`FAIL ${check.id} missing marker "${check.contains}" in ${check.file}`);
      failed++;
      continue;
    }
  }
  console.log(`PASS ${check.id} — ${check.title}`);
}

if (failed > 0) {
  console.error(`\n${failed} OWASP control check(s) failed`);
  process.exit(1);
}
console.log('\nAll OWASP regression markers present');
