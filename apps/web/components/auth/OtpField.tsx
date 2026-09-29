'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export type OtpStatus = 'idle' | 'verifying' | 'success' | 'error';

interface OtpFieldProps {
  length?: number;
  /**
   * Fired once the field holds a complete code. Resolve `true` when the backend
   * confirmed it. The component shows its success state only on `true`, and
   * returns to an editable error state on `false` — it never animates ahead of
   * the real result.
   */
  onComplete: (code: string) => Promise<boolean>;
  /** Server-side message for the current attempt; also announced to screen readers. */
  error?: string | null;
  /** Bump to clear the cells and let the shopper start again (resend, new number). */
  resetSignal?: number;
  disabled?: boolean;
  label?: string;
}

/**
 * Six-cell OTP entry.
 *
 * Status is driven by the network call, not by a timer: `verifying` starts when
 * the request starts and ends when it settles, and `success` is only ever
 * reached from a resolved `true`. The sweep loops for as long as the request is
 * genuinely in flight, so a slow verify keeps animating rather than finishing
 * early and claiming an outcome it does not have — and a fast one is never
 * padded.
 *
 * Layout is a six-column grid of full-width cells inside a capped, centred
 * track, so it fits any phone by construction. The first version used fixed
 * `w-11` cells, which came to 304px of content and overflowed a 360px screen
 * inside a padded card, and `h-13`, which is not a real Tailwind class — with
 * no spacing scale entry for 13 the cells had no height at all below `sm:`.
 *
 * Animation is CSS keyframes (see packages/config/tailwind), not framer-motion.
 * That is this repo's existing convention for micro-interactions, for the
 * reason recorded next to the other keyframes: framer is ~34 KB gzip, and six
 * cells each running an infinite JS-driven loop is precisely the case where it
 * costs the most. These are transform/opacity only, so they composite off the
 * main thread and typing stays responsive on a low-end phone.
 *
 * One `<input>` per cell, because iOS and Android only offer "from Messages"
 * autofill on a real text input with `autocomplete="one-time-code"`. Everything
 * that looks like multi-character entry (paste, WebOTP autofill, a keyboard
 * suggestion bar) is funnelled through `applyDigits`.
 *
 * The cells are mirrored in a ref and completion is detected in the event
 * handler rather than in an effect on derived state: this app builds with the
 * React Compiler, which is entitled to assume state updaters are pure.
 */
export function OtpField({
  length = 6,
  onComplete,
  error,
  resetSignal = 0,
  disabled = false,
  label = 'Verification code',
}: OtpFieldProps) {
  const empty = useCallback(() => Array<string>(length).fill(''), [length]);

  const [digits, setDigits] = useState<string[]>(empty);
  const [status, setStatus] = useState<OtpStatus>('idle');
  const [activeIndex, setActiveIndex] = useState(0);
  /** Index of the cell that just received a digit, for the one-shot pop. */
  const [poppedIndex, setPoppedIndex] = useState<number | null>(null);

  /** Authoritative copy of the cells, updated synchronously with every edit. */
  const digitsRef = useRef<string[]>(empty());
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  /** The code currently being verified, so a repeat cannot submit it twice. */
  const submittedRef = useRef<string | null>(null);

  const describedById = useId();
  const locked = disabled || status === 'verifying' || status === 'success';

  const focusCell = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(index, length - 1));
    setActiveIndex(clamped);
    const el = inputsRef.current[clamped];
    el?.focus();
    el?.select();
  }, [length]);

  const reset = useCallback(() => {
    digitsRef.current = empty();
    setDigits(empty());
    setStatus('idle');
    setPoppedIndex(null);
    submittedRef.current = null;
    focusCell(0);
  }, [empty, focusCell]);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  // Parent asked for a fresh attempt.
  useEffect(() => {
    if (resetSignal === 0) return;
    reset();
  }, [resetSignal, reset]);

  // A new server-side error means this attempt failed; show it and unlock.
  useEffect(() => {
    if (error) setStatus('error');
  }, [error]);

  const submit = useCallback(async (value: string) => {
    if (submittedRef.current === value) return;
    submittedRef.current = value;
    setStatus('verifying');

    let ok = false;
    try {
      ok = await onComplete(value);
    } catch {
      ok = false;
    }

    if (ok) {
      setStatus('success');
      return;
    }
    // Failed: clear the cells and hand the field back. The parent's `error`
    // prop carries the reason.
    submittedRef.current = null;
    digitsRef.current = empty();
    setDigits(empty());
    setStatus('error');
    setPoppedIndex(null);
    focusCell(0);
  }, [onComplete, empty, focusCell]);

  /**
   * Writes `raw`'s digits into the cells starting at `start`, then either moves
   * the caret on or — once all cells are filled — starts verification.
   */
  const applyDigits = useCallback((raw: string, start: number) => {
    const chars = raw.replace(/\D/g, '').split('');
    if (chars.length === 0) return;

    const next = [...digitsRef.current];
    let cursor = start;
    for (const ch of chars) {
      if (cursor >= length) break;
      next[cursor] = ch;
      cursor++;
    }
    digitsRef.current = next;
    setDigits(next);
    setPoppedIndex(cursor - 1);

    if (next.every((d) => d !== '')) {
      void submit(next.join(''));
    } else {
      focusCell(cursor);
    }
  }, [length, submit, focusCell]);

  const handleChange = (index: number) => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (locked) return;
    if (status === 'error') setStatus('idle');
    applyDigits(e.target.value, index);
  };

  const handleKeyDown = (index: number) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (locked) return;

    if (e.key === 'Backspace') {
      e.preventDefault();
      // Delete in this cell if it holds a digit, otherwise step back and clear
      // the previous one — what people expect from an OTP field.
      const target = digitsRef.current[index] ? index : Math.max(0, index - 1);
      const next = [...digitsRef.current];
      next[target] = '';
      digitsRef.current = next;
      setDigits(next);
      setPoppedIndex(null);
      if (status === 'error') setStatus('idle');
      focusCell(target);
      return;
    }

    if (e.key === 'ArrowLeft') { e.preventDefault(); focusCell(index - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focusCell(index + 1); }
    else if (e.key === 'Home') { e.preventDefault(); focusCell(0); }
    else if (e.key === 'End') { e.preventDefault(); focusCell(length - 1); }
  };

  const handlePaste = (index: number) => (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (locked) return;
    e.preventDefault();
    if (status === 'error') setStatus('idle');
    applyDigits(e.clipboardData.getData('text'), index);
  };

  return (
    <div className="space-y-3">
      <div
        role="group"
        aria-label={label}
        aria-describedby={error ? describedById : undefined}
        // A capped, centred track of equal columns: the cells divide whatever
        // width is available, so this cannot overflow a narrow phone, and it
        // still looks deliberate on a wide card.
        className={cn(
          'relative mx-auto grid w-full max-w-[19rem] grid-cols-6 gap-1.5 sm:max-w-[21rem] sm:gap-2.5',
          status === 'error' && 'motion-safe:animate-otp-shake',
        )}
      >
        {/* Sheen travelling under the cells while the request is in flight.
            Purely decorative and pointer-transparent. */}
        {status === 'verifying' && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
            <div className="motion-safe:animate-otp-shimmer h-full w-1/3 bg-gradient-to-r from-transparent via-joy-200/50 to-transparent" />
          </div>
        )}

        {Array.from({ length }).map((_, i) => {
          const filled = digits[i] !== '';
          const isActive = activeIndex === i && !locked;
          // Exactly one class per CSS property, chosen by precedence.
          // `cn` in this repo is a plain join with no tailwind-merge, so two
          // conflicting utilities would both land and source order would pick
          // the winner — which is how the success state kept an orange border
          // from `border-joy-400` instead of turning green.
          const stateClass =
            status === 'success'
              ? 'border-emerald-500 bg-emerald-50 text-emerald-700 motion-safe:animate-otp-success'
              : status === 'error'
                ? isActive
                  // Still show where the caret landed, so a rejected code reads
                  // as "start again here" rather than a dead red row.
                  ? 'border-destructive bg-background text-destructive shadow-[0_0_0_3px_hsl(var(--destructive)/0.18)]'
                  : 'border-destructive bg-background text-destructive'
                : status === 'verifying'
                  ? 'border-joy-400 bg-background text-foreground motion-safe:animate-otp-sweep'
                  : isActive
                    ? 'border-joy-600 bg-background text-foreground shadow-[0_0_0_3px_hsl(var(--ring)/0.18)]'
                    : poppedIndex === i
                      ? 'border-joy-400 bg-background text-foreground motion-safe:animate-otp-pop'
                      : filled
                        ? 'border-joy-400 bg-background text-foreground'
                        : 'border-input bg-background text-foreground';
          return (
            <input
              key={i}
              ref={(el) => { inputsRef.current[i] = el; }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              // Only the first cell advertises one-time-code: iOS fills the
              // whole code from it, and repeating the hint on every cell makes
              // some keyboards offer the suggestion six times over.
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              aria-label={`Digit ${i + 1} of ${length}`}
              // Which cell the field considers current. Styling reads it via
              // the chain below; tests read it because jsdom does not model
              // document.activeElement faithfully for these inputs.
              data-active={isActive || undefined}
              value={digits[i] ?? ''}
              onChange={handleChange(i)}
              onKeyDown={handleKeyDown(i)}
              onPaste={handlePaste(i)}
              onFocus={() => setActiveIndex(i)}
              disabled={locked}
              maxLength={length}
              // Staggering the delay by index is what turns six identical
              // animations into one highlight travelling left to right.
              style={status === 'verifying' ? { animationDelay: `${i * 90}ms` } : undefined}
              className={cn(
                'h-12 w-full min-w-0 rounded-xl border text-center text-xl font-semibold tabular-nums sm:h-14 sm:text-2xl',
                'caret-joy-600 outline-none',
                'transition-[border-color,box-shadow,background-color,color] duration-200 ease-out',
                // Keep the filled look while locked; the browser's default
                // disabled styling would read as "broken" mid-verify.
                'disabled:cursor-default disabled:opacity-100',
                stateClass,
              )}
            />
          );
        })}
      </div>

      {/* One honest status line, announced without moving focus. Reserved
          height so the row never shifts as the state changes. */}
      <div className="flex min-h-5 items-center justify-center text-sm" aria-live="polite" id={describedById}>
        {status === 'verifying' && (
          <span className="flex items-center gap-2 text-muted-foreground">
            <span
              aria-hidden
              className="h-3.5 w-3.5 rounded-full border-2 border-joy-600 border-t-transparent motion-safe:animate-spin"
            />
            Verifying…
          </span>
        )}
        {status === 'success' && (
          <span className="flex items-center gap-1.5 font-medium text-emerald-600">
            <svg aria-hidden viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M16.7 5.3a1 1 0 0 1 0 1.4l-7.5 7.5a1 1 0 0 1-1.4 0L3.3 9.7a1 1 0 0 1 1.4-1.4l3.8 3.8 6.8-6.8a1 1 0 0 1 1.4 0Z"
                clipRule="evenodd"
              />
            </svg>
            Verified
          </span>
        )}
        {status !== 'verifying' && status !== 'success' && error && (
          <span className="text-destructive">{error}</span>
        )}
      </div>
    </div>
  );
}
