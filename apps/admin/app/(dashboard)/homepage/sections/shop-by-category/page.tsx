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
        className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-muted hover:ring-2 hover:ring-primary disabled:opacity-60"
        aria-label={`Change image for ${category.name}`}
        title="Upload or choose from gallery"
      >
        {category.imageUrl ? (
          <Image
            src={category.imageUrl}
            alt=""
            fill
            className="object-contain p-1"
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

  const { control, handleSubmit, reset } = useForm<SettingsForm>({
    defaultValues: {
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
            <div className="grid grid-cols-3 gap-3">
              <FormInput
                control={control}
                name="desktopColumns"
                label="Desktop cols"
                type="number"
              />
              <FormInput
                control={control}
                name="tabletColumns"
                label="Tablet cols"
                type="number"
              />
              <FormInput
                control={control}
                name="mobileColumns"
                label="Mobile cols"
                type="number"
              />
            </div>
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
            <p className="mb-3 text-xs text-muted-foreground">
              Image size: <strong>1000×1000 px</strong> transparent PNG/WebP (subject ~70–80% of
              canvas).
            </p>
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
      </form>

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
