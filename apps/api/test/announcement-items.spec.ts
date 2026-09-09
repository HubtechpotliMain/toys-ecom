import { describe, expect, it, beforeEach, vi } from 'vitest';
import { BadRequestException, ConflictException, HttpException, NotFoundException } from '@nestjs/common';
import {
  createAnnouncementItemSchema,
  reorderAnnouncementItemsSchema,
  updateAnnouncementItemSchema,
} from '@repo/types';
import { CmsService } from '../src/modules/cms/cms.service';

/**
 * Regression tests for the announcement-bar duplication / ordering incident
 * (Sept 2026): production held 21 copies of each default announcement because
 * the boot-time seed re-inserted them on every deploy, reorder ran N
 * concurrent UPDATEs outside a transaction, and no mutation invalidated the
 * homepage / storefront caches.
 */

const body = (e: unknown) => (e as HttpException).getResponse() as Record<string, unknown>;

function uniqueViolation() {
  // drizzle-orm >= 0.44 shape: wrapper error with the driver error in `.cause`
  return Object.assign(new Error('Failed query: insert into "announcement_items" …'), {
    cause: Object.assign(new Error('duplicate key value violates unique constraint'), {
      code: '23505',
      constraint_name: 'uq_announcement_items_live_message',
    }),
  });
}

function buildService() {
  const rows = [
    { id: 'a1b2c3d4-0000-4000-8000-000000000001', message: 'A', sortOrder: 0, deletedAt: null },
    { id: 'a1b2c3d4-0000-4000-8000-000000000002', message: 'B', sortOrder: 1, deletedAt: null },
    { id: 'a1b2c3d4-0000-4000-8000-000000000003', message: 'C', sortOrder: 2, deletedAt: null },
  ];
  const repo = {
    listAllAnnouncementItems: vi.fn(async () => rows),
    nextAnnouncementSortOrder: vi.fn(async () => 3),
    createAnnouncementItem: vi.fn(async (d: Record<string, unknown>) => [{ id: 'new', ...d }]),
    updateAnnouncementItem: vi.fn(async (id: string, d: Record<string, unknown>) => [{ id, ...d }]),
    softDeleteAnnouncementItem: vi.fn(async (id: string) => [{ id, deletedAt: new Date() }]),
    reorderAnnouncementItems: vi.fn(async (ids: string[]) => ids.length),
  };
  const cacheInvalidation = {
    invalidateContent: vi.fn(async () => undefined),
    revalidateStorefront: vi.fn(async () => ({ results: [] })),
  };
  const noop = {} as never;
  const svc = new CmsService(
    repo as never,
    noop, noop, noop, noop, noop, noop, noop, noop, noop, noop, noop, noop,
    cacheInvalidation as never,
    noop,
  );
  return { svc, repo, cacheInvalidation, rows };
}

describe('announcement zod schemas', () => {
  it('trims the message and turns an empty link into null', () => {
    const out = createAnnouncementItemSchema.parse({ message: '  Free Shipping  ', linkUrl: '' });
    expect(out.message).toBe('Free Shipping');
    expect(out.linkUrl).toBeNull();
    expect(out.sortOrder).toBeUndefined();
  });

  it('rejects a blank message with a readable message', () => {
    const r = createAnnouncementItemSchema.safeParse({ message: '   ' });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe('Message is required');
  });

  it('accepts site-relative paths and http(s) links, rejects other schemes', () => {
    expect(createAnnouncementItemSchema.parse({ message: 'x', linkUrl: '/offers' }).linkUrl).toBe('/offers');
    expect(createAnnouncementItemSchema.parse({ message: 'x', linkUrl: 'https://khilonajunction.com/offers' }).linkUrl)
      .toBe('https://khilonajunction.com/offers');
    expect(createAnnouncementItemSchema.safeParse({ message: 'x', linkUrl: 'javascript:alert(1)' }).success).toBe(false);
    expect(createAnnouncementItemSchema.safeParse({ message: 'x', linkUrl: '//evil.example' }).success).toBe(false);
  });

  it('partial update leaves omitted fields undefined', () => {
    const out = updateAnnouncementItemSchema.parse({ isActive: false });
    expect(out.isActive).toBe(false);
    expect(out.message).toBeUndefined();
    expect(out.sortOrder).toBeUndefined();
  });

  it('reorder requires unique uuids', () => {
    const id = 'a1b2c3d4-0000-4000-8000-000000000001';
    expect(reorderAnnouncementItemsSchema.safeParse({ ids: [id, id] }).success).toBe(false);
    expect(reorderAnnouncementItemsSchema.safeParse({ ids: ['nope'] }).success).toBe(false);
    expect(reorderAnnouncementItemsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(reorderAnnouncementItemsSchema.safeParse({ ids: [id] }).success).toBe(true);
  });
});

describe('CmsService announcements', () => {
  let ctx: ReturnType<typeof buildService>;
  beforeEach(() => {
    ctx = buildService();
  });

  it('create appends after the last row when sortOrder is omitted and bumps caches', async () => {
    const item = await ctx.svc.createAnnouncementItem({ message: ' New ', linkUrl: '' });
    expect(ctx.repo.createAnnouncementItem).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'New', linkUrl: null, sortOrder: 3, isActive: true, openInNewTab: false }),
    );
    expect(item).toMatchObject({ id: 'new', message: 'New' });
    expect(ctx.cacheInvalidation.invalidateContent).toHaveBeenCalledWith('announcement_create', undefined);
    expect(ctx.cacheInvalidation.revalidateStorefront).toHaveBeenCalledWith(['announcement-bar', 'homepage']);
  });

  it('create maps the unique index violation to a concise 409, never the SQL text', async () => {
    ctx.repo.createAnnouncementItem.mockRejectedValueOnce(uniqueViolation());
    let err: unknown;
    try {
      await ctx.svc.createAnnouncementItem({ message: 'Free Shipping on Eligible Orders' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(ConflictException);
    const b = body(err);
    expect(b.error).toBe('ANNOUNCEMENT_DUPLICATE');
    expect(b.message).toBe('An announcement with this message already exists.');
    expect(JSON.stringify(b)).not.toMatch(/Failed query|insert into/);
    expect(ctx.cacheInvalidation.invalidateContent).not.toHaveBeenCalled();
  });

  it('create rejects an invalid body with a zod error (400 via the global filter), not a raw error', async () => {
    await expect(ctx.svc.createAnnouncementItem({ message: '' })).rejects.toMatchObject({ name: 'ZodError' });
    expect(ctx.repo.createAnnouncementItem).not.toHaveBeenCalled();
  });

  it('update sends only the provided fields, 404s on a missing/deleted row, and bumps caches', async () => {
    await ctx.svc.updateAnnouncementItem('x', { isActive: false });
    expect(ctx.repo.updateAnnouncementItem).toHaveBeenCalledWith('x', { isActive: false });
    expect(ctx.cacheInvalidation.invalidateContent).toHaveBeenCalledWith('announcement_update', undefined);

    ctx.repo.updateAnnouncementItem.mockResolvedValueOnce([]);
    await expect(ctx.svc.updateAnnouncementItem('gone', { isActive: true })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('update with an empty patch is a 400, not a silent no-op', async () => {
    await expect(ctx.svc.updateAnnouncementItem('x', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(ctx.repo.updateAnnouncementItem).not.toHaveBeenCalled();
  });

  it('update maps a duplicate message to 409', async () => {
    ctx.repo.updateAnnouncementItem.mockRejectedValueOnce(uniqueViolation());
    await expect(ctx.svc.updateAnnouncementItem('x', { message: 'Easy Returns' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('delete soft-deletes once, 404s on repeat, and bumps caches', async () => {
    await ctx.svc.deleteAnnouncementItem('x');
    expect(ctx.cacheInvalidation.invalidateContent).toHaveBeenCalledWith('announcement_delete', undefined);
    ctx.repo.softDeleteAnnouncementItem.mockResolvedValueOnce([]);
    await expect(ctx.svc.deleteAnnouncementItem('x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reorder writes positions by index and appends rows the client did not list', async () => {
    const [a, b, c] = ctx.rows.map((r) => r.id);
    const res = await ctx.svc.reorderAnnouncementItems({ ids: [c, a] });
    expect(ctx.repo.reorderAnnouncementItems).toHaveBeenCalledWith([c, a, b]);
    expect(res).toEqual({ success: true, count: 3 });
    expect(ctx.cacheInvalidation.invalidateContent).toHaveBeenCalledWith('announcement_reorder', undefined);
  });

  it('reorder with an id that no longer exists is a 400 telling the admin to refresh', async () => {
    let err: unknown;
    try {
      await ctx.svc.reorderAnnouncementItems({ ids: ['a1b2c3d4-0000-4000-8000-00000000dead'] });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(BadRequestException);
    expect(body(err).error).toBe('ANNOUNCEMENT_STALE');
    expect(ctx.repo.reorderAnnouncementItems).not.toHaveBeenCalled();
  });

  it('reorder rejects malformed bodies before touching the database', async () => {
    await expect(ctx.svc.reorderAnnouncementItems({ ids: 'not-a-list' })).rejects.toMatchObject({ name: 'ZodError' });
    await expect(ctx.svc.reorderAnnouncementItems({})).rejects.toMatchObject({ name: 'ZodError' });
    expect(ctx.repo.reorderAnnouncementItems).not.toHaveBeenCalled();
  });
});

describe('boot-time announcement seed', () => {
  it('only inserts when the table has no live rows (the every-deploy duplication root cause)', async () => {
    const { ANNOUNCEMENT_SEED_SQL } = require('../../../database/scripts/run-migrate.cjs') as { ANNOUNCEMENT_SEED_SQL: string };
    expect(ANNOUNCEMENT_SEED_SQL).toMatch(/WHERE NOT EXISTS \(\s*SELECT 1 FROM "announcement_items" WHERE "deleted_at" IS NULL\s*\)/);
    expect(ANNOUNCEMENT_SEED_SQL).not.toMatch(/ON CONFLICT DO NOTHING/);
  });
});

describe('boot-time CMS schema recovery', () => {
  it('replays the editor-required migrations after the Drizzle journal', () => {
    const { CRITICAL_CMS_MIGRATIONS } = require('../../../database/scripts/run-migrate.cjs') as {
      CRITICAL_CMS_MIGRATIONS: string[];
    };
    expect(CRITICAL_CMS_MIGRATIONS).toEqual([
      '0037_cms_experience_advanced.sql',
      '0070_cms_page_published_snapshot.sql',
    ]);
  });
});
