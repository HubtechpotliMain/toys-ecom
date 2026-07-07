import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { createDatabase, productAnswers, productQuestions, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ProductQaRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listByProduct(productId: string) {
    return this.db
      .select({
        id: productQuestions.id,
        question: productQuestions.question,
        createdAt: productQuestions.createdAt,
        authorName: users.firstName,
      })
      .from(productQuestions)
      .leftJoin(users, eq(productQuestions.userId, users.id))
      .where(and(eq(productQuestions.productId, productId), eq(productQuestions.status, 'approved'), isNull(productQuestions.deletedAt)))
      .orderBy(desc(productQuestions.createdAt));
  }

  async listAnswersForQuestions(questionIds: string[]) {
    if (!questionIds.length) return new Map<string, Array<{ answer: string; isOfficial: boolean; createdAt: Date | null; authorName: string | null }>>();
    const rows = await this.db
      .select({
        questionId: productAnswers.questionId,
        answer: productAnswers.answer,
        isOfficial: productAnswers.isOfficial,
        createdAt: productAnswers.createdAt,
        authorName: users.firstName,
      })
      .from(productAnswers)
      .leftJoin(users, eq(productAnswers.userId, users.id))
      .where(inArray(productAnswers.questionId, questionIds))
      .orderBy(desc(productAnswers.createdAt));
    const map = new Map<string, Array<{ answer: string; isOfficial: boolean; createdAt: Date | null; authorName: string | null }>>();
    for (const row of rows) {
      const list = map.get(row.questionId) ?? [];
      list.push({ answer: row.answer, isOfficial: row.isOfficial, createdAt: row.createdAt, authorName: row.authorName });
      map.set(row.questionId, list);
    }
    return map;
  }

  createQuestion(d: typeof productQuestions.$inferInsert) {
    return this.db.insert(productQuestions).values(d).returning();
  }
}
