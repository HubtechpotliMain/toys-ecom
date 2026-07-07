# Khilona Junction — Database Architecture

**Brand:** Khilona Junction  
**Engine:** PostgreSQL 16  
**ORM:** Drizzle (application layer)  
**Status:** Phase 2 — Enterprise Database Architecture (documentation)  
**Last updated:** July 6, 2026

Enterprise-grade PostgreSQL data architecture for a single-seller premium toy e-commerce platform. **Documentation only** — no SQL migrations or application code in this phase.

---

## Current vs Target

| Aspect | Current (`packages/db`) | Target (this blueprint) |
|--------|-------------------------|-------------------------|
| Tables | 69 | ~120+ (full enterprise modules) |
| Domains | 10 | 16 modules |
| AI tables | None | Full AI content & embedding metadata |
| Analytics | Minimal | Event tracking + snapshots |
| Warehouses | None | Multi-warehouse ready |
| Versioning | Partial | Full content versioning |
| Partitioning | None | Orders partitioned at scale |

---

## Phase 2 Deliverables

| # | Document | Description |
|---|----------|-------------|
| 1 | [Database Philosophy](01-philosophy.md) | Why PostgreSQL, conventions, money, JSONB, retention |
| 2 | [ER Diagram](02-er-diagram.md) | Complete relationship map |
| 3 | [Complete Schema](03-complete-schema.md) | Every table by module |
| 4 | [Constraints](04-constraints.md) | PKs, FKs, checks, cascade rules |
| 5 | [Index Strategy](05-index-strategy.md) | Indexes per table with rationale |
| 6 | [Soft Delete Strategy](06-soft-delete.md) | deleted_at, restore, archive |
| 7 | [Audit System](07-audit-system.md) | Field-level history, rollback |
| 8 | [Versioning](08-versioning.md) | Product, SEO, AI, CMS versions |
| 9 | [Performance Strategy](09-performance-strategy.md) | Query targets, pooling, partitioning |
| 10 | [Security Strategy](10-security-strategy.md) | RBAC, PII, encryption, GDPR |
| 11 | [Folder Structure](11-folder-structure.md) | Dedicated `database/` module layout |

---

## Quick Reference

- [Existing schema summary](schema.md) — current 69-table implementation
- [packages/db/docs](../../packages/db/docs/README.md) — current package docs
- [Technical Architecture](../architecture/technical-architecture.md)
- [Enterprise Constitution](../001-enterprise-constitution.md)

---

## Approval Gate

Phase 3 (schema implementation) may begin when:

1. All 11 deliverables reviewed and approved
2. Gap analysis between current 69 tables and target schema acknowledged
3. Migration strategy from current schema documented

See [phase-2/README.md](phase-2/README.md).
