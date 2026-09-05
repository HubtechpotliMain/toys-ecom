import { memo } from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import { colors, space } from './theme';
import { discountPercent, formatMoney } from '@/core/utils/money';

interface PriceProps {
  sellingPrice: string | number;
  compareAtPrice?: string | number | null;
  size?: 'sm' | 'md' | 'lg';
  showDiscount?: boolean;
}

/** Selling price with struck MRP and % off — the server computes prices; this only formats. */
export const Price = memo(function Price({ sellingPrice, compareAtPrice, size = 'md', showDiscount = true }: PriceProps) {
  const pct = discountPercent(sellingPrice, compareAtPrice);
  const priceVariant = size === 'lg' ? 'headingLg' : size === 'sm' ? 'productName' : 'price';
  const label = pct ? `${formatMoney(sellingPrice)}, was ${formatMoney(compareAtPrice)}, ${pct} percent off` : formatMoney(sellingPrice);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[2], flexWrap: 'wrap' }} accessible accessibilityLabel={label} accessibilityRole="text">
      <Text variant={priceVariant} weight="bold">
        {formatMoney(sellingPrice)}
      </Text>
      {pct ? (
        <>
          <Text variant="priceCompare" color={colors.textMuted} style={{ textDecorationLine: 'line-through' }}>
            {formatMoney(compareAtPrice)}
          </Text>
          {showDiscount ? (
            <Text variant="discount" color={colors.ok}>
              {pct}% off
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
});
