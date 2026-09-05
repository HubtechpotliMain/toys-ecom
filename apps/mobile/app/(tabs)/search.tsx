import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Keyboard, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Chip, Pressable, Text, colors, fonts, radius, space, type SheetHandle } from '@/core/ui';
import { Screen } from '@/core/ui/Screen';
import { ProductGrid } from '@/features/catalog/components/ProductGrid';
import { FilterSheet, SortSheet } from '@/features/catalog/components/FilterSheet';
import { ListingToolbar } from '@/features/catalog/components/ListingToolbar';
import { useBrands } from '@/features/catalog/hooks';
import { useRecentSearches, useSearchResults, useSuggestions, useTrendingSearches } from '@/features/search/hooks';
import { catalogApi } from '@/features/catalog/api';
import type { ProductListFilters } from '@/core/api/types';
import { analytics } from '@/core/analytics/analytics';

/**
 * Search: typed text → debounced suggestions (cancelled per keystroke) →
 * submit → infinite results. Recent searches persist locally.
 */
export default function SearchTab() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ q?: string }>();
  const [input, setInput] = useState(params.q ? String(params.q) : '');
  const [submitted, setSubmitted] = useState(params.q ? String(params.q) : '');
  const [filters, setFilters] = useState<ProductListFilters & { minRating?: number }>({});
  const inputRef = useRef<TextInput>(null);
  const filterSheet = useRef<SheetHandle>(null);
  const sortSheet = useRef<SheetHandle>(null);
  const recent = useRecentSearches();
  const suggestions = useSuggestions(input);
  const trending = useTrendingSearches();
  const brands = useBrands();
  const results = useSearchResults(submitted, filters);

  useEffect(() => analytics.screen('search'), []);
  // Deep link / re-navigation with a new ?q= — adjust state during render (React's recommended pattern).
  const [seenQ, setSeenQ] = useState(params.q);
  if (params.q !== seenQ) {
    setSeenQ(params.q);
    if (params.q) {
      setInput(String(params.q));
      setSubmitted(String(params.q));
    }
  }

  const submit = useCallback(
    (term: string) => {
      const t = term.trim();
      if (!t) return;
      Keyboard.dismiss();
      setInput(t);
      setSubmitted(t);
      recent.add(t);
    },
    [recent],
  );

  const showSuggestions = input.trim().length >= 2 && input.trim() !== submitted;
  const showIdle = !submitted && !showSuggestions;

  const gridHeader = useMemo(
    () => (
      <View style={{ paddingTop: space[3] }}>
        {results.entities && (results.entities.categories.length || results.entities.brands.length) ? (
          <FlatList
            horizontal
            data={[...results.entities.categories.map((c) => ({ ...c, kind: 'category' as const })), ...results.entities.brands.map((b) => ({ ...b, kind: 'brand' as const }))]}
            keyExtractor={(i) => `${i.kind}-${i.id}`}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space[2], paddingBottom: space[3] }}
            renderItem={({ item }) => <Chip label={item.name} icon={item.kind === 'brand' ? 'pricetag-outline' : 'grid-outline'} onPress={() => router.push(item.kind === 'brand' ? { pathname: '/brands/[slug]', params: { slug: item.slug } } : { pathname: '/categories/[slug]', params: { slug: item.slug } })} />}
          />
        ) : null}
        <ListingToolbar filters={filters} onOpenFilters={() => filterSheet.current?.present()} onOpenSort={() => sortSheet.current?.present()} />
      </View>
    ),
    [filters, results.entities],
  );

  return (
    <Screen>
      <View style={{ paddingTop: insets.top + space[2], paddingHorizontal: space[4], paddingBottom: space[2], backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], height: 46, borderRadius: radius.full, backgroundColor: colors.surfaceSubtle, paddingHorizontal: space[3] }}>
          <Ionicons name="search-outline" size={20} color={colors.textMuted} />
          <TextInput
            ref={inputRef}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => submit(input)}
            placeholder="Search toys, brands, ages…"
            placeholderTextColor={colors.textMuted}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            accessibilityLabel="Search"
            accessibilityRole="search"
            style={{ flex: 1, fontFamily: fonts.regular, fontSize: 16, color: colors.text, paddingVertical: 0 }}
            autoFocus={!params.q}
          />
          {input ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              onPress={() => {
                setInput('');
                setSubmitted('');
                inputRef.current?.focus();
              }}
            >
              <Ionicons name="close-circle" size={20} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {showSuggestions ? (
        <FlatList
          data={suggestions.data?.suggestions ?? []}
          keyExtractor={(s) => `${s.type}-${s.id}`}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            <Pressable accessibilityRole="button" accessibilityLabel={`Search for ${input}`} onPress={() => submit(input)} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] }}>
              <Ionicons name="search-outline" size={18} color={colors.brand} />
              <Text variant="bodyMd" weight="semibold">
                Search “{input.trim()}”
              </Text>
            </Pressable>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.label}, ${item.type}`}
              onPress={() => {
                if (item.type === 'product' && item.slug) {
                  void catalogApi.searchClick(input.trim(), item.id);
                  router.push({ pathname: '/products/[slug]', params: { slug: item.slug } });
                } else if (item.type === 'category' && item.slug) router.push({ pathname: '/categories/[slug]', params: { slug: item.slug } });
                else if (item.type === 'brand' && item.slug) router.push({ pathname: '/brands/[slug]', params: { slug: item.slug } });
                else submit(item.label);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[3] }}
            >
              <Ionicons name={item.type === 'product' ? 'cube-outline' : item.type === 'brand' ? 'pricetag-outline' : 'grid-outline'} size={18} color={colors.textMuted} />
              <Text variant="bodyMd" style={{ flex: 1 }} numberOfLines={1}>
                {item.label}
              </Text>
              <Text variant="tiny" color={colors.textMuted}>
                {item.type}
              </Text>
            </Pressable>
          )}
        />
      ) : showIdle ? (
        <View style={{ padding: space[4], gap: space[5] }}>
          {recent.recent.length ? (
            <View style={{ gap: space[2] }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="label" color={colors.textSecondary}>
                  RECENT
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel="Clear recent searches" onPress={recent.clear}>
                  <Text variant="bodySm" color={colors.brandDark} weight="semibold">
                    Clear
                  </Text>
                </Pressable>
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {recent.recent.map((r) => (
                  <Chip key={r} label={r} icon="time-outline" onPress={() => submit(r)} />
                ))}
              </View>
            </View>
          ) : null}
          {trending.data?.length ? (
            <View style={{ gap: space[2] }}>
              <Text variant="label" color={colors.textSecondary}>
                TRENDING
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {trending.data.map((t) => (
                  <Chip key={t} label={t} icon="trending-up-outline" onPress={() => submit(t)} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <ProductGrid
          products={results.products}
          isLoading={results.isLoading}
          isError={results.isError}
          error={results.error}
          onRetry={() => void results.refetch()}
          onEndReached={() => results.hasNextPage && !results.isFetchingNextPage && void results.fetchNextPage()}
          hasMore={results.hasNextPage}
          isFetchingMore={results.isFetchingNextPage}
          header={gridHeader}
          total={results.total}
          emptyTitle={`No results for “${submitted}”`}
          emptyMessage="Check the spelling or try a broader word like “blocks” or “dolls”."
          onProductPress={(p) => {
            void catalogApi.searchClick(submitted, p.id);
            router.push({ pathname: '/products/[slug]', params: { slug: p.slug } });
          }}
        />
      )}
      <FilterSheet ref={filterSheet} value={filters} onApply={(f) => setFilters({ ...filters, ...f })} brands={brands.data} />
      <SortSheet ref={sortSheet} value={filters.sort} onChange={(sort) => setFilters({ ...filters, sort })} />
    </Screen>
  );
}
