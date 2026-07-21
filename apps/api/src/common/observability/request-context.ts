import { AsyncLocalStorage } from 'async_hooks';
import { randomUUID } from 'crypto';

export interface RequestContextStore {
  requestId: string;
  method?: string;
  path?: string;
  userId?: string;
  startedAt: number;
}

export const requestContext = new AsyncLocalStorage<RequestContextStore>();

export function getRequestId(): string | undefined {
  return requestContext.getStore()?.requestId;
}

export function createRequestId(): string {
  return randomUUID();
}
