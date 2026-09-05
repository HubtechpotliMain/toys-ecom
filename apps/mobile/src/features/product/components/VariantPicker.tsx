import { memo, useMemo } from 'react';
import { View } from 'react-native';
import type { ProductViewVariant } from '@repo/types';
import { Chip, Text, colors, space } from '@/core/ui';
import { titleCase } from '@/core/utils/format';

interface VariantPickerProps {
  variants: ProductViewVariant[];
  selected: ProductViewVariant | undefined;
  onSelect: (v: ProductViewVariant) => void;
}

/**
 * Attribute-based variant selection (Colour / Size / Pack…). With a single
 * attribute each chip is a variant; with several, a chip selects the first
 * active variant matching the chosen combination.
 */
export const VariantPicker = memo(function VariantPicker({ variants, selected, onSelect }: VariantPickerProps) {
  const active = useMemo(() => variants.filter((v) => v.status !== 'discontinued'), [variants]);
  const attributeKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const v of active) for (const k of Object.keys(v.attributes ?? {})) keys.add(k);
    return [...keys];
  }, [active]);

  if (active.length <= 1) return null;

  if (attributeKeys.length === 0) {
    return (
      <Group label="Option">
        {active.map((v) => (
          <Chip key={v.id} label={v.sku} selected={selected?.id === v.id} onPress={() => onSelect(v)} accessibilityLabel={`Variant ${v.sku}${v.inventory.inStock ? '' : ', out of stock'}`} />
        ))}
      </Group>
    );
  }

  return (
    <View style={{ gap: space[3] }}>
      {attributeKeys.map((key) => {
        const values = [...new Set(active.map((v) => v.attributes?.[key]).filter(Boolean))] as string[];
        return (
          <Group key={key} label={titleCase(key)}>
            {values.map((value) => {
              const candidates = active.filter((v) => v.attributes?.[key] === value);
              const match =
                candidates.find((v) => attributeKeys.every((k) => k === key || v.attributes?.[k] === selected?.attributes?.[k])) ?? candidates.find((v) => v.inventory.inStock) ?? candidates[0];
              const isSelected = selected?.attributes?.[key] === value;
              const inStock = candidates.some((v) => v.inventory.inStock);
              return <Chip key={value} label={inStock ? value : `${value} (sold out)`} selected={isSelected} onPress={() => match && onSelect(match)} accessibilityLabel={`${titleCase(key)} ${value}${inStock ? '' : ', sold out'}`} />;
            })}
          </Group>
        );
      })}
    </View>
  );
});

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="label" color={colors.textSecondary}>
        {label.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>
    </View>
  );
}
