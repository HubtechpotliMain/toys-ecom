'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BANNER_ANIMATIONS,
  BANNER_LAYOUTS,
  BANNER_LINK_TYPES,
  BANNER_POSITIONS,
  DEFAULT_SLIDER_SETTINGS,
  type BannerItemDto,
  type BannerSlotDto,
} from '@repo/types';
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
import { GripVertical, Monitor, Smartphone, Tablet, Trash2, Upload } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { FileUpload } from '@repo/ui/file-upload';
import { FormCheckbox, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { mediaApi } from '@/lib/api';

const POSITION_OPTIONS = BANNER_POSITIONS.map((p) => ({
  value: p,
  label: p
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' '),
}));

const LAYOUT_OPTIONS = BANNER_LAYOUTS.map((l) => ({
  value: l,
  label: l
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' '),
}));

const itemSchema = z.object({
  id: z.string().optional(),
  title: z.string().optional(),
  subtitle: z.string().optional(),
  description: z.string().optional(),
  badge: z.string().optional(),
  offerTag: z.string().optional(),
  discountLabel: z.string().optional(),
  desktopImageUrl: z.string().min(1, 'Desktop image required'),
  tabletImageUrl: z.string().optional(),
  mobileImageUrl: z.string().optional(),
  desktopAssetId: z.string().optional(),
  tabletAssetId: z.string().optional(),
  mobileAssetId: z.string().optional(),
  button1Text: z.string().optional(),
  button1Link: z.string().optional(),
  button2Text: z.string().optional(),
  button2Link: z.string().optional(),
  linkType: z.enum(BANNER_LINK_TYPES).default('custom'),
  linkUrl: z.string().optional(),
  openInNewTab: z.boolean().default(false),
  textColor: z.string().optional(),
  overlayColor: z.string().optional(),
  overlayOpacity: z.coerce.number().min(0).max(1).optional(),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  verticalAlign: z.enum(['top', 'center', 'bottom']).default('center'),
  ctaStyle: z.enum(['primary', 'secondary', 'outline', 'ghost']).default('primary'),
  animation: z.enum(BANNER_ANIMATIONS).default('fade'),
  status: z.enum(['active', 'inactive']).default('active'),
  startsAt: z.string().optional(),
  endsAt: z.string().optional(),
  sortOrder: z.coerce.number().int().default(0),
});

export const bannerSlotFormSchema = z.object({
  name: z.string().min(1, 'Name is required').max(255),
  position: z.enum(BANNER_POSITIONS),
  customPosition: z.coerce.number().int().nullable().optional(),
  layout: z.enum(BANNER_LAYOUTS),
  priority: z.coerce.number().int().default(0),
  sortOrder: z.coerce.number().int().default(0),
  status: z.enum(['active', 'inactive']),
  enableTrainSync: z.boolean(),
  delayAfterTrainMs: z.union([
    z.literal(0),
    z.literal(500),
    z.literal(1000),
    z.literal(2000),
    z.coerce.number(),
  ]),
  deviceDesktop: z.boolean(),
  deviceTablet: z.boolean(),
  deviceMobile: z.boolean(),
  userType: z.enum(['all', 'guest', 'logged_in']),
  country: z.string().optional(),
  autoplay: z.boolean(),
  loop: z.boolean(),
  delay: z.coerce.number().int().min(1000).max(30000),
  transitionSpeed: z.coerce.number().int().min(100).max(3000),
  pagination: z.boolean(),
  navigation: z.boolean(),
  touchSwipe: z.boolean(),
  pauseOnHover: z.boolean(),
  keyboard: z.boolean(),
  items: z.array(itemSchema).default([]),
});

export type BannerSlotFormValues = z.infer<typeof bannerSlotFormSchema>;

export const DEFAULT_BANNER_SLOT_FORM: BannerSlotFormValues = {
  name: '',
  position: 'hero',
  customPosition: null,
  layout: 'single',
  priority: 0,
  sortOrder: 0,
  status: 'active',
  enableTrainSync: false,
  delayAfterTrainMs: 0,
  deviceDesktop: true,
  deviceTablet: true,
  deviceMobile: true,
  userType: 'all',
  country: '',
  autoplay: DEFAULT_SLIDER_SETTINGS.autoplay,
  loop: DEFAULT_SLIDER_SETTINGS.loop,
  delay: DEFAULT_SLIDER_SETTINGS.delay,
  transitionSpeed: DEFAULT_SLIDER_SETTINGS.transitionSpeed,
  pagination: DEFAULT_SLIDER_SETTINGS.pagination,
  navigation: DEFAULT_SLIDER_SETTINGS.navigation,
  touchSwipe: DEFAULT_SLIDER_SETTINGS.touchSwipe,
  pauseOnHover: DEFAULT_SLIDER_SETTINGS.pauseOnHover,
  keyboard: DEFAULT_SLIDER_SETTINGS.keyboard,
  items: [],
};

function toFormValues(slot?: BannerSlotDto | null): BannerSlotFormValues {
  if (!slot) return DEFAULT_BANNER_SLOT_FORM;
  const slider = { ...DEFAULT_SLIDER_SETTINGS, ...(slot.sliderSettings as object) } as typeof DEFAULT_SLIDER_SETTINGS;
  const device = {
    desktop: true,
    tablet: true,
    mobile: true,
    ...(slot.deviceVisibility as object),
  } as { desktop: boolean; tablet: boolean; mobile: boolean };
  const rules = {
    userType: 'all' as const,
    ...(slot.displayRules as object),
  } as { userType: 'all' | 'guest' | 'logged_in'; country?: string[] };

  return {
    name: slot.name,
    position: slot.position as BannerSlotFormValues['position'],
    customPosition: slot.customPosition,
    layout: slot.layout as BannerSlotFormValues['layout'],
    priority: slot.priority,
    sortOrder: slot.sortOrder,
    status: slot.status === 'inactive' ? 'inactive' : 'active',
    enableTrainSync: slot.enableTrainSync,
    delayAfterTrainMs: ([0, 500, 1000, 2000].includes(slot.delayAfterTrainMs)
      ? slot.delayAfterTrainMs
      : 0) as 0 | 500 | 1000 | 2000,
    deviceDesktop: device.desktop,
    deviceTablet: device.tablet,
    deviceMobile: device.mobile,
    userType: rules.userType ?? 'all',
    country: rules.country?.join(',') ?? '',
    autoplay: slider.autoplay,
    loop: slider.loop,
    delay: slider.delay,
    transitionSpeed: slider.transitionSpeed,
    pagination: slider.pagination,
    navigation: slider.navigation,
    touchSwipe: slider.touchSwipe,
    pauseOnHover: slider.pauseOnHover,
    keyboard: slider.keyboard,
    items: (slot.items ?? []).map((item: BannerItemDto, index) => ({
      id: item.id,
      title: item.title ?? '',
      subtitle: item.subtitle ?? '',
      description: item.description ?? '',
      badge: item.badge ?? '',
      offerTag: item.offerTag ?? '',
      discountLabel: item.discountLabel ?? '',
      desktopImageUrl: item.desktopImageUrl,
      tabletImageUrl: item.tabletImageUrl ?? '',
      mobileImageUrl: item.mobileImageUrl ?? '',
      desktopAssetId: item.desktopAssetId ?? '',
      tabletAssetId: item.tabletAssetId ?? '',
      mobileAssetId: item.mobileAssetId ?? '',
      button1Text: item.button1Text ?? '',
      button1Link: item.button1Link ?? '',
      button2Text: item.button2Text ?? '',
      button2Link: item.button2Link ?? '',
      linkType: (item.linkType as BannerSlotFormValues['items'][number]['linkType']) || 'custom',
      linkUrl: item.linkUrl ?? '',
      openInNewTab: item.openInNewTab,
      textColor: item.textColor ?? '',
      overlayColor: item.overlayColor ?? '',
      overlayOpacity: item.overlayOpacity ?? 0.35,
      textAlign: (item.textAlign as 'left' | 'center' | 'right') || 'center',
      verticalAlign: (item.verticalAlign as 'top' | 'center' | 'bottom') || 'center',
      ctaStyle: (item.ctaStyle as 'primary' | 'secondary' | 'outline' | 'ghost') || 'primary',
      animation: (item.animation as BannerSlotFormValues['items'][number]['animation']) || 'fade',
      status: item.status === 'inactive' ? 'inactive' : 'active',
      startsAt: item.startsAt ? item.startsAt.slice(0, 16) : '',
      endsAt: item.endsAt ? item.endsAt.slice(0, 16) : '',
      sortOrder: item.sortOrder ?? index,
    })),
  };
}

export function formValuesToSlotPayload(values: BannerSlotFormValues) {
  return {
    name: values.name,
    position: values.position,
    customPosition: values.position === 'custom' ? values.customPosition ?? 0 : null,
    layout: values.layout,
    priority: Number(values.priority) || 0,
    sortOrder: Number(values.sortOrder) || 0,
    status: values.status,
    enableTrainSync: values.enableTrainSync,
    delayAfterTrainMs: Number(values.delayAfterTrainMs) || 0,
    deviceVisibility: {
      desktop: values.deviceDesktop,
      tablet: values.deviceTablet,
      mobile: values.deviceMobile,
    },
    displayRules: {
      userType: values.userType,
      country: values.country
        ? values.country
            .split(',')
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean)
        : undefined,
    },
    sliderSettings: {
      autoplay: values.autoplay,
      loop: values.loop,
      delay: Number(values.delay) || 5000,
      transitionSpeed: Number(values.transitionSpeed) || 500,
      pagination: values.pagination,
      navigation: values.navigation,
      touchSwipe: values.touchSwipe,
      pauseOnHover: values.pauseOnHover,
      keyboard: values.keyboard,
    },
  };
}

export function formItemToPayload(item: BannerSlotFormValues['items'][number], index: number) {
  return {
    title: item.title || null,
    subtitle: item.subtitle || null,
    description: item.description || null,
    badge: item.badge || null,
    offerTag: item.offerTag || null,
    discountLabel: item.discountLabel || null,
    desktopImageUrl: item.desktopImageUrl,
    tabletImageUrl: item.tabletImageUrl || null,
    mobileImageUrl: item.mobileImageUrl || null,
    desktopAssetId: item.desktopAssetId || null,
    tabletAssetId: item.tabletAssetId || null,
    mobileAssetId: item.mobileAssetId || null,
    button1Text: item.button1Text || null,
    button1Link: item.button1Link || null,
    button2Text: item.button2Text || null,
    button2Link: item.button2Link || null,
    linkType: item.linkType,
    linkUrl: item.linkUrl || null,
    openInNewTab: item.openInNewTab,
    textColor: item.textColor || null,
    overlayColor: item.overlayColor || null,
    overlayOpacity: item.overlayOpacity ?? 0.35,
    textAlign: item.textAlign,
    verticalAlign: item.verticalAlign,
    ctaStyle: item.ctaStyle,
    animation: item.animation,
    status: item.status,
    startsAt: item.startsAt ? new Date(item.startsAt).toISOString() : null,
    endsAt: item.endsAt ? new Date(item.endsAt).toISOString() : null,
    sortOrder: index,
  };
}

type PreviewDevice = 'desktop' | 'tablet' | 'mobile';

function SortableItemShell({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };
  return (
    <div ref={setNodeRef} style={style} className="relative">
      <button
        type="button"
        className="absolute left-2 top-4 z-10 cursor-grab text-muted-foreground"
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="pl-8">{children}</div>
    </div>
  );
}

interface BannerSlotFormProps {
  defaultSlot?: BannerSlotDto | null;
  submitLabel: string;
  pending?: boolean;
  errorMessage?: string | null;
  onSubmit: (values: BannerSlotFormValues) => void | Promise<void>;
}

export function BannerSlotForm({
  defaultSlot,
  submitLabel,
  pending,
  errorMessage,
  onSubmit,
}: BannerSlotFormProps) {
  const [previewDevice, setPreviewDevice] = useState<PreviewDevice>('desktop');
  const [uploading, setUploading] = useState<string | null>(null);

  const form = useForm<BannerSlotFormValues>({
    resolver: zodResolver(bannerSlotFormSchema),
    defaultValues: toFormValues(defaultSlot),
  });

  const { control, handleSubmit, watch, setValue, reset, getValues } = form;
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'items' });

  useEffect(() => {
    reset(toFormValues(defaultSlot));
  }, [defaultSlot, reset]);

  const layout = watch('layout');
  const position = watch('position');
  const items = watch('items');
  const previewItem = items?.[0];

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const itemIds = useMemo(
    () => fields.map((f) => f.id),
    [fields],
  );

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = fields.findIndex((f) => f.id === active.id);
    const newIndex = fields.findIndex((f) => f.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(getValues('items'), oldIndex, newIndex);
    replace(next);
  };

  const uploadImage = async (
    file: File,
    index: number,
    field: 'desktopImageUrl' | 'tabletImageUrl' | 'mobileImageUrl',
    assetField: 'desktopAssetId' | 'tabletAssetId' | 'mobileAssetId',
  ) => {
    const key = `${index}-${field}`;
    setUploading(key);
    try {
      const res = await mediaApi.upload(file);
      const asset = res.data as { id?: string; publicUrl?: string } | undefined;
      if (asset?.publicUrl) {
        setValue(`items.${index}.${field}`, asset.publicUrl, { shouldDirty: true });
        if (asset.id) setValue(`items.${index}.${assetField}`, asset.id, { shouldDirty: true });
      }
    } finally {
      setUploading(null);
    }
  };

  const previewWidth =
    previewDevice === 'desktop' ? '100%' : previewDevice === 'tablet' ? '768px' : '390px';

  return (
    <form id="banner-slot-form" onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Slot settings</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <FormInput control={control} name="name" label="Name" required />
          <FormSelect control={control} name="position" label="Position" options={POSITION_OPTIONS} />
          {position === 'custom' ? (
            <FormInput control={control} name="customPosition" label="Custom position number" type="number" />
          ) : null}
          <FormSelect control={control} name="layout" label="Layout" options={LAYOUT_OPTIONS} />
          <FormInput control={control} name="priority" label="Priority" type="number" />
          <FormInput control={control} name="sortOrder" label="Sort order" type="number" />
          <FormSelect
            control={control}
            name="status"
            label="Status"
            options={[
              { value: 'active', label: 'Active' },
              { value: 'inactive', label: 'Inactive' },
            ]}
          />
          <FormSelect
            control={control}
            name="delayAfterTrainMs"
            label="Delay after train (ms)"
            options={[
              { value: '0', label: '0 ms' },
              { value: '500', label: '500 ms' },
              { value: '1000', label: '1000 ms' },
              { value: '2000', label: '2000 ms' },
            ]}
          />
          <FormCheckbox control={control} name="enableTrainSync" label="Enable train sync" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Display rules</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <FormCheckbox control={control} name="deviceDesktop" label="Desktop" />
          <FormCheckbox control={control} name="deviceTablet" label="Tablet" />
          <FormCheckbox control={control} name="deviceMobile" label="Mobile" />
          <FormSelect
            control={control}
            name="userType"
            label="User type"
            options={[
              { value: 'all', label: 'All users' },
              { value: 'guest', label: 'Guest only' },
              { value: 'logged_in', label: 'Logged in only' },
            ]}
          />
          <FormInput
            control={control}
            name="country"
            label="Countries (comma-separated ISO)"
            placeholder="IN,US"
          />
        </CardContent>
      </Card>

      {['slider', 'carousel', 'auto_scroll'].includes(layout) ? (
        <Card>
          <CardHeader>
            <CardTitle>Slider settings</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <FormCheckbox control={control} name="autoplay" label="Autoplay" />
            <FormCheckbox control={control} name="loop" label="Loop" />
            <FormCheckbox control={control} name="pagination" label="Pagination" />
            <FormCheckbox control={control} name="navigation" label="Navigation" />
            <FormCheckbox control={control} name="touchSwipe" label="Touch swipe" />
            <FormCheckbox control={control} name="pauseOnHover" label="Pause on hover" />
            <FormCheckbox control={control} name="keyboard" label="Keyboard navigation" />
            <FormInput control={control} name="delay" label="Delay (ms)" type="number" />
            <FormInput control={control} name="transitionSpeed" label="Transition speed (ms)" type="number" />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Banner items</CardTitle>
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              append({
                title: '',
                subtitle: '',
                desktopImageUrl: '',
                linkType: 'custom',
                openInNewTab: false,
                textAlign: 'center',
                verticalAlign: 'center',
                ctaStyle: 'primary',
                animation: 'fade',
                status: 'active',
                sortOrder: fields.length,
                overlayOpacity: 0.35,
              })
            }
          >
            Add item
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
              {fields.map((field, index) => (
                <SortableItemShell key={field.id} id={field.id}>
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between py-3">
                      <CardTitle className="text-base">Item {index + 1}</CardTitle>
                      <Button type="button" variant="ghost" size="icon" onClick={() => remove(index)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </CardHeader>
                    <CardContent className="grid gap-4 md:grid-cols-2">
                      <FormInput control={control} name={`items.${index}.title`} label="Title" />
                      <FormInput control={control} name={`items.${index}.subtitle`} label="Subtitle" />
                      <FormTextarea
                        control={control}
                        name={`items.${index}.description`}
                        label="Description"
                        className="md:col-span-2"
                      />
                      <FormInput control={control} name={`items.${index}.badge`} label="Badge" />
                      <FormInput control={control} name={`items.${index}.offerTag`} label="Offer tag" />
                      <FormInput control={control} name={`items.${index}.discountLabel`} label="Discount label" />
                      <FormSelect
                        control={control}
                        name={`items.${index}.status`}
                        label="Status"
                        options={[
                          { value: 'active', label: 'Active' },
                          { value: 'inactive', label: 'Inactive' },
                        ]}
                      />
                      <FormInput
                        control={control}
                        name={`items.${index}.startsAt`}
                        label="Start date"
                        type="datetime-local"
                      />
                      <FormInput
                        control={control}
                        name={`items.${index}.endsAt`}
                        label="End date"
                        type="datetime-local"
                      />

                      <div className="space-y-2 md:col-span-2">
                        <p className="text-sm font-medium">Desktop image</p>
                        {watch(`items.${index}.desktopImageUrl`) ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={watch(`items.${index}.desktopImageUrl`)}
                            alt=""
                            className="h-28 w-full rounded-md object-cover"
                          />
                        ) : null}
                        <FileUpload
                          accept="image/*"
                          onFiles={async (files) => {
                            const file = files[0];
                            if (file) await uploadImage(file, index, 'desktopImageUrl', 'desktopAssetId');
                          }}
                        />
                        {uploading === `${index}-desktopImageUrl` ? (
                          <p className="text-xs text-muted-foreground">
                            <Upload className="mr-1 inline h-3 w-3" /> Uploading…
                          </p>
                        ) : null}
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-medium">Tablet image</p>
                        <FileUpload
                          accept="image/*"
                          onFiles={async (files) => {
                            const file = files[0];
                            if (file) await uploadImage(file, index, 'tabletImageUrl', 'tabletAssetId');
                          }}
                        />
                      </div>
                      <div className="space-y-2">
                        <p className="text-sm font-medium">Mobile image</p>
                        <FileUpload
                          accept="image/*"
                          onFiles={async (files) => {
                            const file = files[0];
                            if (file) await uploadImage(file, index, 'mobileImageUrl', 'mobileAssetId');
                          }}
                        />
                      </div>

                      <FormSelect
                        control={control}
                        name={`items.${index}.linkType`}
                        label="Link type"
                        options={BANNER_LINK_TYPES.map((t) => ({ value: t, label: t }))}
                      />
                      <FormInput control={control} name={`items.${index}.linkUrl`} label="Link URL" />
                      <FormInput control={control} name={`items.${index}.button1Text`} label="Button 1 text" />
                      <FormInput control={control} name={`items.${index}.button1Link`} label="Button 1 link" />
                      <FormInput control={control} name={`items.${index}.button2Text`} label="Button 2 text" />
                      <FormInput control={control} name={`items.${index}.button2Link`} label="Button 2 link" />
                      <FormCheckbox control={control} name={`items.${index}.openInNewTab`} label="Open in new tab" />
                      <FormInput control={control} name={`items.${index}.textColor`} label="Text color" placeholder="#ffffff" />
                      <FormInput control={control} name={`items.${index}.overlayColor`} label="Overlay color" placeholder="#000000" />
                      <FormInput control={control} name={`items.${index}.overlayOpacity`} label="Overlay opacity" type="number" />
                      <FormSelect
                        control={control}
                        name={`items.${index}.textAlign`}
                        label="Text align"
                        options={[
                          { value: 'left', label: 'Left' },
                          { value: 'center', label: 'Center' },
                          { value: 'right', label: 'Right' },
                        ]}
                      />
                      <FormSelect
                        control={control}
                        name={`items.${index}.verticalAlign`}
                        label="Vertical align"
                        options={[
                          { value: 'top', label: 'Top' },
                          { value: 'center', label: 'Center' },
                          { value: 'bottom', label: 'Bottom' },
                        ]}
                      />
                      <FormSelect
                        control={control}
                        name={`items.${index}.ctaStyle`}
                        label="CTA style"
                        options={[
                          { value: 'primary', label: 'Primary' },
                          { value: 'secondary', label: 'Secondary' },
                          { value: 'outline', label: 'Outline' },
                          { value: 'ghost', label: 'Ghost' },
                        ]}
                      />
                      <FormSelect
                        control={control}
                        name={`items.${index}.animation`}
                        label="Animation"
                        options={BANNER_ANIMATIONS.map((a) => ({ value: a, label: a }))}
                      />
                    </CardContent>
                  </Card>
                </SortableItemShell>
              ))}
            </SortableContext>
          </DndContext>
          {fields.length === 0 ? (
            <p className="text-sm text-muted-foreground">No items yet. Add at least one creative.</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle>Preview</CardTitle>
          <div className="flex gap-1">
            <Button
              type="button"
              size="sm"
              variant={previewDevice === 'desktop' ? 'default' : 'outline'}
              onClick={() => setPreviewDevice('desktop')}
            >
              <Monitor className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant={previewDevice === 'tablet' ? 'default' : 'outline'}
              onClick={() => setPreviewDevice('tablet')}
            >
              <Tablet className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant={previewDevice === 'mobile' ? 'default' : 'outline'}
              onClick={() => setPreviewDevice('mobile')}
            >
              <Smartphone className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mx-auto overflow-hidden rounded-lg border bg-muted" style={{ width: previewWidth, maxWidth: '100%' }}>
            {previewItem?.desktopImageUrl || previewItem?.mobileImageUrl || previewItem?.tabletImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={
                  previewDevice === 'mobile'
                    ? previewItem.mobileImageUrl || previewItem.tabletImageUrl || previewItem.desktopImageUrl
                    : previewDevice === 'tablet'
                      ? previewItem.tabletImageUrl || previewItem.desktopImageUrl
                      : previewItem.desktopImageUrl
                }
                alt={previewItem.title || 'Preview'}
                className="aspect-[21/9] w-full object-cover"
              />
            ) : (
              <div className="flex aspect-[21/9] items-center justify-center text-sm text-muted-foreground">
                Add an image to preview
              </div>
            )}
            {previewItem?.title ? (
              <div className="p-4">
                <p className="font-semibold">{previewItem.title}</p>
                {previewItem.subtitle ? (
                  <p className="text-sm text-muted-foreground">{previewItem.subtitle}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {errorMessage ? <p className="text-sm text-destructive">{errorMessage}</p> : null}
      <Button type="submit" disabled={pending}>
        {pending ? 'Saving…' : submitLabel}
      </Button>
    </form>
  );
}
