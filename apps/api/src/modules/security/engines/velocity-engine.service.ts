import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../redis/redis.module';
import { SECURITY_REDIS_PREFIX } from '../security.constants';
import { FraudEngineService } from './fraud-engine.service';

/**
 * Redis-backed velocity counters for fraud / bot protection.
 */
@Injectable()
export class VelocityEngineService {
  constructor(
    private readonly redis: RedisService,
    private readonly fraud: FraudEngineService,
  ) {}

  private key(namespace: string, id: string) {
    return `${SECURITY_REDIS_PREFIX}vel:${namespace}:${id}`;
  }

  async hit(namespace: string, id: string, windowSeconds: number) {
    const count = await this.redis.incr(this.key(namespace, id), windowSeconds);
    return { count, windowSeconds };
  }

  async get(namespace: string, id: string) {
    const raw = await this.redis.get(this.key(namespace, id));
    return Number(raw ?? 0);
  }

  async checkoutVelocity(userId: string, ip?: string) {
    const hour = await this.hit('checkout:hour', userId, 3600);
    const day = await this.hit('checkout:day', userId, 86400);
    if (ip) await this.hit('checkout:ip', ip, 3600);
    return this.fraud.evaluate({
      signalType: 'velocity_checkout',
      userId,
      ipAddress: ip,
      context: { ordersPerHour: hour.count, ordersPerDay: day.count },
    });
  }

  async couponVelocity(userId: string, couponCode: string, ip?: string) {
    const hour = await this.hit(`coupon:hour:${couponCode}`, userId, 3600);
    const accounts = await this.hit(`coupon:accounts:${couponCode}`, userId, 86400);
    return this.fraud.evaluate({
      signalType: 'coupon_abuse',
      userId,
      ipAddress: ip,
      context: {
        redemptionsPerHour: hour.count,
        distinctAccounts: accounts.count,
        couponCode,
      },
    });
  }

  async referralVelocity(userId: string, ip?: string) {
    const day = await this.hit('referral:day', userId, 86400);
    return this.fraud.evaluate({
      signalType: 'referral_abuse',
      userId,
      ipAddress: ip,
      context: { referralsPerDay: day.count },
    });
  }

  async loginVelocity(userIdOrEmail: string, ip?: string) {
    const window = await this.hit('login:fail', userIdOrEmail, 900);
    if (ip) await this.hit('login:ip', ip, 900);
    return this.fraud.evaluate({
      signalType: 'velocity_login',
      userId: userIdOrEmail.includes('@') ? undefined : userIdOrEmail,
      ipAddress: ip,
      context: { attempts: window.count },
    });
  }

  async paymentVelocity(userId: string | undefined, orderId: string, ip?: string) {
    const key = userId ?? ip ?? orderId;
    const hour = await this.hit('payment:hour', key, 3600);
    return this.fraud.evaluate({
      signalType: 'payment_fraud',
      userId,
      orderId,
      ipAddress: ip,
      context: { baseScore: hour.count >= 5 ? 55 : hour.count >= 3 ? 35 : 10, paymentsPerHour: hour.count },
    });
  }
}
