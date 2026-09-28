'use client';

import { motion, useReducedMotion } from 'framer-motion';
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
 * reached from a resolved `true`. The sweep is a ~420ms looping highlight, so a
 * slow verify keeps animating rather than finishing early and claiming an
 * outcome it does not have — and a fast one is never padded.
 *
 * One `<input>` per cell, because iOS and Android only offer "from Messages"
 * autofill on a real text input with `autocomplete="one-time-code"`. Everything
 * that looks like multi-character entry (paste, WebOTP autofill, a keyboard
 * suggestion bar) is funnelled through `applyDigits`.
 *
 * The cells are mirrored in a ref, and completion is detected in the event
 * handler rather than in an effect on the rendered value. This app builds with
 * the React Compiler (see babel-plugin-react-compiler in the Next build), and
 * an effect keyed on derived state did not re-run reliably here — verified in a
 * browser, where the cells filled but verification never started. Reading and
 * writing one ref keeps the completion check independent of how the compiler
 * chooses to memoize, and gives every keystroke the true current value rather
 * than whatever the last render closed over.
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

  /** Authoritative copy of the cells, updated synchronously with every edit. */
  const digitsRef = useRef<string[]>(empty());
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  /** The code currently being verified, so a repeat cannot submit it twice. */
  const submittedRef = useRef<string | null>(null);

  const reduceMotion = useReducedMotion();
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
        className="flex justify-center gap-2 sm:gap-2.5"
      >
        {Array.from({ length }).map((_, i) => {
          const filled = digits[i] !== '';
          return (
            <motion.div
              key={i}
              className="relative"
              // The sweep: each cell lifts in turn, left to right, on a ~420ms
              // cycle, looping for as long as the request is genuinely in flight.
              animate={
                status === 'verifying' && !reduceMotion
                  ? { y: [0, -4, 0] }
                  : status === 'success' && !reduceMotion
                    ? { scale: [1, 1.06, 1] }
                    : { y: 0, scale: 1 }
              }
              transition={
                status === 'verifying'
                  ? { duration: 0.42, repeat: Infinity, delay: i * 0.06, ease: 'easeInOut' }
                  : { duration: 0.28, delay: i * 0.03, ease: 'easeOut' }
              }
            >
              <input
                ref={(el) => { inputsRef.current[i] = el; }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                // Only the first cell advertises one-time-code: iOS fills the
                // whole code from it, and repeating the hint on every cell makes
                // some keyboards offer the suggestion six times over.
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                aria-label={`Digit ${i + 1} of ${length}`}
                value={digits[i] ?? ''}
                onChange={handleChange(i)}
                onKeyDown={handleKeyDown(i)}
                onPaste={handlePaste(i)}
                onFocus={() => setActiveIndex(i)}
                disabled={locked}
                maxLength={length}
                className={cn(
                  'h-13 w-11 rounded-xl border bg-background text-center text-xl font-semibold tabular-nums',
                  'outline-none transition-colors duration-200 sm:h-14 sm:w-12 sm:text-2xl',
                  'disabled:opacity-100 disabled:cursor-default',
                  filled ? 'border-joy-400' : 'border-input',
                  activeIndex === i && !locked && 'border-joy-600 ring-2 ring-joy-200',
                  status === 'error' && 'border-destructive',
                  status === 'success' && 'border-emerald-500 bg-emerald-50 text-emerald-700',
                )}
              />
            </motion.div>
          );
        })}
      </div>

      {/* One honest status line, announced without moving focus. */}
      <div className="min-h-5 text-center text-sm" aria-live="polite" id={describedById}>
        {status === 'verifying' && <span className="text-muted-foreground">Verifying…</span>}
        {status === 'success' && <span className="font-medium text-emerald-600">Verified</span>}
        {status !== 'verifying' && status !== 'success' && error && (
          <span className="text-destructive">{error}</span>
        )}
      </div>
    </div>
  );
}
