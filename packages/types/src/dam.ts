import { z } from 'zod';

export const mediaAssetTypes = ['image', 'video', 'document', 'other'] as const;
export type MediaAssetType = (typeof mediaAssetTypes)[number];

export const mediaVariantTypes = ['thumbnail', 'small', 'medium', 'large', 'webp', 'avif', 'blur'] as const;
export type MediaVariantType = (typeof mediaVariantTypes)[number];

export const mediaListFilterSchema = z.object({
  q: z.string().optional(),
  folderId: z.string().uuid().optional(),
  collectionId: z.string().uuid().optional(),
  tag: z.string().optional(),
  mimeType: z.string().optional(),
  assetType: z.enum(mediaAssetTypes).optional(),
  isFavorite: z.coerce.boolean().optional(),
  trashed: z.coerce.boolean().optional(),
  createdBy: z.string().uuid().optional(),
  sort: z.enum(['created_at', 'filename', 'size', 'name']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(48),
});

export type MediaListFilter = z.infer<typeof mediaListFilterSchema>;

export interface MediaAssetItem {
  id: string;
  folderId: string | null;
  filename: string;
  originalFilename: string | null;
  url: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  durationMs: number | null;
  altText: string | null;
  caption: string | null;
  blurHash: string | null;
  isFavorite: boolean;
  assetType: MediaAssetType;
  status: string;
  tags: string[];
  variants: Array<{ type: string; url: string; width: number | null; height: number | null }>;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MediaFolderItem {
  id: string;
  parentId: string | null;
  name: string;
  path: string;
  color: string | null;
  icon: string | null;
  description: string | null;
  assetCount: number;
  childCount: number;
}

export interface MediaCollectionItem {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  coverUrl: string | null;
  assetCount: number;
}

export interface MediaStorageAnalytics {
  totalAssets: number;
  totalBytes: number;
  imageCount: number;
  videoCount: number;
  documentCount: number;
  unusedCount: number;
  trashedCount: number;
  estimatedCostUsd: number;
}

export interface MediaDuplicateGroup {
  phash: string;
  assets: Array<{ id: string; filename: string; url: string; createdAt: string }>;
}

export interface MediaAiSuggestion {
  altText?: string;
  /** The image is purely decorative: apply it as alt="" (Claude vision suggestion only). */
  altDecorative?: boolean;
  /** Image-quality issues the model saw (watermark, low_resolution, ...). */
  altIssues?: string[];
  altNote?: string;
  /** Which engine wrote the alt text. */
  altSource?: 'claude_vision' | 'openai_vision' | 'filename_only';
  caption?: string;
  seoFilename?: string;
  tags?: string[];
  accessibilityDescription?: string;
}

export interface MediaVersionItem {
  id: string;
  versionNumber: number;
  filename: string;
  url: string;
  sizeBytes: number;
  changeSummary: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface MediaUsageItem {
  entityType: string;
  entityId: string;
  field: string;
  label?: string;
}
