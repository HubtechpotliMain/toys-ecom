// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The sheet is fetched on demand in the app; here it is loaded straight away.
vi.mock('next/dynamic', async () => {
  const sheet = await import('./VoiceSheet');
  return { default: () => sheet.default };
});

import { VoiceSearchButton } from './VoiceSearchButton';

/** A stand-in for the browser's recogniser: records how it was used and lets the test speak. */
class FakeRecognition {
  static instances: FakeRecognition[] = [];
  lang = '';
  interimResults = false;
  continuous = true;
  maxAlternatives = 0;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  aborted = false;
  constructor() {
    FakeRecognition.instances.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {}
  abort() {
    this.aborted = true;
  }
  say(text: string, isFinal: boolean) {
    this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text } }] });
  }
}
const current = () => FakeRecognition.instances.at(-1)!;

let container: HTMLDivElement;
let root: Root;
const onResult = vi.fn();
const mount = () => act(async () => root.render(<VoiceSearchButton onResult={onResult} />));
const mic = () => container.querySelector<HTMLButtonElement>('button[aria-label="Search by voice"]');
const open = async () => {
  await mount();
  await act(async () => mic()!.click());
};
const status = () => document.querySelector('[role="dialog"] [role="status"]')!.textContent;

beforeEach(() => {
  FakeRecognition.instances = [];
  onResult.mockReset();
  (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = FakeRecognition;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
  delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
});

describe('the microphone in the search box', () => {
  it('is not there at all in a browser that cannot listen', async () => {
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition;
    await mount();
    expect(mic()).toBeNull();
    expect(container.innerHTML).toBe('');
  });

  it('is there when the browser can listen, and asks for nothing until it is tapped', async () => {
    await mount();
    expect(mic()).not.toBeNull();
    expect(mic()!.className).toMatch(/h-11/);
    // No recogniser is created, so no microphone prompt, before a tap.
    expect(FakeRecognition.instances).toHaveLength(0);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('listens in Hindi first, for one phrase, showing words as they are heard', async () => {
    await open();
    const r = current();
    expect(r.started).toBe(true);
    expect(r.lang).toBe('hi-IN');
    expect(r.interimResults).toBe(true);
    expect(r.continuous).toBe(false);
    expect(status()).toBe('Boliye, kya dhoondh rahe hain?');
    await act(async () => r.say('लाल गाड़ी', false));
    expect(status()).toBe('लाल गाड़ी');
    expect(onResult).not.toHaveBeenCalled();
  });

  it('hands the finished phrase to the search and lets go of the microphone', async () => {
    await open();
    const r = current();
    await act(async () => r.say('  remote   control car ', true));
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith('remote control car');
    expect(r.aborted).toBe(true);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('uses what was heard when the browser stops listening without a final result', async () => {
    await open();
    const r = current();
    await act(async () => r.say('teddy bear', false));
    await act(async () => r.onend?.());
    expect(onResult).toHaveBeenCalledWith('teddy bear');
  });

  it('never passes on more than a typed search could hold', async () => {
    await open();
    await act(async () => current().say('a'.repeat(400), true));
    expect(onResult.mock.calls[0]![0]).toHaveLength(100);
  });

  it('can be switched to English, which starts listening again in that language', async () => {
    await open();
    const first = current();
    const english = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((b) => b.textContent === 'English')!;
    await act(async () => english.click());
    expect(first.aborted).toBe(true);
    expect(current()).not.toBe(first);
    expect(current().lang).toBe('en-IN');
    expect(english.getAttribute('aria-pressed')).toBe('true');
  });

  it('says plainly when the microphone is blocked, when nothing was heard, and when it is not working', async () => {
    await open();
    await act(async () => current().onerror?.({ error: 'not-allowed' }));
    expect(status()).toContain('microphone is blocked');
    expect(onResult).not.toHaveBeenCalled();

    const again = document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="Start listening"]')!;
    await act(async () => again.click());
    await act(async () => current().onend?.());
    expect(status()).toContain('Kuch sunai nahi diya');

    await act(async () => document.querySelector<HTMLButtonElement>('[role="dialog"] button[aria-label="Start listening"]')!.click());
    await act(async () => current().onerror?.({ error: 'network' }));
    expect(status()).toContain('not working right now');
  });

  it('tells the shopper where the audio goes and that we do not keep it', async () => {
    await open();
    const text = document.querySelector('[role="dialog"]')!.textContent!;
    expect(text).toContain('the audio goes to Google');
    expect(text).toContain('does not record or store it');
  });

  it('closes on Escape, on the close button and on a tap outside, releasing the microphone each time', async () => {
    await open();
    const r = current();
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(r.aborted).toBe(true);

    await act(async () => mic()!.click());
    await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Close voice search"]')!.click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();

    await act(async () => mic()!.click());
    await act(async () => (document.querySelector('[role="dialog"]')!.parentElement as HTMLElement).click());
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(onResult).not.toHaveBeenCalled();
  });

  it('is a labelled dialog that takes focus and gives it back', async () => {
    await open();
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.getElementById(dialog.getAttribute('aria-labelledby')!)!.textContent).toBe('Search by voice');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close voice search');
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(document.activeElement).toBe(mic());
  });
});
