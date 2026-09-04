import { describe, expect, it, vi } from 'vitest';
import { SearchSyncPublisherService } from '../src/modules/search/sync/search-sync-publisher.service';

/**
 * With Meilisearch disabled nothing consumes the search sync queue (the
 * worker is not registered), so publishing must be a no-op instead of
 * persisting rows forever — production had 12k pending rows by Sept 2026.
 */
function build(enabled: boolean) {
  const repo = { enqueueSyncJob: vi.fn(async () => [{ id: 'q1' }]) };
  const queue = { addJob: vi.fn(async () => ({ id: 'j1' })) };
  const gateway = { enabled };
  const svc = new SearchSyncPublisherService(repo as never, queue as never, gateway as never);
  return { svc, repo, queue };
}

describe('SearchSyncPublisherService when search is disabled', () => {
  it('does not persist or enqueue anything', async () => {
    const { svc, repo, queue } = build(false);
    const result = await svc.publish({ entityType: 'product', entityId: 'p1', action: 'upsert' });
    expect(result).toBeNull();
    expect(repo.enqueueSyncJob).not.toHaveBeenCalled();
    expect(queue.addJob).not.toHaveBeenCalled();
  });

  it('still persists and enqueues when the engine is enabled', async () => {
    const { svc, repo, queue } = build(true);
    const result = await svc.publish({ entityType: 'product', entityId: 'p1', action: 'upsert' });
    expect(result).toEqual({ id: 'q1' });
    expect(repo.enqueueSyncJob).toHaveBeenCalledTimes(1);
    expect(queue.addJob).toHaveBeenCalledTimes(1);
  });
});
