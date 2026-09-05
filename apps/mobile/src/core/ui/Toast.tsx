import { memo, useEffect, useRef } from 'react';
import { Animated, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { create } from 'zustand';
import { Text } from './Text';
import { Pressable } from './Pressable';
import { colors, radius, shadow, space } from './theme';

export type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: { label: string; onPress: () => void };
}

interface ToastStore {
  items: ToastItem[];
  show: (message: string, tone?: ToastTone, action?: ToastItem['action']) => void;
  dismiss: (id: number) => void;
}

let seq = 0;
export const useToastStore = create<ToastStore>((set) => ({
  items: [],
  show: (message, tone = 'info', action) =>
    set((s) => ({ items: [...s.items.filter((t) => t.message !== message).slice(-2), { id: ++seq, message, tone, action }] })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

export const toast = {
  success: (m: string, action?: ToastItem['action']) => useToastStore.getState().show(m, 'success', action),
  error: (m: string, action?: ToastItem['action']) => useToastStore.getState().show(m, 'error', action),
  info: (m: string, action?: ToastItem['action']) => useToastStore.getState().show(m, 'info', action),
};

const ICON: Record<ToastTone, keyof typeof Ionicons.glyphMap> = { success: 'checkmark-circle', error: 'alert-circle', info: 'information-circle' };
const TONE_COLOR: Record<ToastTone, string> = { success: colors.ok, error: colors.error, info: colors.trust };

const Item = memo(function Item({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    const t = setTimeout(() => dismiss(item.id), item.action ? 6000 : 3200);
    return () => clearTimeout(t);
  }, [anim, dismiss, item]);
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        { flexDirection: 'row', alignItems: 'center', gap: space[3], backgroundColor: colors.neutral[900], borderRadius: radius.lg, padding: space[3], paddingHorizontal: space[4], opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
        shadow.raised,
      ]}
    >
      <Ionicons name={ICON[item.tone]} size={20} color={TONE_COLOR[item.tone]} />
      <Text variant="bodySm" color={colors.textInverse} style={{ flex: 1 }}>
        {item.message}
      </Text>
      {item.action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={item.action.label}
          onPress={() => {
            item.action?.onPress();
            dismiss(item.id);
          }}
        >
          <Text variant="bodySm" color={colors.spark[400]} weight="semibold">
            {item.action.label}
          </Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
});

/** Mount once in the root layout; renders above tab bars. */
export const ToastHost = memo(function ToastHost() {
  const items = useToastStore((s) => s.items);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  if (!items.length) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 72, alignItems: 'center', gap: space[2], paddingHorizontal: space[4] }}>
      {items.map((item) => (
        <View key={item.id} style={{ width: Math.min(width - space[8], 480) }}>
          <Item item={item} />
        </View>
      ))}
    </View>
  );
});
