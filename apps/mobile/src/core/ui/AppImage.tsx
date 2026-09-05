import { memo, useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { Image, type ImageContentFit } from 'expo-image';
import type { CardThumbnail, ImageVariantMap } from '@repo/types';
import { isOversized, pickCardImage, pickImageVariant, type PickedImage } from '@/core/utils/image-variant';
import { env } from '@/core/config/env';
import { colors, radius as radii } from './theme';

interface BaseProps {
  /** Rendered width in dp — drives which DAM rendition is requested. */
  width: number;
  height?: number;
  aspectRatio?: number;
  contentFit?: ImageContentFit;
  radius?: number;
  priority?: 'low' | 'normal' | 'high';
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  recyclingKey?: string;
  backgroundColor?: string;
}

interface CardImageProps extends BaseProps {
  kind: 'card';
  thumbnail: CardThumbnail | null | undefined;
  url: string | null | undefined;
}

interface MediaImageProps extends BaseProps {
  kind: 'media';
  variants: ImageVariantMap | undefined | null;
  url: string | null | undefined;
  blurHash?: string | null;
  preferModern?: boolean;
}

interface RawImageProps extends BaseProps {
  kind: 'raw';
  url: string | null | undefined;
}

export type AppImageProps = CardImageProps | MediaImageProps | RawImageProps;

const BLUR_PLACEHOLDER = 'L6PZfSi_.AyE_3t7t7R**0o#DgR4';

function pick(props: AppImageProps): PickedImage | null {
  if (props.kind === 'card') return pickCardImage(props.thumbnail, props.url, props.width);
  if (props.kind === 'media') {
    const p = pickImageVariant(props.variants, props.url, props.width, { preferModern: props.preferModern });
    return p ? { ...p, blurHash: props.blurHash ?? null } : null;
  }
  return props.url ? { uri: props.url } : null;
}

/**
 * The only image component. Chooses the DAM rendition for the rendered box
 * (never a 1280px image in a card), caches on disk, shows the asset's
 * blurhash while loading, and keeps a fixed aspect ratio so lists never jump.
 */
export const AppImage = memo(function AppImage(props: AppImageProps) {
  const { width, height, aspectRatio = 1, contentFit = 'cover', radius = radii.card, priority = 'normal', accessibilityLabel, style, recyclingKey, backgroundColor = colors.surfaceSubtle } = props;
  const picked = useMemo(() => pick(props), [props]);
  const resolvedHeight = height ?? Math.round(width / aspectRatio);

  if (__DEV__ && picked && isOversized(picked, width)) {
    console.warn(`[AppImage] oversized rendition (${picked.width}px) for a ${width}dp box: ${picked.uri.slice(0, 80)}`);
  }

  return (
    <View
      style={[{ width, height: resolvedHeight, borderRadius: radius, overflow: 'hidden', backgroundColor }, style]}
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
    >
      {picked ? (
        <Image
          source={{ uri: picked.uri, cacheKey: cacheKeyFor(picked.uri) }}
          placeholder={{ blurhash: picked.blurHash ?? BLUR_PLACEHOLDER }}
          placeholderContentFit="cover"
          contentFit={contentFit}
          cachePolicy="memory-disk"
          priority={priority}
          transition={150}
          recyclingKey={recyclingKey ?? picked.uri}
          style={{ width: '100%', height: '100%' }}
          accessible={false}
        />
      ) : null}
    </View>
  );
});

/** R2 objects are immutable (timestamp-keyed), so the URL path is a stable cache key. */
function cacheKeyFor(uri: string): string | undefined {
  try {
    const u = new URL(uri);
    if (env.r2Hostname && u.hostname === env.r2Hostname) return u.pathname;
    if (u.hostname.endsWith('.r2.dev')) return u.pathname;
  } catch {
    /* not a URL */
  }
  return undefined;
}
