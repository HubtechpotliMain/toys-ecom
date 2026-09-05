import { forwardRef, useCallback, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { colors, radius, space } from './theme';

export interface SheetHandle {
  present: () => void;
  dismiss: () => void;
}

interface SheetProps {
  title?: string;
  children: ReactNode;
  snapPoints?: (string | number)[];
  onDismiss?: () => void;
  /** Sheet grows with content (default) or uses fixed snap points. */
  dynamic?: boolean;
}

/**
 * Bottom sheet wrapper: brand handle, dimmed backdrop, safe-area padding and
 * a close button that is also a screen-reader escape hatch.
 */
export const Sheet = forwardRef<SheetHandle, SheetProps>(function Sheet({ title, children, snapPoints, onDismiss, dynamic = true }, ref) {
  const modal = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const points = useMemo(() => snapPoints ?? ['60%'], [snapPoints]);

  useImperativeHandle(ref, () => ({
    present: () => modal.current?.present(),
    dismiss: () => modal.current?.dismiss(),
  }));

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.5} pressBehavior="close" />,
    [],
  );

  return (
    <BottomSheetModal
      ref={modal}
      snapPoints={dynamic ? undefined : points}
      enableDynamicSizing={dynamic}
      backdropComponent={renderBackdrop}
      onDismiss={onDismiss}
      handleIndicatorStyle={{ backgroundColor: colors.borderStrong, width: 44 }}
      backgroundStyle={{ borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}
      accessibilityViewIsModal
    >
      <BottomSheetView style={{ paddingBottom: insets.bottom + space[4] }}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[4], paddingBottom: space[3] }}>
            <Text variant="headingMd" accessibilityRole="header">
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => modal.current?.dismiss()} style={{ padding: space[1] }}>
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
        ) : null}
        {children}
      </BottomSheetView>
    </BottomSheetModal>
  );
});
