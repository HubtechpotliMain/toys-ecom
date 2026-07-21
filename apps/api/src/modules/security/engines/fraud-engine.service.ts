import { Injectable } from '@nestjs/common';
import { SecurityRepository } from '../security.repository';
import { PermissionPolicyService } from './permission-policy.service';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import {
  FRAUD_SIGNAL_TYPES,
  RISK_THRESHOLDS,
  type FraudSignalType,
} from '../security.constants';

export interface FraudCheckInput {
  signalType: FraudSignalType | string;
  userId?: string;
  orderId?: string;
  ipAddress?: string;
  context?: Record<string, unknown>;
}

@Injectable()
export class FraudEngineService {
  constructor(
    private readonly repo: SecurityRepository,
    private readonly policies: PermissionPolicyService,
    private readonly audit: SecurityAuditGatewayService,
  ) {}

  listSignalTypes() {
    return FRAUD_SIGNAL_TYPES;
  }

  /**
   * Policy-driven risk scoring. Business modules call this instead of hardcoding rules.
   */
  async evaluate(input: FraudCheckInput) {
    let riskScore = 0;
    const reasons: string[] = [];

    if (input.signalType === 'velocity_login' || input.signalType === 'suspicious_login') {
      const policy = await this.policies.getPolicyConfig('login-velocity', {
        maxAttempts: 5,
        windowSeconds: 900,
      });
      const attempts = Number(input.context?.attempts ?? 0);
      if (attempts >= policy.maxAttempts) {
        riskScore += 40;
        reasons.push(`login_attempts>=${policy.maxAttempts}`);
      } else if (attempts >= Math.ceil(policy.maxAttempts * 0.6)) {
        riskScore += 20;
        reasons.push('elevated_login_attempts');
      }
    }

    if (input.signalType === 'coupon_abuse') {
      const policy = await this.policies.getPolicyConfig('coupon-abuse', {
        maxRedemptionsPerHour: 10,
        maxDistinctAccounts: 5,
      });
      const redemptions = Number(input.context?.redemptionsPerHour ?? 0);
      const accounts = Number(input.context?.distinctAccounts ?? 0);
      if (redemptions >= policy.maxRedemptionsPerHour) {
        riskScore += 35;
        reasons.push('coupon_velocity');
      }
      if (accounts >= policy.maxDistinctAccounts) {
        riskScore += 30;
        reasons.push('coupon_multi_account');
      }
    }

    if (input.signalType === 'velocity_checkout' || input.signalType === 'fake_order') {
      const policy = await this.policies.getPolicyConfig('checkout-velocity', {
        maxOrdersPerHour: 8,
        maxOrdersPerDay: 20,
      });
      const perHour = Number(input.context?.ordersPerHour ?? 0);
      const perDay = Number(input.context?.ordersPerDay ?? 0);
      if (perHour >= policy.maxOrdersPerHour) {
        riskScore += 40;
        reasons.push('checkout_velocity_hour');
      }
      if (perDay >= policy.maxOrdersPerDay) {
        riskScore += 35;
        reasons.push('checkout_velocity_day');
      }
    }

    if (input.signalType === 'referral_abuse') {
      const referrals = Number(input.context?.referralsPerDay ?? 0);
      if (referrals >= 10) {
        riskScore += 45;
        reasons.push('referral_burst');
      }
    }

    if (input.signalType === 'multiple_accounts') {
      const accountsOnIp = Number(input.context?.accountsOnIp ?? 0);
      if (accountsOnIp >= 5) {
        riskScore += 50;
        reasons.push('multi_account_ip');
      }
    }

    if (input.signalType === 'payment_fraud') {
      riskScore += Number(input.context?.baseScore ?? 40);
      reasons.push('payment_signal');
    }

    // IP reputation boost
    if (input.ipAddress) {
      const [rep] = await this.repo.getIpReputation(input.ipAddress);
      if (rep) {
        riskScore += Math.min(30, Math.floor(rep.score / 3));
        if (rep.blocked) {
          riskScore = Math.max(riskScore, RISK_THRESHOLDS.block);
          reasons.push('ip_blocked');
        }
      }
    }

    riskScore = Math.min(100, riskScore);
    const level =
      riskScore >= RISK_THRESHOLDS.block
        ? 'block'
        : riskScore >= RISK_THRESHOLDS.high
          ? 'high'
          : riskScore >= RISK_THRESHOLDS.medium
            ? 'medium'
            : riskScore >= RISK_THRESHOLDS.low
              ? 'low'
              : 'none';

    let signal = null;
    if (riskScore >= RISK_THRESHOLDS.low) {
      [signal] = await this.repo.insertFraudSignal({
        signalType: input.signalType,
        riskScore,
        userId: input.userId,
        orderId: input.orderId,
        ipAddress: input.ipAddress,
        details: { reasons, context: input.context ?? {}, level },
      });
      await this.audit.record({
        eventType: 'fraud_signal',
        severity: level === 'block' || level === 'high' ? 'high' : 'medium',
        actorType: input.userId ? 'customer' : 'system',
        actorId: input.userId,
        targetType: 'fraud',
        targetId: signal?.id,
        ipAddress: input.ipAddress,
        payload: { signalType: input.signalType, riskScore, reasons },
      });
      if (input.ipAddress && riskScore >= RISK_THRESHOLDS.medium) {
        await this.repo.upsertIpReputation(input.ipAddress, Math.ceil(riskScore / 10), input.signalType);
      }
    }

    return {
      riskScore,
      level,
      reasons,
      allow: riskScore < RISK_THRESHOLDS.block,
      signalId: signal?.id ?? null,
    };
  }

  list(status?: string) {
    return this.repo.listFraudSignals({ status, limit: 100 });
  }

  resolve(id: string, adminId: string) {
    return this.repo.resolveFraudSignal(id, adminId);
  }
}
