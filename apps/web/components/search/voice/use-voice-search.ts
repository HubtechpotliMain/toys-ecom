'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Speaking a search, with the browser's own speech recognition.
 *
 * We never record, store or upload audio: the microphone is handed to the
 * browser's recogniser, which gives back text. (In Chrome the browser itself
 * sends the audio to Google to do that; the listening sheet says so.) The
 * text then goes through the ordinary search, Hindi script included.
 *
 * Not every browser has it (Firefox does not): `supported` is false there
 * and the microphone button is not shown at all.
 */
export type VoiceLanguage = 'hi-IN' | 'en-IN';
export type VoiceStatus = 'idle' | 'listening' | 'denied' | 'unavailable' | 'no-speech';

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

export function speechRecognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** True only in the browser, after mount, when speech recognition exists. */
export function useVoiceSupported(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => setSupported(speechRecognitionCtor() !== null), []);
  return supported;
}

/** Longest a spoken search may be; anything more is cut, like typed input. */
const MAX_TRANSCRIPT = 100;

export function useVoiceSearch({ onFinal }: { onFinal: (text: string) => void }) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const recognition = useRef<Recognition | null>(null);
  const heard = useRef('');
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = useCallback(() => {
    const r = recognition.current;
    recognition.current = null;
    if (!r) return;
    r.onresult = null;
    r.onerror = null;
    r.onend = null;
    try {
      r.abort();
    } catch {
      /* already stopped */
    }
  }, []);

  const start = useCallback(
    (lang: VoiceLanguage) => {
      const Ctor = speechRecognitionCtor();
      if (!Ctor) {
        setStatus('unavailable');
        return;
      }
      stop();
      const r = new Ctor();
      r.lang = lang;
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 1;
      heard.current = '';
      setTranscript('');
      setStatus('listening');
      r.onresult = (e) => {
        let text = '';
        let final = false;
        for (let i = 0; i < e.results.length; i++) {
          text += e.results[i]![0].transcript;
          if (e.results[i]!.isFinal) final = true;
        }
        text = text.replace(/\s+/g, ' ').trim().slice(0, MAX_TRANSCRIPT);
        heard.current = text;
        setTranscript(text);
        if (final && text) {
          stop();
          setStatus('idle');
          onFinalRef.current(text);
        }
      };
      r.onerror = (e) => {
        recognition.current = null;
        setStatus(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'no-speech' : 'unavailable');
      };
      r.onend = () => {
        // Ended without a final result: use what was heard, or say nothing was.
        if (recognition.current !== r) return;
        recognition.current = null;
        if (heard.current) {
          setStatus('idle');
          onFinalRef.current(heard.current);
        } else {
          setStatus((s) => (s === 'listening' ? 'no-speech' : s));
        }
      };
      recognition.current = r;
      try {
        r.start();
      } catch {
        recognition.current = null;
        setStatus('unavailable');
      }
    },
    [stop],
  );

  // Leaving the page (or closing the sheet) lets go of the microphone.
  useEffect(() => stop, [stop]);

  return { status, transcript, start, stop };
}
