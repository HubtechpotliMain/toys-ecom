'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { WIZARD_STEP_LABELS, type WizardStepId } from './wizard-config';

type PaletteItem = {
  id: string;
  label: string;
  group: string;
  onSelect: () => void;
};

export function WizardCommandPalette({
  open,
  onClose,
  steps,
  onJumpStep,
  brands,
  categories,
  collections,
  templates,
  onPickBrand,
  onPickCategory,
  onPickCollection,
  onPickTemplate,
}: {
  open: boolean;
  onClose: () => void;
  steps: WizardStepId[];
  onJumpStep: (id: WizardStepId) => void;
  brands: Array<{ id: string; name: string }>;
  categories: Array<{ id: string; name: string }>;
  collections: Array<{ id: string; name: string }>;
  templates: Array<{ id: string; name: string }>;
  onPickBrand?: (id: string) => void;
  onPickCategory?: (id: string) => void;
  onPickCollection?: (id: string) => void;
  onPickTemplate?: (id: string) => void;
}) {
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!open) setQ('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo(() => {
    const list: PaletteItem[] = [];
    for (const s of steps) {
      list.push({
        id: `step-${s}`,
        label: WIZARD_STEP_LABELS[s],
        group: 'Steps',
        onSelect: () => {
          onJumpStep(s);
          onClose();
        },
      });
    }
    for (const b of brands) {
      list.push({
        id: `brand-${b.id}`,
        label: b.name,
        group: 'Brand',
        onSelect: () => {
          onPickBrand?.(b.id);
          onClose();
        },
      });
    }
    for (const c of categories) {
      list.push({
        id: `cat-${c.id}`,
        label: c.name,
        group: 'Category',
        onSelect: () => {
          onPickCategory?.(c.id);
          onClose();
        },
      });
    }
    for (const c of collections) {
      list.push({
        id: `col-${c.id}`,
        label: c.name,
        group: 'Collection',
        onSelect: () => {
          onPickCollection?.(c.id);
          onClose();
        },
      });
    }
    for (const t of templates) {
      list.push({
        id: `tpl-${t.id}`,
        label: t.name,
        group: 'Template',
        onSelect: () => {
          onPickTemplate?.(t.id);
          onClose();
        },
      });
    }
    const needle = q.trim().toLowerCase();
    if (!needle) return list.slice(0, 40);
    return list.filter((i) => i.label.toLowerCase().includes(needle) || i.group.toLowerCase().includes(needle)).slice(0, 40);
  }, [steps, brands, categories, collections, templates, q, onJumpStep, onClose, onPickBrand, onPickCategory, onPickCollection, onPickTemplate]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/40 p-4 pt-[12vh]" role="dialog" aria-modal>
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-border bg-background shadow-xl">
        <div className="border-b border-border p-2">
          <Input
            autoFocus
            placeholder="Search steps, brand, category, collection, template…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <ul className="max-h-80 overflow-y-auto p-1">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm hover:bg-muted/70"
                onClick={item.onSelect}
              >
                <span>{item.label}</span>
                <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{item.group}</span>
              </button>
            </li>
          ))}
          {!items.length ? <li className="px-3 py-6 text-center text-sm text-muted-foreground">No matches</li> : null}
        </ul>
        <div className="flex justify-end border-t border-border p-2">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}
