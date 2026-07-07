# apps/api — Security

## Controls

| Control | Implementation |
|---------|----------------|
| HTTPS | Enforced in production (Railway + Vercel) |
| Headers | Helmet.js (CSP, X-Frame-Options, etc.) |
| CORS | Restricted to known origins |
| Rate limiting | `@nestjs/throttler` 100 req/min global |
| Input validation | class-validator on all DTOs |
| SQL injection | Drizzle parameterized queries |
| XSS | Output encoding; no raw HTML in API responses |
| Auth | JWT with short TTL; refresh rotation |
| Passwords | bcrypt cost 12 |
| Secrets | Environment variables only |
| File uploads | Presigned URLs; content-type validation; size limits |
| Webhooks | Signature verification (Cashfree HMAC, Shiprocket) |
| Audit | Admin mutations logged to `audit_logs` |

## RBAC

All `/v1/admin/*` mutations require permission check. Never rely on frontend-only authorization.

## Data Protection

- No PII in logs
- Refresh tokens stored hashed
- Payment data never stored (Cashfree handles PCI)

## Planned (Phase 7)

- CSRF tokens on cookie-based mutations
- Per-route rate limiting tiers
- Failed login lockout
- Dependency vulnerability scanning in CI
- OWASP security review

See [Engineering Standards](../../../docs/engineering/standards.md).
