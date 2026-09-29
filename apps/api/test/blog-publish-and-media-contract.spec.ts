import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, HttpException, NotFoundException } from '@nestjs/common';
import { CmsService } from '../src/modules/cms/cms.service';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/**
 * Regression tests for the Sept 2026 admin blog incident.
 *
 * The admin's sidebar Publish control was rendered on /blogs/new, so clicking
 * it sent POST /admin/blogs/new/publish. `blogs.id` is a uuid column, so the
 * literal "new" reached Postgres as `WHERE id = 'new'`, came back as 22P02,
 * and — because the global filter did not recognise that code — surfaced to
 * the operator as a bare "Server error (500). Please retry."
 */

const VALID_ID = 'a1b2c3d4-0000-4000-8000-000000000001';

const body = (e: unknown) => (e as HttpException).getResponse() as Record<string, unknown>;

function buildService() {
  const blog = {
    id: VALID_ID,
    title: 'Ten Best Educational Toys',
    slug: 'ten-best-educational-toys',
    content: '<h2>Why they matter</h2><p>Because play teaches.</p>',
    isPublished: false,
    publishedAt: null as Date | null,
  };
  const repo = {
    findBlogById: vi.fn(async (id: string) => (id === VALID_ID ? [blog] : [])),
    updateBlog: vi.fn(async (id: string, patch: Record<string, unknown>) => [{ ...blog, ...patch, id }]),
    softDeleteBlog: vi.fn(async (id: string) => [{ ...blog, id, deletedAt: new Date() }]),
    findBlogBySlugAny: vi.fn(async () => []),
  };
  const searchSync = { publishUpsert: vi.fn(), publishDelete: vi.fn() };
  const cacheInvalidation = {
    invalidateContent: vi.fn(async () => undefined),
    revalidateStorefront: vi.fn(async () => ({ results: [] })),
    onBlogChanged: vi.fn(async () => undefined),
  };
  const noop = {} as never;
  const svc = new CmsService(
    repo as never,
    noop, noop, noop, noop, noop, noop, noop, noop, noop, noop, noop, noop,
    cacheInvalidation as never,
    noop,
  );
  // searchSync is one of the positional deps above; overwrite it by name so the
  // test does not depend on its exact constructor position.
  (svc as unknown as Record<string, unknown>).searchSync = searchSync;
  return { svc, repo, cacheInvalidation, blog };
}

describe('blog id validation', () => {
  // "new" is the exact value the admin create route put in the path.
  const malformed = ['new', '', 'undefined', 'null', '123', 'not-a-uuid', '../../etc/passwd'];

  it.each(malformed)('publishBlog(%j) is a 404 and never reaches the database', async (id) => {
    const { svc, repo } = buildService();
    await expect(svc.publishBlog(id)).rejects.toBeInstanceOf(NotFoundException);
    // The point of the guard: no uuid comparison is ever issued, so Postgres
    // cannot raise 22P02 and the request cannot become a 500.
    expect(repo.findBlogById).not.toHaveBeenCalled();
  });

  it.each(malformed)('unpublishBlog(%j) is a 404 and never reaches the database', async (id) => {
    const { svc, repo } = buildService();
    await expect(svc.unpublishBlog(id)).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findBlogById).not.toHaveBeenCalled();
  });

  it('updateBlog with a malformed id is a 404 and never reaches the database', async () => {
    const { svc, repo } = buildService();
    await expect(svc.updateBlog('new', { title: 'x' })).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findBlogById).not.toHaveBeenCalled();
  });

  it('deleteBlog with a malformed id is a 404 and never reaches the database', async () => {
    const { svc, repo } = buildService();
    await expect(svc.deleteBlog('new')).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.softDeleteBlog).not.toHaveBeenCalled();
  });

  it('getBlogById with a malformed id is a 404 and never reaches the database', async () => {
    const { svc, repo } = buildService();
    await expect(svc.getBlogById('new')).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findBlogById).not.toHaveBeenCalled();
  });

  it('still accepts a well-formed uuid', async () => {
    const { svc, repo } = buildService();
    await expect(svc.publishBlog(VALID_ID)).resolves.toBeTruthy();
    expect(repo.findBlogById).toHaveBeenCalledWith(VALID_ID);
  });

  it('a well-formed but unknown uuid is also a 404', async () => {
    const { svc } = buildService();
    await expect(svc.publishBlog('a1b2c3d4-0000-4000-8000-00000000dead')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('publish validation returns 4xx, never 500', () => {
  it.each([
    ['title', { title: '   ' }, 'Blog title is required before publishing.'],
    ['content', { content: '' }, 'Blog body content is required before publishing.'],
    ['slug', { slug: '' }, 'Blog slug is required before publishing.'],
  ])('a missing %s is a BadRequest with a usable message', async (_field, patch, expected) => {
    const { svc, repo, blog } = buildService();
    repo.findBlogById.mockResolvedValueOnce([{ ...blog, ...patch }] as never);

    const err = await svc.publishBlog(VALID_ID).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(BadRequestException);
    expect(body(err)['message']).toBe(expected);
  });
});

describe('publish is idempotent', () => {
  it('preserves the original publishedAt when republishing', async () => {
    const { svc, repo, blog } = buildService();
    const firstPublished = new Date('2026-01-01T00:00:00.000Z');
    repo.findBlogById.mockResolvedValueOnce([
      { ...blog, isPublished: true, publishedAt: firstPublished },
    ] as never);

    await svc.publishBlog(VALID_ID);

    expect(repo.updateBlog).toHaveBeenCalledWith(VALID_ID, {
      isPublished: true,
      publishedAt: firstPublished,
    });
  });

  it('sets publishedAt on the first publish', async () => {
    const { svc, repo } = buildService();
    await svc.publishBlog(VALID_ID);
    const patch = repo.updateBlog.mock.calls[0]?.[1] as { isPublished: boolean; publishedAt: Date };
    expect(patch.isPublished).toBe(true);
    expect(patch.publishedAt).toBeInstanceOf(Date);
  });
});

describe('HttpExceptionFilter maps Postgres codes to 4xx', () => {
  function runFilter(exception: unknown) {
    const json = vi.fn();
    const status = vi.fn(() => ({ json }));
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({
          method: 'POST',
          url: '/v1/admin/blogs/new/publish',
          originalUrl: '/v1/admin/blogs/new/publish',
          headers: {},
        }),
      }),
    };
    new HttpExceptionFilter().catch(exception, host as never);
    return { status, json, payload: json.mock.calls[0]?.[0] as Record<string, unknown> };
  }

  function pgError(code: string, message: string) {
    // drizzle-orm >= 0.44 hides the driver error in `.cause`.
    return Object.assign(new Error('Failed query: select … from "blogs" where "id" = $1'), {
      cause: Object.assign(new Error(message), { code }),
    });
  }

  it('22P02 becomes 400, not 500 — this is what produced the reported error', () => {
    const { status, payload } = runFilter(
      pgError('22P02', 'invalid input syntax for type uuid: "new"'),
    );
    expect(status).toHaveBeenCalledWith(400);
    expect((payload['error'] as Record<string, unknown>)['code']).toBe('INVALID_IDENTIFIER');
  });

  it('never leaks the driver message or the SQL to the client', () => {
    const { payload } = runFilter(
      pgError('22P02', 'invalid input syntax for type uuid: "new"'),
    );
    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('invalid input syntax');
    expect(serialized).not.toContain('select');
    expect(serialized).not.toContain('blogs');
  });

  it('23502 (not-null) becomes 400', () => {
    const { status, payload } = runFilter(
      pgError('23502', 'null value in column "title" violates not-null constraint'),
    );
    expect(status).toHaveBeenCalledWith(400);
    expect((payload['error'] as Record<string, unknown>)['code']).toBe('MISSING_REQUIRED_FIELD');
  });

  it('an genuinely unexpected error is still a 500', () => {
    const { status, payload } = runFilter(new Error('kaboom'));
    expect(status).toHaveBeenCalledWith(500);
    expect((payload['error'] as Record<string, unknown>)['code']).toBe('INTERNAL_ERROR');
  });

  it('existing constraint mappings are unchanged', () => {
    expect(runFilter(pgError('23505', 'duplicate key')).status).toHaveBeenCalledWith(409);
    expect(runFilter(pgError('23503', 'fk violation')).status).toHaveBeenCalledWith(400);
    expect(runFilter(pgError('23514', 'check violation')).status).toHaveBeenCalledWith(400);
  });
});
