import { describe, expect, it } from 'vitest';
import { SWIPE_COMMIT_PX, resolveActiveIndex, swipeDirection, wrapIndex } from './gallery-navigation';

describe('resolveActiveIndex', () => {
  const black = ['m-black-1', 'm-black-2', 'm-shared'];
  const red = ['m-red-1', 'm-red-2', 'm-shared'];

  it('starts on the first slide before anything is selected', () => {
    expect(resolveActiveIndex(black, null)).toBe(0);
  });

  it('keeps the selected media when it survives a variant change', () => {
    // Shopper is on the shared shot for Black, then picks Red — the shared
    // shot is in both galleries, so it stays selected.
    expect(resolveActiveIndex(black, 'm-shared')).toBe(2);
    expect(resolveActiveIndex(red, 'm-shared')).toBe(2);
  });

  it('falls back to the first slide when the selected media is gone', () => {
    // Black's 2nd photo does not exist in Red's gallery.
    expect(resolveActiveIndex(red, 'm-black-2')).toBe(0);
  });

  it('never returns an index past the end of a shorter gallery', () => {
    // Black has 5 photos and the shopper is on the last one; Red has 2.
    const fivePhotos = ['a', 'b', 'c', 'd', 'e'];
    const twoPhotos = ['x', 'y'];
    expect(resolveActiveIndex(fivePhotos, 'e')).toBe(4);
    const next = resolveActiveIndex(twoPhotos, 'e');
    expect(next).toBe(0);
    expect(next).toBeLessThan(twoPhotos.length);
  });

  it('handles an empty gallery without throwing', () => {
    expect(resolveActiveIndex([], 'anything')).toBe(0);
  });
});

describe('wrapIndex', () => {
  it('cycles forward past the last slide', () => {
    expect(wrapIndex(3, 3)).toBe(0);
  });

  it('cycles backward before the first slide', () => {
    expect(wrapIndex(-1, 3)).toBe(2);
  });

  it('leaves in-range indexes alone', () => {
    expect(wrapIndex(1, 3)).toBe(1);
  });

  it('is safe on an empty gallery', () => {
    expect(wrapIndex(-1, 0)).toBe(0);
  });
});

describe('swipeDirection', () => {
  it('advances on a leftward swipe past the threshold', () => {
    expect(swipeDirection(-SWIPE_COMMIT_PX, true)).toBe(1);
  });

  it('goes back on a rightward swipe past the threshold', () => {
    expect(swipeDirection(SWIPE_COMMIT_PX + 20, true)).toBe(-1);
  });

  it('snaps back when the drag is too short to be a swipe', () => {
    expect(swipeDirection(-(SWIPE_COMMIT_PX - 1), true)).toBe(0);
    expect(swipeDirection(0, true)).toBe(0);
  });

  it('ignores a gesture that was locked to vertical page scrolling', () => {
    expect(swipeDirection(-200, false)).toBe(0);
  });
});
