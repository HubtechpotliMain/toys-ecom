import { Injectable } from '@nestjs/common';
import { GiftFinderService } from '../../ai/customer/gift-finder.service';
import { CxRepository } from '../cx.repository';
import { CxEventPublisher } from '../events/cx-event.publisher';

export interface GiftFinderAnswers {
  age?: string;
  gender?: string;
  budget?: string;
  occasion?: string;
  interests?: string;
  learningGoals?: string;
  notes?: string;
}

@Injectable()
export class GiftFinderGatewayService {
  constructor(
    private readonly giftFinder: GiftFinderService,
    private readonly repo: CxRepository,
    private readonly events: CxEventPublisher,
  ) {}

  async recommend(answers: GiftFinderAnswers, opts: { userId?: string; guestId?: string } = {}) {
    const interests = [answers.interests, answers.learningGoals, answers.gender]
      .filter(Boolean)
      .join(', ');

    const result = await this.giftFinder.recommend(
      {
        age: answers.age,
        occasion: answers.occasion,
        budget: answers.budget,
        interests,
        notes: answers.notes,
      },
      opts.userId,
    );

    await this.repo.insertGiftSession({
      userId: opts.userId ?? null,
      guestId: opts.guestId ?? null,
      answers: answers as Record<string, unknown>,
      resultCount: result.total ?? result.products?.length ?? 0,
      correlationId: result.correlationId,
    });

    this.events.emit({
      eventType: 'gift_finder.used',
      userId: opts.userId,
      guestId: opts.guestId,
      payload: { answers, resultCount: result.total },
    });

    return result;
  }
}
