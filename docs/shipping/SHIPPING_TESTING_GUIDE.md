# Shipping — testing guide

## Automated (no credentials needed)

```bash
pnpm --filter @toy-ecom/api exec vitest run test/courier-core.spec.ts test/amazon-mapper.spec.ts test/courier-booking.spec.ts test/courier-package.spec.ts test/courier-ops.spec.ts
pnpm --filter @toy-ecom/admin exec vitest run components/orders/courier/package-math.test.ts
```

| Spec | Covers |
|---|---|
| `courier-core` | unit conversion, validation, typo warnings, volumetric/chargeable (worked example 40×30×20 cm, 2 kg → 4.8 kg), per-courier divisor, slab rounding, status ordering, status mapping, eligibility, sorting, savings, COD amount, label-format choice |
| `amazon-mapper` | request building (EXTERNAL channel, COD only when COD), response normalisation (no GST added, 10-min expiry, courier-billed weight), label spec choice, purchase parsing, label sniffing, tracking parsing/dedupe |
| `courier-booking` | single booking, double-click, two quotes, timeout → uncertain → resolve (release/attach), rejection frees slot, TOKEN_EXPIRED, stale package, price/COD mismatch, expired quote, label-store failure, cancel (reason, in-transit refused, courier refusal restores, concurrent cancel) |
| `courier-package` | mistake protection: invalid values, warning acknowledgement, correction reason, revisions, lock after booking |
| `courier-ops` | circuit breaker, package hash, ADMIN_PACKAGE precedence, analytics, reconciliation, tracking out-of-order/replay/terminal/unknown code, PDF merge |

These use mocked couriers. **Amazon payload fixtures follow Amazon's published model; item ids inside `rateItemList` and the COD service id are
illustrative because Amazon does not publish them** — confirm against real sandbox responses.

## Sandbox / manual (needs Amazon credentials)

Never run against real customer orders. Use a test order in a non-production DB or an order you are willing to cancel.

1. Providers → Amazon → Test connection with a probe PIN.
2. Prepaid order: save package → compare → book → label prints → tracking sync → cancel → correct package → re-book.
3. COD order: confirm the COD service id is picked up, COD amount equals the order total (includes COD fee).
4. Failure cases to try: invalid PIN (preflight message), tiny/huge dimensions, wait >10 min then book (expired), disable network mid-book (uncertain flow), wrong credentials (clear auth message), both couriers unavailable (nothing changes).

## Not covered by automated tests (be honest)

- Real HTTP against Amazon or Shiprocket; Postgres constraints (the fakes mirror them, the migration is not run in CI);
  the browser UI end to end (no Playwright run was possible in this environment).
