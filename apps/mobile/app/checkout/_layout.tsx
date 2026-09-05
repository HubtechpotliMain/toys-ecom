import { Stack } from 'expo-router';
import { colors } from '@/core/ui';

export default function CheckoutLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, gestureEnabled: false }}>
      <Stack.Screen name="index" />
    </Stack>
  );
}
