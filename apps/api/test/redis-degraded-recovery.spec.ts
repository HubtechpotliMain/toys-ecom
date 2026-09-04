import { describe, expect, it } from 'vitest';
import { RedisCircuitBreaker } from '../src/redis/redis-circuit-breaker';

/**
 * Degraded mode used to be a one-way door.
 *
 * Two independent latches, each of which needed a process restart to clear, and
 * neither of which anything would notice: the Railway healthcheck hits
 * `/v1/health/live`, which stays green while the service serves cache from a
 * per-process Map, drops every background job, and lets rate limiting fail
 * open. A Redis that was briefly unreachable during a deploy was enough.
 *
 * Latch one lived in the circuit breaker and is covered here. Latch two — the
 * backend chosen once in a boot-time factory — is covered by the recovery probe
 * on RedisService, which needs a live socket and so is verified against a real
 * Redis rather than in this file.
 */

function quotaError() {
  return new Error('ERR max requests limit exceeded');
}

function connectionError() {
  return new Error('connect ECONNREFUSED 127.0.0.1:6379');
}

describe('RedisCircuitBreaker quota handling', () => {
  it('marks the quota exceeded so callers stop hammering a dead backend', () => {
    const circuit = new RedisCircuitBreaker();
    circuit.recordFailure(quotaError());
    expect(circuit.getQuotaExceeded()).toBe(true);
  });

  it('clears the quota flag once a real command succeeds', () => {
    // A quota is a rolling window. It used to be permanent for the process:
    // the circuit closed, Redis I/O resumed, and addJob still returned null
    // forever because isDegraded stayed true.
    const circuit = new RedisCircuitBreaker();
    circuit.recordFailure(quotaError());
    circuit.recordSuccess('get');
    expect(circuit.getQuotaExceeded()).toBe(false);
  });

  it('does not let a successful ping clear the quota flag', () => {
    // The exact hole the boot probe exists to close: Upstash answers PING while
    // rejecting every GET/SET, so a ping proves nothing about the quota.
    const circuit = new RedisCircuitBreaker();
    circuit.recordFailure(quotaError());
    circuit.recordSuccess('ping');
    expect(circuit.getQuotaExceeded()).toBe(true);
  });

  it('still closes the circuit on a successful ping', () => {
    // Connectivity and quota are different facts. A ping proves the first.
    const circuit = new RedisCircuitBreaker();
    for (let i = 0; i < 5; i++) circuit.recordFailure(connectionError());
    expect(circuit.isOpen()).toBe(true);

    // Wait out the cooldown to reach half-open, then probe.
    const later = Date.now() + 61_000;
    const realNow = Date.now;
    Date.now = () => later;
    try {
      expect(circuit.tryAcquireHalfOpenProbe()).toBe(true);
      circuit.recordSuccess('ping');
      expect(circuit.isOpen()).toBe(false);
      expect(circuit.getStatus()).toBe('closed');
    } finally {
      Date.now = realNow;
    }
  });

  it('reset clears every latch, for a swap to a different backend', () => {
    // Failures recorded against an unreachable backend say nothing about the
    // new client the recovery probe just connected.
    const circuit = new RedisCircuitBreaker();
    circuit.recordFailure(quotaError());
    for (let i = 0; i < 5; i++) circuit.recordFailure(connectionError());
    expect(circuit.isOpen()).toBe(true);

    circuit.reset();

    expect(circuit.isOpen()).toBe(false);
    expect(circuit.getQuotaExceeded()).toBe(false);
    expect(circuit.getStatus()).toBe('closed');
    expect(circuit.tryAcquireHalfOpenProbe()).toBe(true);
  });

  it('re-opens on a fresh failure after a reset', () => {
    const circuit = new RedisCircuitBreaker();
    circuit.reset();
    for (let i = 0; i < 5; i++) circuit.recordFailure(connectionError());
    expect(circuit.isOpen()).toBe(true);
  });
});
