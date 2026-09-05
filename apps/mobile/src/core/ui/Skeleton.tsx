import { memo, useEffect, useRef } from 'react';
import { Animated, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius as radii, space } from './theme';

interface SkeletonProps {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Pulsing placeholder block. Uses the Animated API (no worklet) so it is cheap in lists. */
export const Skeleton = memo(function Skeleton({ width = '100%', height = 16, radius = radii.md, style }: SkeletonProps) {
  const opacity = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width, height, borderRadius: radius, backgroundColor: colors.skeleton, opacity }, style]} />;
});

export const ProductCardSkeleton = memo(function ProductCardSkeleton({ width }: { width: number }) {
  return (
    <View style={{ width, gap: space[2] }}>
      <Skeleton width={width} height={width} radius={radii.card} />
      <Skeleton width="80%" height={14} />
      <Skeleton width="50%" height={14} />
      <Skeleton width="40%" height={18} />
    </View>
  );
});

export const LineSkeleton = memo(function LineSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <View style={{ gap: space[2] }}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} width={i === lines - 1 ? '60%' : '100%'} height={14} />
      ))}
    </View>
  );
});
