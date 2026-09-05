import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { ProductViewVariant } from '@repo/types';
import { Badge, Button, Card, Divider, ErrorState, IconButton, LineSkeleton, Price, Pressable, QuantitySelector, Skeleton, StarRow, Text, colors, radius, space, toast } from '@/core/ui';
import { Header, Screen } from '@/core/ui/Screen';
import { useProduct, useProductReviews } from '@/features/catalog/hooks';
import { useAddToCart } from '@/features/cart/hooks';
import { useToggleWishlist, useWishlist } from '@/features/wishlist/hooks';
import { useCheckoutStore } from '@/features/checkout/store';
import { ProductRail } from '@/features/catalog/components/ProductRail';
import { toCards } from '@/features/catalog/adapters';
import { Gallery } from './components/Gallery';
import { VariantPicker } from './components/VariantPicker';
import { formatAgeRange } from '@/core/utils/age';
import { htmlToPlainText } from '@/core/utils/html';
import { formatDate } from '@/core/utils/format';
import { parseMoney } from '@/core/utils/money';
import { webUrlFor } from '@/core/linking/routes';
import { analytics } from '@/core/analytics/analytics';

const MAX_QTY = 10;

export const ProductScreen = memo(function ProductScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const key = String(slug ?? '');
  const insets = useSafeAreaInsets();
  const query = useProduct(key);
  const product = query.data?.product;
  const [variantId, setVariantId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const addToCart = useAddToCart();
  const toggleWishlist = useToggleWishlist();
  const { data: wishlist } = useWishlist();
  const startBuyNow = useCheckoutStore((s) => s.startBuyNow);
  const reviews = useProductReviews(product?.id);

  const variants = useMemo(() => product?.variants ?? [], [product?.variants]);
  const selected: ProductViewVariant | undefined = useMemo(
    () => variants.find((v) => v.id === variantId) ?? variants.find((v) => v.isDefault && v.inventory.inStock) ?? variants.find((v) => v.inventory.inStock) ?? variants.find((v) => v.isDefault) ?? variants[0],
    [variantId, variants],
  );
  const wishlistItem = useMemo(() => wishlist?.find((w) => w.variantId === selected?.id), [selected?.id, wishlist]);

  useEffect(() => {
    if (product) analytics.track('product_view', { productId: product.id, slug: product.slug, categoryId: product.general.category?.id, brandId: product.general.brand?.id, value: parseMoney(product.pricing.sellingPrice), currency: 'INR' });
  }, [product?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const media = useMemo(() => {
    if (!product) return [];
    const forVariant = selected?.images?.length ? selected.images : [];
    return forVariant.length ? [...forVariant, ...product.media.filter((m) => !forVariant.some((f) => f.id === m.id))] : product.media;
  }, [product, selected]);

  const inStock = Boolean(selected?.inventory.inStock);
  const maxQty = Math.max(1, Math.min(selected?.inventory.maxOrderQty ?? MAX_QTY, selected?.inventory.quantity || MAX_QTY, MAX_QTY));

  const onAdd = useCallback(() => {
    if (!selected || !product) return;
    addToCart.mutate(
      { variantId: selected.id, quantity: qty, productId: product.id, slug: product.slug, value: parseMoney(selected.pricing.sellingPrice) * qty },
      { onSuccess: () => toast.success('Added to cart', { label: 'View cart', onPress: () => router.push('/(tabs)/cart') }) },
    );
  }, [addToCart, product, qty, selected]);

  const onBuyNow = useCallback(() => {
    if (!selected) return;
    startBuyNow(selected.id, qty);
    router.push('/checkout');
  }, [qty, selected, startBuyNow]);

  const onShare = useCallback(() => {
    if (!product) return;
    const url = webUrlFor('product', product.slug);
    void Share.share({ message: `${product.general.name} on Khilona Junction: ${url}`, url, title: product.general.name });
  }, [product]);

  if (query.isLoading) {
    return (
      <Screen>
        <Header title="" />
        <View style={{ padding: space[4], gap: space[4] }}>
          <Skeleton height={340} radius={radius.xl} />
          <LineSkeleton lines={4} />
        </View>
      </Screen>
    );
  }
  if (query.isError || !product) {
    return (
      <Screen>
        <Header title="Product" />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} title={query.error && (query.error as { status?: number }).status === 404 ? 'Product not found' : undefined} />
      </Screen>
    );
  }

  const g = product.general;
  const age = formatAgeRange(g.ageMin, g.ageMax);
  const pricing = selected?.pricing ?? product.pricing;
  const summary = product.reviews?.summary;
  const description = htmlToPlainText(g.description ?? g.shortDescription ?? '');
  const rails = {
    together: toCards(product.recommendations?.frequentlyBoughtTogether),
    accessories: toCards(product.recommendations?.accessories),
    related: toCards(product.recommendations?.related),
    ageProgression: toCards(product.recommendations?.ageProgression),
  };
  const specs = [...(product.specifications ?? []).map((s) => ({ key: s.key, value: s.value })), ...(product.attributes ?? []).filter((a) => a.value != null && a.value !== '').map((a) => ({ key: a.label, value: `${String(a.value)}${a.unit ? ` ${a.unit}` : ''}` }))];

  return (
    <Screen>
      <Header
        title=""
        transparent={false}
        right={
          <>
            <IconButton name="share-social-outline" accessibilityLabel="Share product" onPress={onShare} />
            <IconButton name="cart-outline" accessibilityLabel="Cart" onPress={() => router.push('/(tabs)/cart')} />
          </>
        }
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 + insets.bottom }} showsVerticalScrollIndicator={false}>
        <Gallery media={media} productName={g.name} />
        <View style={{ padding: space[4], gap: space[3] }}>
          <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
            {g.flags.bestSeller ? <Badge label="Bestseller" tone="highlight" /> : null}
            {g.flags.newArrival ? <Badge label="New" tone="brand" /> : null}
            {age ? <Badge label={`Age ${age}`} tone="premium" /> : null}
            {(product.trust ?? []).slice(0, 2).map((t) => (
              <Badge key={t.code} label={t.label} tone="success" />
            ))}
          </View>
          {g.brand ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`See all ${g.brand.name} products`} onPress={() => router.push({ pathname: '/brands/[slug]', params: { slug: g.brand!.slug } })}>
              <Text variant="label" color={colors.brandDark}>
                {g.brand.name.toUpperCase()}
              </Text>
            </Pressable>
          ) : null}
          <Text variant="headingLg" accessibilityRole="header">
            {g.name}
          </Text>
          {summary?.reviewCount ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <StarRow value={summary.averageRating} size={16} />
              <Text variant="bodySm" color={colors.textSecondary}>
                {summary.averageRating.toFixed(1)} · {summary.reviewCount} reviews
              </Text>
            </View>
          ) : null}
          <Price sellingPrice={pricing.sellingPrice} compareAtPrice={pricing.compareAtPrice ?? pricing.mrp} size="lg" />
          <Text variant="tiny" color={colors.textMuted}>
            Inclusive of all taxes
          </Text>

          <VariantPicker variants={variants} selected={selected} onSelect={(v) => setVariantId(v.id)} />

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Text variant="bodySm" weight="semibold" color={inStock ? colors.ok : colors.error} accessibilityLiveRegion="polite">
              {inStock ? (selected?.inventory.lowStock ? `Only ${selected.inventory.quantity} left` : 'In stock') : 'Out of stock'}
            </Text>
            {inStock ? <QuantitySelector value={qty} min={1} max={maxQty} onChange={setQty} size="sm" label={g.name} /> : null}
          </View>

          {query.data?.offers?.coupons?.length ? (
            <Card style={{ backgroundColor: colors.highlightSoft, borderColor: colors.spark[200], gap: space[1] }}>
              <Text variant="label" color={colors.neutral[800]}>
                OFFERS
              </Text>
              {query.data.offers.coupons.slice(0, 3).map((c) => (
                <Text key={c.code} variant="bodySm">
                  <Text variant="bodySm" weight="bold">
                    {c.code}
                  </Text>{' '}
                  — {c.description}
                </Text>
              ))}
            </Card>
          ) : null}
          {query.data?.offers?.freeShippingThreshold ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Ionicons name="bicycle-outline" size={18} color={colors.ok} />
              <Text variant="bodySm" color={colors.textSecondary}>
                Free delivery on orders above ₹{query.data.offers.freeShippingThreshold}
              </Text>
            </View>
          ) : null}
        </View>

        <Divider />
        {g.description || g.shortDescription ? (
          <View style={{ padding: space[4], gap: space[2] }}>
            <Text variant="headingSm" accessibilityRole="header">
              About this toy
            </Text>
            <Text variant="bodyMd" color={colors.textSecondary} numberOfLines={expanded ? undefined : 5}>
              {description}
            </Text>
            {description.length > 280 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={expanded ? 'Show less' : 'Read more'} onPress={() => setExpanded((e) => !e)}>
                <Text variant="bodySm" weight="semibold" color={colors.brandDark}>
                  {expanded ? 'Show less' : 'Read more'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {specs.length ? (
          <View style={{ padding: space[4], gap: space[2] }}>
            <Text variant="headingSm" accessibilityRole="header">
              Specifications
            </Text>
            <Card padded={false}>
              {specs.slice(0, 14).map((s, i) => (
                <View key={`${s.key}-${i}`} style={{ flexDirection: 'row', paddingHorizontal: space[4], paddingVertical: space[3], borderTopWidth: i ? 1 : 0, borderTopColor: colors.border, gap: space[3] }} accessible accessibilityLabel={`${s.key}: ${s.value}`}>
                  <Text variant="bodySm" color={colors.textMuted} style={{ width: '40%' }}>
                    {s.key}
                  </Text>
                  <Text variant="bodySm" style={{ flex: 1 }}>
                    {s.value}
                  </Text>
                </View>
              ))}
            </Card>
          </View>
        ) : null}

        {summary?.reviewCount || reviews.reviews.length ? (
          <View style={{ padding: space[4], gap: space[3] }}>
            <Text variant="headingSm" accessibilityRole="header">
              Reviews
            </Text>
            {reviews.reviews.slice(0, 5).map((r) => (
              <Card key={r.id} style={{ gap: space[1] }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <StarRow value={r.rating} size={14} />
                  <Text variant="tiny" color={colors.textMuted}>
                    {formatDate(r.createdAt)}
                  </Text>
                </View>
                {r.title ? (
                  <Text variant="bodySm" weight="semibold">
                    {r.title}
                  </Text>
                ) : null}
                <Text variant="bodySm" color={colors.textSecondary}>
                  {r.comment}
                </Text>
                <Text variant="tiny" color={colors.textMuted}>
                  {r.authorName ?? 'Verified parent'}
                  {r.isVerifiedPurchase ? ' · Verified purchase' : ''}
                </Text>
              </Card>
            ))}
            {reviews.hasNextPage || reviews.reviews.length > 5 ? <Button title="See all reviews" variant="outline" onPress={() => router.push({ pathname: '/products/[slug]/reviews', params: { slug: product.slug, id: product.id, name: g.name } })} /> : null}
            <Button title="Write a review" variant="ghost" onPress={() => router.push({ pathname: '/products/[slug]/review', params: { slug: product.slug, id: product.id, name: g.name } })} />
          </View>
        ) : null}

        <ProductRail title="Frequently bought together" products={rails.together} />
        <ProductRail title="Complete the set" products={rails.accessories} />
        <ProductRail title="You may also like" products={rails.related} />
        <ProductRail title="Next step up" subtitle="For when they're ready for more" products={rails.ageProgression} />
        <ProductRail title="Recently viewed" products={query.data?.recentlyViewed} />
      </ScrollView>

      {/* Sticky buy bar */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: insets.bottom + space[3], backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
        <IconButton name={wishlistItem ? 'heart' : 'heart-outline'} color={wishlistItem ? colors.error : colors.text} tone="filled" accessibilityLabel={wishlistItem ? 'Remove from wishlist' : 'Save to wishlist'} onPress={() => selected && toggleWishlist.mutate({ variantId: selected.id, itemId: wishlistItem?.id, productId: product.id })} />
        <Button title={inStock ? 'Add to cart' : 'Out of stock'} variant="outline" onPress={onAdd} disabled={!inStock} loading={addToCart.isPending} style={{ flex: 1 }} />
        <Button title="Buy now" onPress={onBuyNow} disabled={!inStock} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
});
