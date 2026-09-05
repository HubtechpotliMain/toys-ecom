import { PixelRatio } from 'react-native';
import { isOversized, pickCardImage, pickImageVariant } from '../image-variant';

const variants = { thumbnail: 't150', small: 's320', medium: 'm640', large: 'l1280', webp: 'w1280', avif: 'a1280' };

function withRatio(ratio: number, fn: () => void) {
  const spy = jest.spyOn(PixelRatio, 'get').mockReturnValue(ratio);
  try {
    fn();
  } finally {
    spy.mockRestore();
  }
}

describe('image variant picker', () => {
  it('chooses the smallest rendition that covers the box at the device density', () => {
    withRatio(2, () => {
      expect(pickImageVariant(variants, 'orig', 160)?.uri).toBe('s320'); // 160dp × 2 = 320px
      expect(pickImageVariant(variants, 'orig', 170)?.uri).toBe('m640'); // 340px → next up
      expect(pickImageVariant(variants, 'orig', 60)?.uri).toBe('t150');
    });
  });

  it('never exceeds 3× and never hands a 1280 rendition to a card', () => {
    withRatio(4, () => {
      expect(pickImageVariant(variants, 'orig', 160)?.uri).toBe('m640'); // capped at 3× → 480px
      expect(isOversized(pickImageVariant(variants, 'orig', 160), 160)).toBe(false);
    });
  });

  it('prefers avif/webp only for gallery-sized targets', () => {
    withRatio(3, () => {
      expect(pickImageVariant(variants, 'orig', 400, { preferModern: true })?.uri).toBe('a1280');
      expect(pickImageVariant(variants, 'orig', 160, { preferModern: true })?.uri).toBe('m640');
      expect(pickImageVariant({ ...variants, avif: undefined }, 'orig', 400, { preferModern: true })?.uri).toBe('w1280');
    });
  });

  it('falls back to the largest rendition, then the original URL', () => {
    withRatio(3, () => {
      expect(pickImageVariant({ thumbnail: 't150', small: 's320' }, 'orig', 400)?.uri).toBe('s320');
      expect(pickImageVariant({}, 'orig', 400)?.uri).toBe('orig');
      expect(pickImageVariant(undefined, null, 400)).toBeNull();
    });
  });

  it('card images use the compact thumbnail object and carry the blurhash', () => {
    withRatio(2, () => {
      const p = pickCardImage({ small: 's320', medium: 'm640', blurHash: 'LKO2' }, 'orig', 160);
      expect(p).toEqual({ uri: 's320', width: 320, blurHash: 'LKO2' });
      expect(pickCardImage(null, 'orig', 160)).toEqual({ uri: 'orig', blurHash: null });
    });
  });
});
