'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { ArrowLeft, GripVertical, ImageIcon } from 'lucide-react';
import type {
  AdminShopByCategoryPayload,
  ShopByCategoryConfig,
} from '@repo/types';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { FormCheckbox, FormInput, FormTextarea } from '@/components/forms';
import { MediaPicker } from '@/components/cms/media-picker';
import { CategoryImageGuide } from '@/components/categories/category-image-guide';
import { categoriesApi, homepageApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

type SettingsForm = ShopByCategoryConfig;

interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  productCount: number;
  selected: boolean;
}

function SortableCategoryRow({
  category,
  onToggle,
  onPickImage,
  imagePending,
}: {
  category: CategoryRow;
  onToggle: (id: string) => void;
  onPickImage: (id: string) => void;
  imagePending?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
    disabled: !category.selected,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 rounded-md border bg-background px-3 py-2 ${
        isDragging ? 'opacity-70 shadow-soft' : ''
      } ${category.selected ? 'border-joy-300' : 'border-border/60'}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground disabled:cursor-not-allowed disabled:opacity-30"
        aria-label={`Reorder ${category.name}`}
        disabled={!category.selected}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => onPickImage(category.id)}
        disabled={imagePending}
        className="relative aspect-[4/3] h-12 shrink-0 overflow-hidden rounded-md border bg-muted hover:ring-2 hover:ring-primary disabled:opacity-60"
        aria-label={`Change image for ${category.name}`}
        title="Upload or choose from gallery"
      >
        {category.imageUrl ? (
          <Image
            src={category.imageUrl}
            alt=""
            fill
            className="object-cover"
            unoptimized
          />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-muted-foreground">
            <ImageIcon className="h-4 w-4" />
          </span>
        )}
      </button>

      <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={category.selected}
          onChange={() => onToggle(category.id)}
          className="h-4 w-4 rounded border-input"
        />
        <span className="truncate font-medium">{category.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          ({category.productCount})
        </span>
      </label>

      <Link
        href={`/categories/${category.id}/edit`}
        className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:underline"
        onClick={(e) => e.stopPropagation()}
      >
        Edit
      </Link>
    </li>
  );
}

export default function ShopByCategoryAdminPage() {
  const queryClient = getQueryClient();
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [pickerCategoryId, setPickerCategoryId] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.homepage.shopByCategory,
    queryFn: async () => {
      const res = await homepageApi.getShopByCategory();
      return res.data as AdminShopByCategoryPayload;
    },
  });

  const [featuredPickerOpen, setFeaturedPickerOpen] = useState(false);

  const { control, handleSubmit, reset, watch, setValue } = useForm<SettingsForm>({
    defaultValues: {
      featuredImageUrl: '',
      enabled: true,
      heading: 'Shop by Category',
      subtitle: 'Choose your next destination and discover toys for every imagination.',
      maxCategories: 10,
      desktopColumns: 5,
      tabletColumns: 4,
      mobileColumns: 3,
      padding: 'py-16 md:py-24',
      background: 'bg-background',
    },
  });

  useEffect(() => {
    if (!data) return;
    reset(data.config);
    setCategories(
      data.categories.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        imageUrl: c.imageUrl,
        productCount: c.productCount,
        selected: c.selected,
      })),
    );
  }, [data, reset]);

  const featuredImageUrl = watch('featuredImageUrl') ?? '';
  const firstCategory = categories.find((c) => c.selected);

  function saveFeaturedImage(url: string) {
    setValue('featuredImageUrl', url, { shouldDirty: true });
    // Publish straight away so the picker result is never left unsaved.
    void handleSubmit((config) => saveMutation.mutate(config))();
  }

  const selectedIds = useMemo(
    () => categories.filter((c) => c.selected).map((c) => c.id),
    [categories],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const saveMutation = useMutation({
    mutationFn: (config: SettingsForm) =>
      homepageApi.updateShopByCategory({
        config: {
          ...config,
          maxCategories: Number(config.maxCategories),
          desktopColumns: Number(config.desktopColumns),
          tabletColumns: Number(config.tabletColumns),
          mobileColumns: Number(config.mobileColumns),
        },
        categoryIds: selectedIds.slice(0, Number(config.maxCategories) || 10),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.shopByCategory });
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.config });
    },
  });

  const imageMutation = useMutation({
    mutationFn: async ({
      categoryId,
      imageUrl,
    }: {
      categoryId: string;
      imageUrl: string;
    }) => {
      await categoriesApi.update(categoryId, { imageUrl: imageUrl || null });
      return { categoryId, imageUrl: imageUrl || null };
    },
    onSuccess: ({ categoryId, imageUrl }) => {
      setCategories((prev) =>
        prev.map((c) => (c.id === categoryId ? { ...c, imageUrl } : c)),
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.shopByCategory });
      queryClient.invalidateQueries({ queryKey: queryKeys.categories.all });
      setPickerCategoryId(null);
    },
  });

  function toggleCategory(id: string) {
    setCategories((prev) => {
      const next = prev.map((c) =>
        c.id === id ? { ...c, selected: !c.selected } : c,
      );
      const selected = next.filter((c) => c.selected);
      const unselected = next.filter((c) => !c.selected);
      return [...selected, ...unselected];
    });
  }

  function onDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setCategories((prev) => {
      const selected = prev.filter((c) => c.selected);
      const unselected = prev.filter((c) => !c.selected);
      const oldIndex = selected.findIndex((c) => c.id === active.id);
      const newIndex = selected.findIndex((c) => c.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return [...arrayMove(selected, oldIndex, newIndex), ...unselected];
    });
  }

  if (isError) {
    return (
      <>
        <PageHeader title="Shop by Category" description="Homepage section settings" />
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <PageHeader title="Shop by Category" description="Homepage section settings" />
        <div className="h-64 animate-pulse rounded-lg bg-muted" />
      </>
    );
  }

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/homepage">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Homepage
        </Link>
      </Button>
      <PageHeader
        title="Shop by Category"
        description="Control visibility, copy, layout, and which categories appear on the storefront."
      />

      <form
        onSubmit={handleSubmit((config) => saveMutation.mutate(config))}
        className="grid gap-6 lg:grid-cols-2"
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Section settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormCheckbox control={control} name="enabled" label="Enable section" />
            <FormInput control={control} name="heading" label="Heading" required />
            <FormTextarea control={control} name="subtitle" label="Subtitle" />
            <FormInput
              control={control}
              name="maxCategories"
              label="Maximum categories"
              type="number"
            />
            <p className="text-xs text-muted-foreground">
              Layout is automatic: the first selected category is the large featured tile, the
              rest flow into a 2 / 3 / 4 column grid on mobile / tablet / desktop.
            </p>
            <FormInput control={control} name="padding" label="Section padding (Tailwind)" />
            <FormInput
              control={control}
              name="background"
              label="Background (Tailwind class or token)"
            />
            <Button type="submit" disabled={saveMutation.isPending}>
              {saveMutation.isPending ? 'Saving…' : 'Save section'}
            </Button>
            {saveMutation.isSuccess && (
              <p className="text-sm text-success">Saved successfully.</p>
            )}
            {saveMutation.isError && (
              <p className="text-sm text-destructive">Could not save. Try again.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Categories</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              Select categories for the homepage. Click a thumbnail to upload from your computer
              or choose from the media gallery. Drag selected rows to set order.
            </p>
            <div className="mb-3">
              <CategoryImageGuide />
            </div>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext items={selectedIds} strategy={verticalListSortingStrategy}>
                <ul className="max-h-[32rem] space-y-2 overflow-y-auto rounded-md border p-3">
                  {categories.map((category) => (
                    <SortableCategoryRow
                      key={category.id}
                      category={category}
                      onToggle={toggleCategory}
                      onPickImage={setPickerCategoryId}
                      imagePending={
                        imageMutation.isPending &&
                        imageMutation.variables?.categoryId === category.id
                      }
                    />
                  ))}
                  {categories.length === 0 && (
                    <li className="py-8 text-center text-sm text-muted-foreground">
                      No active categories found.
                    </li>
                  )}
                </ul>
              </SortableContext>
            </DndContext>
            <p className="mt-3 text-xs text-muted-foreground">
              {selectedIds.length} selected
              {imageMutation.isError ? (
                <span className="ml-2 text-destructive">Image save failed — try again.</span>
              ) : null}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Featured tile photo (desktop)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              The first selected category
              {firstCategory ? (
                <>
                  {' '}
                  (<strong className="text-foreground">{firstCategory.name}</strong>)
                </>
              ) : null}{' '}
              is shown as a large, almost square tile on desktop. Upload a square photo for it
              here. If you leave this empty, its normal category image is used.
            </p>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="relative aspect-square w-full max-w-[14rem] shrink-0 overflow-hidden rounded-xl border bg-muted">
                {featuredImageUrl ? (
                  <Image
                    src={featuredImageUrl}
                    alt=""
                    fill
                    className="object-cover"
                    unoptimized
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-3 text-center text-muted-foreground">
                    <ImageIcon className="h-10 w-10" />
                    <span className="text-xs">Using the normal category image</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={saveMutation.isPending}
                  onClick={() => setFeaturedPickerOpen(true)}
                >
                  {featuredImageUrl ? 'Replace photo' : 'Upload / choose photo'}
                </Button>
                {featuredImageUrl ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={saveMutation.isPending}
                    onClick={() => saveFeaturedImage('')}
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
            </div>

            <CategoryImageGuide kind="featured" imageUrl={featuredImageUrl || null} />
          </CardContent>
        </Card>
      </form>

      <MediaPicker
        open={featuredPickerOpen}
        onOpenChange={setFeaturedPickerOpen}
        title="Featured tile photo"
        onSelect={(asset) => {
          saveFeaturedImage(asset.url);
          setFeaturedPickerOpen(false);
        }}
      />

      <MediaPicker
        open={Boolean(pickerCategoryId)}
        onOpenChange={(open) => {
          if (!open) setPickerCategoryId(null);
        }}
        title="Category image"
        usage={
          pickerCategoryId
            ? {
                entityType: 'category',
                entityId: pickerCategoryId,
                field: 'imageUrl',
              }
            : undefined
        }
        onSelect={(asset) => {
          if (!pickerCategoryId) return;
          imageMutation.mutate({
            categoryId: pickerCategoryId,
            imageUrl: asset.url,
          });
        }}
      />
    </>
  );
}
