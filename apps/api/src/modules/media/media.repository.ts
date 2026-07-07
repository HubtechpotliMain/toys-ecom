import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, ilike, isNull, sql } from 'drizzle-orm';
import { createDatabase, mediaAssets } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class MediaRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  createAsset(input: typeof mediaAssets.$inferInsert) {
    return this.db.insert(mediaAssets).values(input).returning();
  }

  list(params: { q?: string; limit: number; offset: number }) {
    const conds = [isNull(mediaAssets.deletedAt)];
    if (params.q) {
      conds.push(
        sql`(${mediaAssets.filename} ILIKE ${'%' + params.q + '%'} OR ${mediaAssets.mimeType} ILIKE ${'%' + params.q + '%'})`,
      );
    }
    return this.db
      .select({
        id: mediaAssets.id,
        filename: mediaAssets.filename,
        url: mediaAssets.publicUrl,
        mimeType: mediaAssets.mimeType,
        size: mediaAssets.sizeBytes,
        createdAt: mediaAssets.createdAt,
      })
      .from(mediaAssets)
      .where(and(...conds))
      .orderBy(desc(mediaAssets.createdAt))
      .limit(params.limit)
      .offset(params.offset);
  }

  findById(id: string) {
    return this.db.select().from(mediaAssets).where(and(eq(mediaAssets.id, id), isNull(mediaAssets.deletedAt))).limit(1);
  }

  update(id: string, patch: Partial<typeof mediaAssets.$inferInsert>) {
    return this.db.update(mediaAssets).set({ ...patch, updatedAt: new Date() }).where(eq(mediaAssets.id, id)).returning();
  }

  softDelete(id: string, deletedBy?: string) {
    return this.db
      .update(mediaAssets)
      .set({ deletedAt: new Date(), deletedBy: deletedBy ?? null, updatedAt: new Date(), status: 'deleted' } as never)
      .where(eq(mediaAssets.id, id))
      .returning();
  }
}

