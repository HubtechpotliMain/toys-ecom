'use client';

import { useQuery } from '@tanstack/react-query';
import type { SiteChromeDestinationType } from '@repo/types';
import { policyPublicPath } from '@repo/types';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { cmsExperienceApi, blogsApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';

export interface InternalLinkValue {
  destinationType: SiteChromeDestinationType;
  resourceId?: string;
  href?: string;
  label: string;
}

interface InternalLinkPickerProps {
  value: InternalLinkValue;
  onChange: (value: InternalLinkValue) => void;
}

const DESTINATION_LABELS: Record<SiteChromeDestinationType, string> = {
  policy: 'Policy',
  page: 'Page',
  blog: 'Blog',
  category: 'Category',
  product: 'Product',
  external: 'External URL',
};

export function InternalLinkPicker({ value, onChange }: InternalLinkPickerProps) {
  const { data: policies } = useQuery({
    queryKey: queryKeys.cms.policies.list({}),
    queryFn: async () => {
      const res = await cmsExperienceApi.listPolicies();
      return (res.data ?? []) as Array<{ id: string; title: string; slug: string }>;
    },
    enabled: value.destinationType === 'policy',
  });

  const { data: pages } = useQuery({
    queryKey: queryKeys.cms.pages.list({}),
    queryFn: async () => {
      const res = await cmsExperienceApi.listPages({ limit: 200 });
      return (res.data ?? []) as Array<{ id: string; title: string; slug: string }>;
    },
    enabled: value.destinationType === 'page',
  });

  const { data: blogs } = useQuery({
    queryKey: queryKeys.blogs.list({}),
    queryFn: async () => {
      const res = await blogsApi.list();
      return (res.data ?? []) as Array<{ id: string; title: string; slug: string }>;
    },
    enabled: value.destinationType === 'blog',
  });

  const type = value.destinationType;

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <Label>Link label</Label>
        <Input
          value={value.label}
          onChange={(e) => onChange({ ...value, label: e.target.value })}
          placeholder="Privacy Policy"
        />
      </div>
      <div className="space-y-1">
        <Label>Destination</Label>
        <select
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
          value={type}
          onChange={(e) =>
            onChange({
              ...value,
              destinationType: e.target.value as SiteChromeDestinationType,
              resourceId: undefined,
              href: e.target.value === 'external' ? value.href ?? '' : undefined,
            })
          }
        >
          {(Object.keys(DESTINATION_LABELS) as SiteChromeDestinationType[]).map((t) => (
            <option key={t} value={t}>
              {DESTINATION_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {type === 'external' ? (
        <div className="space-y-1">
          <Label>URL</Label>
          <Input
            value={value.href ?? ''}
            onChange={(e) => onChange({ ...value, href: e.target.value })}
            placeholder="https:// or /path"
          />
        </div>
      ) : type === 'policy' ? (
        <div className="space-y-1">
          <Label>Policy</Label>
          <select
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={value.resourceId ?? ''}
            onChange={(e) => onChange({ ...value, resourceId: e.target.value })}
          >
            <option value="">Select policy…</option>
            {(policies ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({policyPublicPath(p.slug)})
              </option>
            ))}
          </select>
        </div>
      ) : type === 'page' ? (
        <div className="space-y-1">
          <Label>Page</Label>
          <select
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={value.resourceId ?? ''}
            onChange={(e) => onChange({ ...value, resourceId: e.target.value })}
          >
            <option value="">Select page…</option>
            {(pages ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} (/pages/{p.slug})
              </option>
            ))}
          </select>
        </div>
      ) : type === 'blog' ? (
        <div className="space-y-1">
          <Label>Blog post</Label>
          <select
            className="w-full rounded-md border bg-background px-3 py-2 text-sm"
            value={value.resourceId ?? ''}
            onChange={(e) => onChange({ ...value, resourceId: e.target.value })}
          >
            <option value="">Select blog…</option>
            {(blogs ?? []).map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} (/blog/{b.slug})
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="space-y-1">
          <Label>Resource ID</Label>
          <Input
            value={value.resourceId ?? ''}
            onChange={(e) => onChange({ ...value, resourceId: e.target.value })}
            placeholder={`${type} ID`}
          />
        </div>
      )}
    </div>
  );
}
