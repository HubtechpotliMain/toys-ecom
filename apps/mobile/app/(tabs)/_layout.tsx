import { Tabs } from 'expo-router';
import { Platform, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '@/core/ui';
import { useCartCount } from '@/features/cart/hooks';

type IconName = keyof typeof Ionicons.glyphMap;

function icon(active: IconName, inactive: IconName) {
  const TabIcon = ({ focused, color, size }: { focused: boolean; color: ColorValue; size: number }) => <Ionicons name={focused ? active : inactive} size={size} color={color as string} />;
  TabIcon.displayName = `TabIcon(${active})`;
  return TabIcon;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const cartCount = useCartCount();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
        tabBarStyle: {
          height: 56 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0),
          paddingTop: 6,
          borderTopColor: colors.border,
          backgroundColor: colors.surface,
        },
        tabBarHideOnKeyboard: true,
        lazy: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home', 'home-outline'), tabBarAccessibilityLabel: 'Home' }} />
      <Tabs.Screen name="categories" options={{ title: 'Categories', tabBarIcon: icon('grid', 'grid-outline'), tabBarAccessibilityLabel: 'Categories' }} />
      <Tabs.Screen name="search" options={{ title: 'Search', tabBarIcon: icon('search', 'search-outline'), tabBarAccessibilityLabel: 'Search' }} />
      <Tabs.Screen
        name="cart"
        options={{
          title: 'Cart',
          tabBarIcon: icon('cart', 'cart-outline'),
          tabBarBadge: cartCount > 0 ? (cartCount > 99 ? '99+' : cartCount) : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.brand, fontFamily: fonts.semibold, fontSize: 10 },
          tabBarAccessibilityLabel: cartCount ? `Cart, ${cartCount} items` : 'Cart',
        }}
      />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person', 'person-outline'), tabBarAccessibilityLabel: 'Account' }} />
    </Tabs>
  );
}
