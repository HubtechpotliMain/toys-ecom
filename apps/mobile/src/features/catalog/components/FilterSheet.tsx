import { forwardRef, memo, useImperativeHandle, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, Field, Sheet, Text, colors, space, type SheetHandle } from '@/core/ui';
import type { ProductListFilters, ProductSort , BrandEntity, SubcategoryEntity } from '@/core/api/types';

export const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'popular', label: 'Popularity' },
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

export const DISCOUNT_OPTIONS: { value: NonNullable<ProductListFilters['discount']>; label: string }[] = [
  { value: '10', label: '10% or more' },
  { value: '20', label: '20% or more' },
  { value: '30', label: '30% or more' },
  { value: '40', label: '40% or more' },
];

export const AGE_OPTIONS = [
  { value: '0-12-months', label: '0–12 months' },
  { value: '1-3-years', label: '1–3 years' },
  { value: '3-5-years', label: '3–5 years' },
  { value: '5-8-years', label: '5–8 years' },
  { value: '8-12-years', label: '8–12 years' },
  { value: '13-18-years', label: 'Teens' },
];

export function countActiveFilters(f: ProductListFilters): number {
  return [f.brand, f.minPrice, f.maxPrice, f.age, f.discount, f.inStock, f.subcategory].filter((v) => v !== undefined && v !== '' && v !== false).length;
}

interface FilterSheetProps {
  value: ProductListFilters;
  onApply: (next: ProductListFilters) => void;
  brands?: BrandEntity[];
  subcategories?: SubcategoryEntity[];
  showSort?: boolean;
}

export const FilterSheet = memo(
  forwardRef<SheetHandle, FilterSheetProps>(function FilterSheet({ value, onApply, brands, subcategories, showSort = false }, ref) {
    const sheet = useRef<SheetHandle>(null);
    const [draft, setDraft] = useState<ProductListFilters>(value);
    useImperativeHandle(ref, () => ({
      present: () => {
        setDraft(value);
        sheet.current?.present();
      },
      dismiss: () => sheet.current?.dismiss(),
    }));

    const set = (patch: Partial<ProductListFilters>) => setDraft((d) => ({ ...d, ...patch }));
    const toggle = <K extends keyof ProductListFilters>(key: K, v: ProductListFilters[K]) => set({ [key]: draft[key] === v ? undefined : v } as Partial<ProductListFilters>);

    return (
      <Sheet ref={sheet} title="Filters" dynamic={false} snapPoints={['85%']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], gap: space[5], paddingBottom: space[4] }} keyboardShouldPersistTaps="handled">
          {showSort ? (
            <Group title="Sort by">
              {SORT_OPTIONS.map((o) => (
                <Chip key={o.value} label={o.label} selected={draft.sort === o.value} onPress={() => set({ sort: o.value })} />
              ))}
            </Group>
          ) : null}
          {subcategories?.length ? (
            <Group title="Subcategory">
              {subcategories.map((s) => (
                <Chip key={s.id} label={s.name} selected={draft.subcategory === s.slug} onPress={() => toggle('subcategory', s.slug)} />
              ))}
            </Group>
          ) : null}
          <Group title="Age">
            {AGE_OPTIONS.map((o) => (
              <Chip key={o.value} label={o.label} selected={draft.age === o.value} onPress={() => toggle('age', o.value)} />
            ))}
          </Group>
          <Group title="Price (₹)">
            <View style={{ flexDirection: 'row', gap: space[3], width: '100%' }}>
              <Field containerStyle={{ flex: 1 }} label="Min" keyboardType="number-pad" value={draft.minPrice?.toString() ?? ''} onChangeText={(t) => set({ minPrice: t ? Number(t.replace(/\D/g, '')) : undefined })} accessibilityLabel="Minimum price" />
              <Field containerStyle={{ flex: 1 }} label="Max" keyboardType="number-pad" value={draft.maxPrice?.toString() ?? ''} onChangeText={(t) => set({ maxPrice: t ? Number(t.replace(/\D/g, '')) : undefined })} accessibilityLabel="Maximum price" />
            </View>
          </Group>
          <Group title="Discount">
            {DISCOUNT_OPTIONS.map((o) => (
              <Chip key={o.value} label={o.label} selected={draft.discount === o.value} onPress={() => toggle('discount', o.value)} />
            ))}
          </Group>
          {brands?.length ? (
            <Group title="Brand">
              {brands.slice(0, 30).map((b) => (
                <Chip key={b.id} label={b.name} selected={draft.brand === b.slug} onPress={() => toggle('brand', b.slug)} />
              ))}
            </Group>
          ) : null}
          <Group title="Availability">
            <Chip label="In stock only" icon="checkmark-circle-outline" selected={Boolean(draft.inStock)} onPress={() => set({ inStock: draft.inStock ? undefined : true })} />
          </Group>
          <View style={{ flexDirection: 'row', gap: space[3], paddingTop: space[2] }}>
            <Button title="Clear all" variant="outline" onPress={() => setDraft({ sort: draft.sort })} style={{ flex: 1 }} />
            <Button
              title="Show results"
              onPress={() => {
                onApply(draft);
                sheet.current?.dismiss();
              }}
              style={{ flex: 2 }}
            />
          </View>
        </ScrollView>
      </Sheet>
    );
  }),
);

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="label" color={colors.textSecondary} accessibilityRole="header">
        {title.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>{children}</View>
    </View>
  );
}

export const SortSheet = memo(
  forwardRef<SheetHandle, { value: ProductSort | undefined; onChange: (s: ProductSort) => void }>(function SortSheet({ value, onChange }, ref) {
    const sheet = useRef<SheetHandle>(null);
    useImperativeHandle(ref, () => ({ present: () => sheet.current?.present(), dismiss: () => sheet.current?.dismiss() }));
    return (
      <Sheet ref={sheet} title="Sort by">
        <View style={{ paddingHorizontal: space[4], gap: space[2] }}>
          {SORT_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={o.label}
              selected={(value ?? 'popular') === o.value}
              onPress={() => {
                onChange(o.value);
                sheet.current?.dismiss();
              }}
            />
          ))}
        </View>
      </Sheet>
    );
  }),
);
