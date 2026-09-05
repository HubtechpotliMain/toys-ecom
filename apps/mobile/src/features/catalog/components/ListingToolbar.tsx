import { memo } from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, colors, space } from '@/core/ui';
import type { ProductListFilters } from '@/core/api/types';
import { countActiveFilters, SORT_OPTIONS } from './FilterSheet';

/** Sticky filter/sort bar above a product grid. */
export const ListingToolbar = memo(function ListingToolbar({ filters, onOpenFilters, onOpenSort }: { filters: ProductListFilters; onOpenFilters: () => void; onOpenSort: () => void }) {
  const active = countActiveFilters(filters);
  const sortLabel = SORT_OPTIONS.find((o) => o.value === (filters.sort ?? 'popular'))?.label ?? 'Popularity';
  return (
    <View style={{ flexDirection: 'row', gap: space[2], paddingBottom: space[3] }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Filters${active ? `, ${active} active` : ''}`} onPress={onOpenFilters} style={toolbarButton(active > 0)}>
        <Ionicons name="options-outline" size={18} color={active ? colors.textInverse : colors.text} />
        <Text variant="bodySm" weight="semibold" color={active ? colors.textInverse : colors.text}>
          Filters{active ? ` · ${active}` : ''}
        </Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Sort by ${sortLabel}`} onPress={onOpenSort} style={toolbarButton(false)}>
        <Ionicons name="swap-vertical-outline" size={18} color={colors.text} />
        <Text variant="bodySm" weight="semibold" numberOfLines={1}>
          {sortLabel}
        </Text>
      </Pressable>
    </View>
  );
});

function toolbarButton(active: boolean) {
  return {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space[1],
    minHeight: 40,
    paddingHorizontal: space[3],
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: active ? colors.neutral[900] : colors.border,
    backgroundColor: active ? colors.neutral[900] : colors.surface,
  };
}
