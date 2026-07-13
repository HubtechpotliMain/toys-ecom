'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { TRAIN_EFFECTS_CONFIG } from '@/components/hero/HeroLayers/hero-train-effects.constants';

// ---------------------------------------------------------------------------
// Easing functions — natural physical motion
// ---------------------------------------------------------------------------

function easeOutExpo(t: number): number {
  return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

// ---------------------------------------------------------------------------
// Perlin-like smooth noise (simple smooth random walk via value noise)
// Used for steam turbulence — never identical twice.
// ---------------------------------------------------------------------------

class SmoothNoise {
  private seed: number;
  private cache = new Map<number, number>();

  constructor(seed = Math.random() * 1000) {
    this.seed = seed;
  }

  private hash(n: number): number {
    // Deterministic pseudo-random from index
    const x = Math.sin(n + this.seed) * 43758.5453;
    return x - Math.floor(x);
  }

  /** Smooth interpolated noise at position t */
  sample(t: number): number {
    const i = Math.floor(t);
    const f = t - i;
    const u = f * f * (3 - 2 * f); // smoothstep
    const a = this.hash(i);
    const b = this.hash(i + 1);
    return a + (b - a) * u;
  }
}

// ---------------------------------------------------------------------------
// Particle types
// ---------------------------------------------------------------------------

interface Particle {
  active: boolean;
  x: number;
  y: number;
  size: number;
  opacity: number;
  maxOpacity: number;
  r: number;
  g: number;
  b: number;
  blurPx: number;
  /** Duration of this particle's lifecycle in ms */
  durationMs: number;
  /** Absolute ms when this particle was born */
  birthMs: number;
  /** Drift velocity px/ms */
  vx: number;
  vy: number;
  /** Easing function index: 0=easeOutExpo, 1=easeOutCubic, 2=easeOutQuart */
  easeFn: 0 | 1 | 2;
  /** Grow factor: particle expands slightly during life */
  growFactor: number;
  /** Noise instance for turbulence */
  noise: SmoothNoise | null;
  noiseSpeed: number;
}

const EASE_FNS = [easeOutExpo, easeOutCubic, easeOutQuart] as const;

// ---------------------------------------------------------------------------
// Pool factory
// ---------------------------------------------------------------------------

function makePool(count: number): Particle[] {
  return Array.from({ length: count }, () => ({
    active: false,
    x: 0,
    y: 0,
    size: 1,
    opacity: 0,
    maxOpacity: 0.08,
    r: 180,
    g: 155,
    b: 110,
    blurPx: 0,
    durationMs: 800,
    birthMs: 0,
    vx: 0,
    vy: 0,
    easeFn: 0,
    growFactor: 1,
    noise: null,
    noiseSpeed: 0,
  }));
}

// ---------------------------------------------------------------------------
// Low-end device detection
// ---------------------------------------------------------------------------

function isLowEndDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    hardwareConcurrency?: number;
    deviceMemory?: number;
  };
  const cores = nav.hardwareConcurrency ?? 8;
  const mem = nav.deviceMemory ?? 8;
  return cores < 4 || mem < 4;
}

// ---------------------------------------------------------------------------
// Main hook
// ---------------------------------------------------------------------------

/**
 * useTrainEffects
 *
 * Drives all five environmental effects on a shared canvas.
 * Runs entirely outside React's render loop via requestAnimationFrame.
 * Zero React state writes per frame.
 */
export function useTrainEffects(
  canvasRef: RefObject<HTMLCanvasElement | null>,
): void {
  const cfg = TRAIN_EFFECTS_CONFIG;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Reduced motion — skip all effects
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // Low-end device — skip advanced particles (steam / mist), keep tiny dust
    const lowEnd = isLowEndDevice();

    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;
    const ctx = ctx2d;

    // --- Particle pools ---
    const MAX_TOTAL =
      cfg.brakeDust.particleCount +
      cfg.wheelDust.particleCount +
      cfg.brakeMist.particleCount +
      (lowEnd ? 0 : cfg.engineSteam.plumeCount);

    const pool = makePool(MAX_TOTAL);
    let rafId = 0;
    let paused = false;
    const startMs = performance.now();

    // Track which effect batches have been spawned
    let brakeDustSpawned = false;
    let wheelDustSpawned = false;
    let brakeMistSpawned = false;
    let engineSteamSpawned = false;

    // Noise instances per steam plume
    const steamNoises = Array.from(
      { length: cfg.engineSteam.plumeCount },
      () => new SmoothNoise(),
    );

    // --- Helpers ---

    function freeParticle(p: Particle) {
      p.active = false;
    }

    function acquireParticle(): Particle | null {
      for (const p of pool) {
        if (!p.active) return p;
      }
      return null;
    }

    function lerp(a: number, b: number, t: number) {
      return a + (b - a) * t;
    }

    function randBetween(min: number, max: number) {
      return min + Math.random() * (max - min);
    }

    // --- Canvas size management ---
    function syncSize() {
      const parent = canvas!.parentElement;
      if (!parent) return;
      const { width, height } = parent.getBoundingClientRect();
      if (canvas!.width !== Math.round(width) || canvas!.height !== Math.round(height)) {
        canvas!.width = Math.round(width);
        canvas!.height = Math.round(height);
      }
    }

    // --- Spawn helpers ---

    /**
     * Spawn a batch of particles anchored to a horizontal zone.
     * anchorX/Y are 0-1 fractions of canvas width/height.
     */
    function spawnDustBatch(
      count: number,
      anchorX: number,
      anchorY: number,
      spreadX: number,
      spreadY: number,
      cfg_: {
        maxOpacity: number;
        minSizePx: number;
        maxSizePx: number;
        color: [number, number, number];
        blurPx: number;
        durationMsMin: number;
        durationMsMax: number;
      },
      nowMs: number,
    ) {
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        if (!p) break;
        const cx = anchorX * canvas!.width;
        const cy = anchorY * canvas!.height;
        p.active = true;
        p.x = cx + randBetween(-spreadX / 2, spreadX / 2);
        p.y = cy + randBetween(-spreadY / 2, spreadY / 2);
        p.size = randBetween(cfg_.minSizePx, cfg_.maxSizePx);
        p.maxOpacity = cfg_.maxOpacity * randBetween(0.4, 1.0);
        p.r = cfg_.color[0];
        p.g = cfg_.color[1];
        p.b = cfg_.color[2];
        p.blurPx = cfg_.blurPx;
        p.durationMs = randBetween(cfg_.durationMsMin, cfg_.durationMsMax);
        p.birthMs = nowMs;
        // Tiny random scatter velocity
        p.vx = randBetween(-0.012, 0.012);
        p.vy = randBetween(-0.02, 0.005);
        p.easeFn = Math.floor(Math.random() * 3) as 0 | 1 | 2;
        p.growFactor = randBetween(1.0, 1.6);
        p.noise = null;
        p.noiseSpeed = 0;
      }
    }

    function spawnMistBatch(nowMs: number) {
      const c = cfg.brakeMist;
      // Mist appears near rear wheels — right side of canvas, near bottom
      const anchorX = 0.82;
      const anchorY = 0.78;

      for (let i = 0; i < c.particleCount; i++) {
        const p = acquireParticle();
        if (!p) break;
        const cx = anchorX * canvas!.width;
        const cy = anchorY * canvas!.height;
        p.active = true;
        p.x = cx + randBetween(-c.spreadXPx / 2, c.spreadXPx / 2);
        p.y = cy + randBetween(-c.spreadYPx / 2, c.spreadYPx / 2);
        p.size = randBetween(c.minSizePx, c.maxSizePx);
        p.maxOpacity = c.maxOpacity * randBetween(0.5, 1.0);
        p.r = c.color[0];
        p.g = c.color[1];
        p.b = c.color[2];
        p.blurPx = c.blurPx;
        p.durationMs = c.durationMs * randBetween(0.7, 1.0);
        p.birthMs = nowMs + i * 80; // stagger
        p.vx = randBetween(-c.driftXRangePx, c.driftXRangePx) / c.durationMs;
        p.vy = c.driftYPx / c.durationMs;
        p.easeFn = 1; // easeOutCubic
        p.growFactor = randBetween(1.4, 2.2);
        p.noise = null;
        p.noiseSpeed = 0;
      }
    }

    function spawnSteamBatch(nowMs: number) {
      const c = cfg.engineSteam;
      // Steam originates from engine underside — center-left of canvas
      const anchorX = 0.18;
      const anchorY = 0.88;

      for (let i = 0; i < c.plumeCount; i++) {
        const p = acquireParticle();
        if (!p) break;
        const cx = anchorX * canvas!.width;
        const cy = anchorY * canvas!.height;
        p.active = true;
        p.x = cx + randBetween(-c.spreadXPx / 2, c.spreadXPx / 2);
        p.y = cy + randBetween(-c.spreadYPx / 2, c.spreadYPx / 2);
        p.size = randBetween(c.minSizePx, c.maxSizePx);
        p.maxOpacity = c.maxOpacity * randBetween(0.5, 1.0);
        p.r = c.color[0];
        p.g = c.color[1];
        p.b = c.color[2];
        p.blurPx = c.blurPx;
        p.durationMs = c.durationMs * randBetween(0.8, 1.0);
        p.birthMs = nowMs + i * 150; // stagger plumes
        p.vx = randBetween(-0.005, 0.005);
        p.vy = c.driftYPx / c.durationMs;
        p.easeFn = 2; // easeOutQuart
        p.growFactor = randBetween(1.6, 2.8);
        p.noise = steamNoises[i] ?? null;
        p.noiseSpeed = randBetween(0.0008, 0.0015);
        p.noise = new SmoothNoise(i * 137.5 + Math.random() * 100);
      }
    }

    // --- Render loop ---
    function tick(timestamp: number) {
      if (paused) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      syncSize();
      const w = canvas!.width;
      const h = canvas!.height;
      const elapsed = timestamp - startMs;

      ctx.clearRect(0, 0, w, h); // ctx is non-null (narrowed above)

      // --- Spawn effects at the right times ---

      if (!brakeDustSpawned && elapsed >= cfg.brakeDust.startMs) {
        brakeDustSpawned = true;
        spawnDustBatch(
          cfg.brakeDust.particleCount,
          0.78, 0.82,                      // anchor: rear wheel area
          cfg.brakeDust.spreadXPx,
          cfg.brakeDust.spreadYPx,
          cfg.brakeDust,
          timestamp,
        );
      }

      if (!wheelDustSpawned && elapsed >= cfg.wheelDust.startMs) {
        wheelDustSpawned = true;
        spawnDustBatch(
          cfg.wheelDust.particleCount,
          0.75, 0.88,                      // anchor: wheel-rail contact
          cfg.wheelDust.spreadXPx,
          cfg.wheelDust.spreadYPx,
          cfg.wheelDust,
          timestamp,
        );
      }

      if (!brakeMistSpawned && elapsed >= cfg.brakeMist.startMs) {
        brakeMistSpawned = true;
        spawnMistBatch(timestamp);
      }

      if (!lowEnd && !engineSteamSpawned && elapsed >= cfg.engineSteam.startMs) {
        engineSteamSpawned = true;
        spawnSteamBatch(timestamp);
      }

      // --- Draw all active particles ---
      for (const p of pool) {
        if (!p.active) continue;

        const age = timestamp - p.birthMs;
        if (age < 0) continue; // staggered spawn not ready yet

        if (age >= p.durationMs) {
          freeParticle(p);
          continue;
        }

        const tRaw = age / p.durationMs;

        // Opacity: fade-in 20%, peak 20-60%, fade-out 60-100%
        let opacity = 0;
        if (tRaw < 0.2) {
          opacity = p.maxOpacity * (tRaw / 0.2);
        } else if (tRaw < 0.6) {
          opacity = p.maxOpacity;
        } else {
          const tOut = (tRaw - 0.6) / 0.4;
          opacity = p.maxOpacity * (1 - EASE_FNS[p.easeFn](tOut));
        }

        // Position: move based on velocity + noise turbulence
        const noiseT = age * p.noiseSpeed;
        const turbX = p.noise ? (p.noise.sample(noiseT) - 0.5) * 2 * TRAIN_EFFECTS_CONFIG.engineSteam.turbulenceRangePx : 0;

        const tMotion = EASE_FNS[p.easeFn](tRaw);
        const px = p.x + lerp(0, p.vx * p.durationMs + turbX, tMotion);
        const py = p.y + lerp(0, p.vy * p.durationMs, tMotion);
        const ps = p.size * lerp(1, p.growFactor, easeOutCubic(tRaw));

        // Draw
        ctx.save();
        if (p.blurPx > 0) {
          ctx.filter = `blur(${p.blurPx}px)`;
        }
        const grad = ctx.createRadialGradient(px, py, 0, px, py, ps);
        grad.addColorStop(0, `rgba(${p.r},${p.g},${p.b},${opacity})`);
        grad.addColorStop(1, `rgba(${p.r},${p.g},${p.b},0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, ps, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    }

    // --- Visibility pause ---
    function onVisibilityChange() {
      paused = document.hidden;
    }
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      // Clear all particles
      for (const p of pool) p.active = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [canvasRef]); // eslint-disable-line react-hooks/exhaustive-deps
}
