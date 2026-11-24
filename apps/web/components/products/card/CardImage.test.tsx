// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { cardImageSources } from '@/lib/card-image';
import { CardImage } from './CardImage';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const HOST = 'https://pub-464047ea22fc4a1fa55c05f30301a867.r2.dev';
const ORIGINAL = `${HOST}/uploads/1795266017144-racing_gear_car.webp`;
const SMALL = `${HOST}/variants/22f5b56f/small-ec229dc79a6b.jpeg`;
const MEDIUM = `${HOST}/variants/22f5b56f/medium-e843d96e3ec3.jpeg`;
const SIZES = '(max-width: 640px) 50vw, 25vw';

describe('cardImageSources', () => {
  it('offers the stored renditions and never the original as a first choice', () => {
    const sources = cardImageSources(ORIGINAL, { small: SMALL, medium: MEDIUM, blurHash: null })!;

    expect(sources.srcSet).toBe(`${SMALL} 320w, ${MEDIUM} 640w`);
    expect(sources.src).toBe(MEDIUM);
    expect(sources.srcSet).not.toContain(ORIGINAL);
  });

  it('keeps the original as the last resort', () => {
    const sources = cardImageSources(ORIGINAL, { small: SMALL, medium: MEDIUM, blurHash: null })!;
    expect(sources.chain).toEqual([MEDIUM, SMALL, ORIGINAL]);
  });

  it('serves the original when an image has no renditions', () => {
    expect(cardImageSources(ORIGINAL, null)).toEqual({
      src: ORIGINAL,
      srcSet: undefined,
      chain: [ORIGINAL],
    });
    expect(cardImageSources(ORIGINAL, { blurHash: null })!.chain).toEqual([ORIGINAL]);
  });

  it('copes with a single rendition', () => {
    const sources = cardImageSources(ORIGINAL, { small: SMALL, blurHash: null })!;
    expect(sources.src).toBe(SMALL);
    expect(sources.srcSet).toBeUndefined();
    expect(sources.chain).toEqual([SMALL, ORIGINAL]);
  });

  it('does not try the same file twice', () => {
    // An upload narrower than 320px keeps one file for both renditions.
    const sources = cardImageSources(ORIGINAL, { small: SMALL, medium: SMALL, blurHash: null })!;
    expect(sources.chain).toEqual([SMALL, ORIGINAL]);
    expect(sources.srcSet).toBeUndefined();
  });

  it('ignores blank URLs and returns nothing when there is no image at all', () => {
    expect(cardImageSources('  ', { small: '', medium: ' ', blurHash: null })).toBeNull();
    expect(cardImageSources(null, null)).toBeNull();
  });
});

describe('CardImage', () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  function mount(node: React.ReactElement) {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root!.render(node));
    return () => container!.querySelector('img');
  }

  const fail = (img: HTMLImageElement) => act(() => void img.dispatchEvent(new Event('error')));

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('renders a responsive image from the stored renditions', () => {
    const img = mount(
      <CardImage
        src={ORIGINAL}
        thumbnail={{ small: SMALL, medium: MEDIUM, blurHash: null }}
        alt="Racing gear car"
        sizes={SIZES}
      />,
    )()!;

    expect(img.getAttribute('srcset')).toBe(`${SMALL} 320w, ${MEDIUM} 640w`);
    expect(img.getAttribute('sizes')).toBe(SIZES);
    expect(img.getAttribute('alt')).toBe('Racing gear car');
    // Nothing is routed through an on-demand image optimiser.
    expect(img.outerHTML).not.toContain('/_next/image');
    expect(img.outerHTML).not.toContain('cdn-cgi/image');
  });

  it('lazy-loads below the fold and prioritises above it', () => {
    const lazy = mount(<CardImage src={ORIGINAL} alt="" sizes={SIZES} />)()!;
    expect(lazy.getAttribute('loading')).toBe('lazy');
    act(() => root!.unmount());

    const eager = mount(<CardImage src={ORIGINAL} alt="" sizes={SIZES} priority />)()!;
    expect(eager.getAttribute('loading')).toBe('eager');
    expect(eager.getAttribute('fetchpriority')).toBe('high');
  });

  it('falls back rendition by rendition, ending with the original', () => {
    const query = mount(
      <CardImage
        src={ORIGINAL}
        thumbnail={{ small: SMALL, medium: MEDIUM, blurHash: null }}
        alt=""
        sizes={SIZES}
      />,
    );

    fail(query()!);
    // The failed rendition is not offered again through srcset.
    expect(query()!.getAttribute('src')).toBe(SMALL);
    expect(query()!.hasAttribute('srcset')).toBe(false);

    fail(query()!);
    expect(query()!.getAttribute('src')).toBe(ORIGINAL);
  });

  it('reports the image unavailable only after the original fails too', () => {
    const onUnavailable = vi.fn();
    const query = mount(
      <CardImage
        src={ORIGINAL}
        thumbnail={{ small: SMALL, medium: MEDIUM, blurHash: null }}
        alt=""
        sizes={SIZES}
        onUnavailable={onUnavailable}
      />,
    );

    fail(query()!);
    fail(query()!);
    expect(onUnavailable).not.toHaveBeenCalled();

    fail(query()!);
    expect(onUnavailable).toHaveBeenCalledTimes(1);
    // No broken-image icon is left behind.
    expect(query()).toBeNull();
  });

  it('notifies the card when the image has loaded', () => {
    const onLoad = vi.fn();
    const img = mount(<CardImage src={ORIGINAL} alt="" sizes={SIZES} onLoad={onLoad} />)()!;
    act(() => void img.dispatchEvent(new Event('load')));
    expect(onLoad).toHaveBeenCalled();
  });
});
