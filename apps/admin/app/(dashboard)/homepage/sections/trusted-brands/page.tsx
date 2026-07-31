'use client';

import { useEffect, useMemo, useState } from 'react';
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
import { ArrowLeft, GripVertical } from 'lucide-react';
import type { AdminTrustedBrandsPayload, TrustedBrandsConfig } from '@repo/types';
import { DEFAULT_TRUSTED_BRANDS_CONFIG } from '@repo/types';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { FormCheckbox, FormInput, FormTextarea } from '@/components/forms';
import { homepageApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { getQueryClient } from '@/lib/query-client';

type SettingsForm = TrustedBrandsConfig;

interface BrandRow {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  selectedRow: 0 | 1 | 2;
}

function SortableBrandRow({
  brand,
  onSetRow,
}: {
  brand: BrandRow;
  onSetRow: (id: string, row: 0 | 1 | 2) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: brand.id,
    disabled: brand.selectedRow === 0,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-2 rounded-md border bg-background px-3 py-2 ${
        isDragging ? 'opacity-70 shadow-soft' : ''
      } ${brand.selectedRow ? 'border-joy-300' : 'border-border/60'}`}
    >
      <button
        type="button"
        className="cursor-grab touch-none text-muted-foreground disabled:cursor-not-allowed disabled:opacity-30"
        disabled={brand.selectedRow === 0}
        aria-label={`Reorder ${brand.name}`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <span className="min-w-0 flex-1 truncate text-sm font-medium">{brand.name}</span>
      <select
        className="h-8 rounded-md border bg-background px-2 text-xs"
        value={brand.selectedRow}
        onChange={(e) => onSetRow(brand.id, Number(e.target.value) as 0 | 1 | 2)}
      >
        <option value={0}>Hidden</option>
        <option value={1}>Row 1 →</option>
        <option value={2}>Row 2 ←</option>
      </select>
      <Link
        href={`/brands/${brand.id}/edit`}
        className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:underline"
      >
        Edit
      </Link>
    </li>
  );
}

export default function TrustedBrandsAdminPage() {
  const queryClient = getQueryClient();
  const [brands, setBrands] = useState<BrandRow[]>([]);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.homepage.trustedBrands,
    queryFn: async () => {
      const res = await homepageApi.getTrustedBrands();
      return res.data as AdminTrustedBrandsPayload;
    },
  });

  const { control, handleSubmit, reset } = useForm<SettingsForm>({
    defaultValues: DEFAULT_TRUSTED_BRANDS_CONFIG,
  });

  useEffect(() => {
    if (!data) return;
    reset(data.config);
    setBrands(
      data.brands.map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        logoUrl: b.logoUrl,
        selectedRow: b.selectedRow,
      })),
    );
  }, [data, reset]);

  const row1Ids = useMemo(
    () => brands.filter((b) => b.selectedRow === 1).map((b) => b.id),
    [brands],
  );
  const row2Ids = useMemo(
    () => brands.filter((b) => b.selectedRow === 2).map((b) => b.id),
    [brands],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const saveMutation = useMutation({
    mutationFn: (config: SettingsForm) =>
      homepageApi.updateTrustedBrands({
        config: {
          ...config,
          speedSeconds: Number(config.speedSeconds),
          gap: Number(config.gap),
          cardWidth: Number(config.cardWidth),
        },
        row1BrandIds: row1Ids,
        row2BrandIds: row2Ids,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.trustedBrands });
      queryClient.invalidateQueries({ queryKey: queryKeys.homepage.config });
    },
  });

  const onDragEnd = (event: DragEndEvent, row: 1 | 2) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setBrands((prev) => {
      const ids = prev.filter((b) => b.selectedRow === row).map((b) => b.id);
      const oldIndex = ids.indexOf(String(active.id));
      const newIndex = ids.indexOf(String(over.id));
      if (oldIndex < 0 || newIndex < 0) return prev;
      const nextOrder = arrayMove(ids, oldIndex, newIndex);
      const orderMap = new Map(nextOrder.map((id, i) => [id, i]));
      return [...prev].sort((a, b) => {
        if (a.selectedRow !== row && b.selectedRow !== row) return 0;
        if (a.selectedRow !== row) return 1;
        if (b.selectedRow !== row) return -1;
        return (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0);
      });
    });
  };

  const setRow = (id: string, selectedRow: 0 | 1 | 2) => {
    setBrands((prev) => prev.map((b) => (b.id === id ? { ...b, selectedRow } : b)));
  };

  if (isError) {
    return (
      <>
        <PageHeader title="Trusted Brands" />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    );
  }

  const row1 = brands.filter((b) => b.selectedRow === 1);
  const row2 = brands.filter((b) => b.selectedRow === 2);
  const hidden = brands.filter((b) => b.selectedRow === 0);

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/homepage">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Homepage
        </Link>
      </Button>
      <PageHeader
        title="Trusted Brands Junction"
        description="Dual-row premium brand marquee — cream/gold theme, scroll settings, and brand cards."
        actions={
          <Button
            onClick={handleSubmit((config) => saveMutation.mutate(config))}
            disabled={saveMutation.isPending || isLoading}
          >
            {saveMutation.isPending ? 'Saving…' : 'Save section'}
          </Button>
        }
      />

      <form className="grid gap-6 lg:grid-cols-2" onSubmit={handleSubmit((c) => saveMutation.mutate(c))}>
        <Card>
          <CardHeader>
            <CardTitle>Section settings</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <FormCheckbox control={control} name="enabled" label="Enabled on homepage" />
            <FormInput control={control} name="heading" label="Heading" />
            <FormTextarea control={control} name="subtitle" label="Subtitle" />
            <FormCheckbox control={control} name="dualRow" label="Dual rows (opposite scroll)" />
            <FormInput control={control} name="speedSeconds" label="Speed (seconds)" type="number" />
            <FormInput control={control} name="gap" label="Gap (px)" type="number" />
            <FormInput control={control} name="cardWidth" label="Card width (px)" type="number" />
            <FormCheckbox control={control} name="pauseOnHover" label="Pause on hover" />
            <FormCheckbox control={control} name="showBadge" label="Show category badges" />
            <FormCheckbox control={control} name="showCta" label="Show Explore CTA on hover" />
            <FormCheckbox control={control} name="showDecorations" label="Show decorations" />
            <FormInput control={control} name="padding" label="Padding classes" />
            <FormInput control={control} name="theme" label="Theme (cream / light / yellow / dark)" />
            <FormInput control={control} name="row1Direction" label="Row 1 direction (left/right)" />
            <FormInput control={control} name="row2Direction" label="Row 2 direction (left/right)" />
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Row 1 (scroll left →)</CardTitle>
            </CardHeader>
            <CardContent>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={(e) => onDragEnd(e, 1)}
              >
                <SortableContext items={row1.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                  <ul className="space-y-2">
                    {row1.map((brand) => (
                      <SortableBrandRow key={brand.id} brand={brand} onSetRow={setRow} />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
              {!row1.length ? <p className="text-sm text-muted-foreground">No brands in row 1.</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Row 2 (scroll ← right)</CardTitle>
            </CardHeader>
            <CardContent>
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={(e) => onDragEnd(e, 2)}
              >
                <SortableContext items={row2.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                  <ul className="space-y-2">
                    {row2.map((brand) => (
                      <SortableBrandRow key={brand.id} brand={brand} onSetRow={setRow} />
                    ))}
                  </ul>
                </SortableContext>
              </DndContext>
              {!row2.length ? <p className="text-sm text-muted-foreground">No brands in row 2.</p> : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Available brands</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2">
                {hidden.map((brand) => (
                  <SortableBrandRow key={brand.id} brand={brand} onSetRow={setRow} />
                ))}
              </ul>
              {!hidden.length ? (
                <p className="text-sm text-muted-foreground">All active brands are assigned.</p>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </form>
    </>
  );
}
