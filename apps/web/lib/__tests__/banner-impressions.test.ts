// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createImpressionTracker } from '../banner-impressions';

type Cb = (entries: Array<{ target: Element; isIntersecting: boolean; intersectionRatio: number }>) => void;
let ioCallback: Cb | null = null;
const observed = new Set<Element>();

class FakeIO {
  constructor(cb: Cb) {
    ioCallback = cb;
  }
  observe(el: Element) {
    observed.add(el);
  }
  unobserve(el: Element) {
    observed.delete(el);
  }
  disconnect() {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  ioCallback = null;
  observed.clear();
});

const show = (el: Element, ratio = 1) => ioCallback!([{ target: el, isIntersecting: ratio > 0, intersectionRatio: ratio }]);
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createImpressionTracker', () => {
  it('counts nothing on mount, and a banner once it is at least half visible', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIO);
    const send = vi.fn(async () => undefined);
    const observe = createImpressionTracker(send, (fn) => fn());
    const a = document.createElement('div');
    observe(a, 'a');
    expect(send).not.toHaveBeenCalled();

    show(a, 0.3);
    expect(send).not.toHaveBeenCalled();
    show(a, 0.6);
    expect(send).toHaveBeenCalledWith('a');
    expect(observed.has(a)).toBe(false);

    // Remounting the same banner (slider loop) does not count it again.
    observe(document.createElement('div'), 'a');
    expect(observed.size).toBe(0);
  });

  it('never has more than two sends in flight', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIO);
    const resolvers: Array<() => void> = [];
    const send = vi.fn((_id: string) => new Promise<void>((r) => resolvers.push(r)));
    const observe = createImpressionTracker(send, (fn) => fn());
    const els = ['a', 'b', 'c', 'd', 'e'].map((id) => {
      const el = document.createElement('div');
      observe(el, id);
      return el;
    });
    for (const el of els) show(el);
    expect(send).toHaveBeenCalledTimes(2);
    resolvers.shift()!();
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
    while (resolvers.length) {
      resolvers.shift()!();
      await flush();
    }
    expect(send.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('a failed send does not block the queue', async () => {
    vi.stubGlobal('IntersectionObserver', FakeIO);
    const send = vi.fn(async (id: string) => {
      if (id === 'a') throw new Error('offline');
    });
    const observe = createImpressionTracker(send, (fn) => fn());
    const a = document.createElement('div');
    const b = document.createElement('div');
    const c = document.createElement('div');
    observe(a, 'a');
    observe(b, 'b');
    observe(c, 'c');
    show(a);
    show(b);
    show(c);
    await flush();
    await flush();
    expect(send).toHaveBeenCalledTimes(3);
  });
});
