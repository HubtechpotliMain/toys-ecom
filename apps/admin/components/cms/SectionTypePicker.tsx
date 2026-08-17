'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { SECTION_IMAGE_SPECS, type SectionImageSpec } from '@/lib/section-image-specs';

const REQUIREMENT_BADGE: Record<SectionImageSpec['imageRequired'], { label: string; className: string }> = {
  required: { label: '🖼 Image required', className: 'bg-orange-50 text-orange-700 border-orange-200' },
  optional: { label: '🖼 Image optional', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  not_required: { label: '✓ No image needed', className: 'bg-gray-50 text-gray-500 border-gray-200' },
};

interface SectionTypePickerProps {
  value: string;
  onChange: (type: string) => void;
}

export function SectionTypePicker({ value, onChange }: SectionTypePickerProps) {
  const [search, setSearch] = useState('');

  const filtered = search
    ? SECTION_IMAGE_SPECS.filter(
        (s) =>
          s.label.toLowerCase().includes(search.toLowerCase()) ||
          s.description.toLowerCase().includes(search.toLowerCase()) ||
          s.tags.some((t) => t.includes(search.toLowerCase())),
      )
    : SECTION_IMAGE_SPECS;

  return (
    <div className="space-y-3">
      {/* Search */}
      <div className="relative">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <input
          type="search"
          placeholder="Search section types…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>

      {/* Grid of type cards */}
      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No section types match &ldquo;{search}&rdquo;</p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {filtered.map((spec) => {
            const badge = REQUIREMENT_BADGE[spec.imageRequired];
            const selected = value === spec.type;
            return (
              <button
                key={spec.type}
                type="button"
                onClick={() => onChange(spec.type)}
                className={cn(
                  'flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-all hover:border-primary hover:bg-primary/5',
                  selected
                    ? 'border-primary bg-primary/10 ring-2 ring-primary ring-offset-1'
                    : 'border-border bg-card',
                )}
              >
                <span className="text-2xl leading-none">{spec.icon}</span>
                <span className="text-sm font-semibold leading-tight">{spec.label}</span>
                <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                  {spec.description}
                </span>
                <span
                  className={cn(
                    'mt-auto self-start rounded border px-2 py-0.5 text-[10px] font-medium leading-tight',
                    badge.className,
                  )}
                >
                  {badge.label}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
