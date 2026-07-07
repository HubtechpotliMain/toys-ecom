# packages/utils — Standards

## Rules

- **Pure functions only** — no I/O, no global state
- **No dependencies** on other packages (except dev test tools)
- **Strict typing** — explicit input/output types
- **Test every function** — unit test required for new utilities

## Naming

- camelCase functions: `formatINR`, `calculateGST`
- File per domain: `gst.ts`, `currency.ts`
- Test file adjacent: `gst.test.ts`

## India-Specific Logic

GST and currency functions implement Indian tax and formatting rules. Document assumptions:

- GST rates: 5%, 12%, 18%, 28% (configurable)
- Currency: INR, paise storage (integer)
- Inter-state: IGST; intra-state: CGST + SGST

See [Engineering Standards](../../../docs/engineering/standards.md).
