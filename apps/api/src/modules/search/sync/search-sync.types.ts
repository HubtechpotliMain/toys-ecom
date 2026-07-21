export const SEARCH_ENTITY_TYPES = [
  'product',
  'category',
  'brand',
  'collection',
  'blog',
] as const;

export type SearchEntityType = (typeof SEARCH_ENTITY_TYPES)[number];

export type SearchSyncAction = 'upsert' | 'delete';

export interface SearchSyncEvent {
  entityType: SearchEntityType;
  entityId: string;
  action: SearchSyncAction;
  source?: string;
}

export interface SearchSyncJobPayload extends SearchSyncEvent, Record<string, unknown> {
  queueId: string;
}
