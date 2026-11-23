import { NotFoundException } from '@nestjs/common';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { CatalogService } from '../src/modules/catalog/catalog.service';
import { ProductViewAssembler } from '../src/modules/pim/product-view.assembler';

/**
 * Until 23 Nov 2026 the public PDP (`GET /v1/products/:slugOrId`) served any
 * product that was not deleted, drafts and deactivated products included. The
 * storefront read now asks the assembler for active products only; admin reads
 * do not.
 */
function assemblerCapturingWhere() {
  const captured: { where?: SQL } = {};
  const chain = {
    from: () => chain,
    where: (w: SQL) => {
      captured.where = w;
      return chain;
    },
    limit: async () => [],
  };
  const drizzle = { db: { select: () => chain } };
  const assembler = new ProductViewAssembler(drizzle as never, {} as never, {} as never, {} as never);
  const sqlOf = () => new PgDialect().sqlToQuery(captured.where!).sql;
  return { assembler, sqlOf };
}

describe('product lookup visibility', () => {
  it('filters on is_active for public reads', async () => {
    const { assembler, sqlOf } = assemblerCapturingWhere();
    await expect(
      assembler.assembleBySlugOrId('wooden-train', { publicOnly: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(sqlOf()).toMatch(/"is_active" = \$\d/);
    expect(sqlOf()).toMatch(/"deleted_at" is null/);
  });

  it('does not filter on is_active for admin reads', async () => {
    const { assembler, sqlOf } = assemblerCapturingWhere();
    await expect(assembler.assembleBySlugOrId('wooden-train')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(sqlOf()).not.toMatch(/is_active/);
  });

  it('the storefront PDP build asks for public products only', async () => {
    const assembleBySlugOrId = vi.fn().mockRejectedValue(new NotFoundException());
    const buildPublicPdp = (
      CatalogService.prototype as unknown as { buildPublicPdp: (s: string) => Promise<unknown> }
    ).buildPublicPdp;
    await expect(
      buildPublicPdp.call({ productView: { assembleBySlugOrId } }, 'draft-toy'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(assembleBySlugOrId).toHaveBeenCalledWith('draft-toy', {
      includeCost: false,
      publicOnly: true,
    });
  });
});
