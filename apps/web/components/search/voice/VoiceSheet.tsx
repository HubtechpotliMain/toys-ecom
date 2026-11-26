'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Mic, X } from 'lucide-react';
import { useVoiceSearch, type VoiceLanguage } from './use-voice-search';
import { cn } from '@/lib/utils';

const LANGUAGES: Array<{ code: VoiceLanguage; label: string }> = [
  { code: 'hi-IN', label: 'हिन्दी' },
  { code: 'en-IN', label: 'English' },
];

const MESSAGES = {
  listening: 'Boliye, kya dhoondh rahe hain?',
  'no-speech': 'Kuch sunai nahi diya. Tap the mic and try again.',
  denied: 'The microphone is blocked for this site. Allow it in your browser settings, or type your search.',
  unavailable: 'Voice search is not working right now. Please type your search.',
  idle: 'Tap the mic and speak.',
} as const;

/**
 * The listening sheet: what is being heard, live, and a plain statement of
 * where the audio goes. Loaded only when the mic button is tapped.
 */
export default function VoiceSheet({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const [language, setLanguage] = useState<VoiceLanguage>('hi-IN');
  const { status, transcript, start, stop } = useVoiceSearch({ onFinal: onResult });
  const titleId = useId();
  const closeButton = useRef<HTMLButtonElement>(null);

  // Start listening as soon as the sheet opens; hand the microphone back when it closes.
  useEffect(() => {
    closeButton.current?.focus();
    start('hi-IN');
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const listening = status === 'listening';
  const choose = (code: VoiceLanguage) => {
    setLanguage(code);
    start(code);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-t-2xl bg-mp-surface-base p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-lg sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="font-display text-lg font-bold text-surface-ink">
            Search by voice
          </h2>
          <button
            ref={closeButton}
            type="button"
            onClick={onClose}
            aria-label="Close voice search"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-mp-text-tertiary hover:bg-mp-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>

        <div className="mt-2 flex flex-col items-center gap-4 py-4 text-center">
          <button
            type="button"
            onClick={() => (listening ? stop() : start(language))}
            aria-label={listening ? 'Stop listening' : 'Start listening'}
            aria-pressed={listening}
            className={cn(
              'grid h-20 w-20 place-items-center rounded-full text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
              listening ? 'bg-joy-700 motion-safe:animate-pulse' : 'bg-joy-600 hover:bg-joy-700',
            )}
          >
            <Mic className="h-8 w-8" aria-hidden />
          </button>
          {/* What was heard so far, and what is happening, announced as it changes. */}
          <p role="status" aria-live="polite" className="min-h-[3rem] max-w-full break-words text-base text-surface-ink">
            {transcript ? <span className="font-semibold">{transcript}</span> : MESSAGES[status]}
          </p>
        </div>

        <div role="group" aria-label="Language" className="flex justify-center gap-2">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => choose(l.code)}
              aria-pressed={language === l.code}
              lang={l.code === 'hi-IN' ? 'hi' : 'en'}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
                language === l.code ? 'border-joy-700 bg-joy-50 text-joy-800' : 'border-mp-border hover:bg-mp-surface-muted',
              )}
            >
              {l.label}
            </button>
          ))}
        </div>

        <p className="mt-4 text-center text-xs text-mp-text-tertiary">
          Your browser turns your speech into text; in Chrome the audio goes to Google for that. Khilona Junction does not record or store it.
        </p>
      </div>
    </div>
  );
}
