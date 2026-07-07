import type { createDatabase } from '../index';

export type SeedDb = ReturnType<typeof createDatabase>['db'];
export type SeedClient = ReturnType<typeof createDatabase>['client'];

export type SeedContext = {
  db: SeedDb;
};
