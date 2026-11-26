'use client';

import { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Mic } from 'lucide-react';
import { useVoiceSupported } from './use-voice-search';
import { cn } from '@/lib/utils';

// The sheet (and everything about listening) is fetched when the mic is tapped: 0 KB until then.
const VoiceSheet = dynamic(() => import('./VoiceSheet'), { ssr: false });

/**
 * The microphone in a search box. Not rendered at all in a browser without
 * speech recognition: a button that cannot work is worse than none.
 */
export function VoiceSearchButton({ onResult, className }: { onResult: (text: string) => void; className?: string }) {
  const supported = useVoiceSupported();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Closing without a search puts focus back on the microphone. (Not "wherever
  // focus was": Safari does not focus a button when it is clicked.)
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  const done = useCallback(
    (text: string) => {
      setOpen(false);
      onResult(text);
    },
    [onResult],
  );
  if (!supported) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search by voice"
        aria-haspopup="dialog"
        className={cn(
          'grid h-11 w-11 shrink-0 place-items-center rounded-full text-mp-text-tertiary hover:bg-mp-surface-muted hover:text-mp-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
          className,
        )}
      >
        <Mic className="h-5 w-5" aria-hidden />
      </button>
      {open ? <VoiceSheet onResult={done} onClose={close} /> : null}
    </>
  );
}
