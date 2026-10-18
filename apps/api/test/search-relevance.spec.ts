import { describe, expect, it } from 'vitest';
import { createDatabase } from '@repo/database';
import { CatalogRepository } from '../src/modules/catalog/catalog.repository';

/**
 * The Postgres search path is the only one in production (Meilisearch is
 * disabled), and it used to sort matches newest-first: `/search?q=car` showed
 * keychains carrying a "car" keyword above every actual car. These compile the
 * query (no connection is made) and assert the relevance ordering is there.
 */
function compiled(filters: Parameters<CatalogRepository['listProducts']>[0]) {
  const repo = new CatalogRepository(createDatabase('postgres://u:p@127.0.0.1:1/never'), {} as never);
  const query = repo.listProducts(filters) as unknown as { toSQL(): { sql: string; params: unknown[] } };
  const { sql, params } = query.toSQL();
  return { orderBy: sql.slice(sql.indexOf('order by')).replace(/\s+/g, ' '), params };
}

describe('product search relevance (Postgres path)', () => {
  it('ranks whole-word name matches, then name matches, then keyword-only matches', () => {
    const { orderBy, params } = compiled({ q: 'car', limit: 24, offset: 0 });
    expect(orderBy).toMatch(/^order by case when "products"\."name" ~\* \$\d+ then 0 when "products"\."name" ilike \$\d+ then 1 else 2 end, "products"\."created_at" desc/);
    expect(params).toContain('\\m(car|cars?)\\M');
  });

  it('matches the singular and plural of the term', () => {
    expect(compiled({ q: 'Cars', limit: 24, offset: 0 }).params).toContain('\\m(cars|cars?)\\M');
  });

  it('escapes regex metacharacters in the query', () => {
    expect(compiled({ q: 'c++ (kit)', limit: 24, offset: 0 }).params).toContain('\\m(c\\+\\+ \\(kit\\)|c\\+\\+ \\(kit\\)s?)\\M');
  });

  it('leaves an explicit sort untouched', () => {
    expect(compiled({ q: 'car', sort: 'price_asc', limit: 24, offset: 0 }).orderBy).toMatch(/^order by "products"\."base_price" asc/);
  });

  it('does not apply relevance to plain listings without a query', () => {
    expect(compiled({ limit: 24, offset: 0 }).orderBy).toMatch(/^order by "products"\."created_at" desc/);
  });
});
