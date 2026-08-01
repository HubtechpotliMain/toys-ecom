/**
 * Search indexing pipeline stub (Phase 5).
 * Product saves MUST NOT wait on Meilisearch.
 *
 * Flow: Product event → Queue → Indexer → Meilisearch
 * Payload: SearchView projection from ProductViewAssembler
 */
export type SearchIndexEventType =
  | 'product.published'
  | 'product.updated'
  | 'product.unpublished'
  | 'product.deleted'
  | 'seo.updated'
  | 'content.updated'
  | 'attributes.updated';

export type SearchIndexEvent = {
  type: SearchIndexEventType;
  productId: string;
  occurredAt: string;
};

/** Enqueue hook — wire to BullMQ in Phase 5 */
export function buildSearchIndexEvent(type: SearchIndexEventType, productId: string): SearchIndexEvent {
  return { type, productId, occurredAt: new Date().toISOString() };
}
