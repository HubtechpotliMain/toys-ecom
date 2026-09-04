'use client';

import { useMemo } from 'react';
import type { ProductViewVariant } from '@repo/types';
import { cn } from '@/lib/utils';

const COLOR_HEX: Record<string, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  black: '#1e1e1e',
  white: '#f5f5f5',
  pink: '#ec4899',
  orange: '#f97316',
  purple: '#a855f7',
  brown: '#92400e',
  gray: '#6b7280',
  grey: '#6b7280',
  navy: '#1e3a5f',
  beige: '#d4b896',
  maroon: '#800000',
  gold: '#d4a017',
  silver: '#c0c0c0',
  cream: '#fffdd0',
};

function colorHex(value: string): string | null {
  const lower = value.toLowerCase().trim();
  for (const [name, hex] of Object.entries(COLOR_HEX)) {
    if (lower.includes(name)) return hex;
  }
  return null;
}

function isColorOption(code: string): boolean {
  return /^colou?r$/i.test(code);
}

interface OptionAxis {
  code: string;
  label: string;
  values: string[];
}

export function extractOptions(variants: ProductViewVariant[]): OptionAxis[] {
  const optionMap = new Map<string, Set<string>>();
  for (const v of variants) {
    for (const [key, val] of Object.entries(v.attributes)) {
      if (key === 'custom') continue;
      if (!optionMap.has(key)) optionMap.set(key, new Set());
      optionMap.get(key)!.add(val);
    }
  }
  return Array.from(optionMap.entries()).map(([code, vals]) => ({
    code,
    label: code.charAt(0).toUpperCase() + code.slice(1),
    values: Array.from(vals),
  }));
}

export function resolveVariant(
  variants: ProductViewVariant[],
  selections: Record<string, string>,
): ProductViewVariant | undefined {
  return variants.find((v) =>
    Object.entries(selections).every(([k, val]) => v.attributes[k] === val),
  );
}

export function getAvailableValues(
  variants: ProductViewVariant[],
  optionCode: string,
  selections: Record<string, string>,
): Map<string, { available: boolean; inStock: boolean }> {
  const result = new Map<string, { available: boolean; inStock: boolean }>();
  const otherSelections = Object.entries(selections).filter(([k]) => k !== optionCode);

  for (const v of variants) {
    const value = v.attributes[optionCode];
    if (!value) continue;
    const matchesOthers = otherSelections.every(([k, val]) => v.attributes[k] === val);
    if (!matchesOthers) continue;

    const existing = result.get(value);
    const vInStock = Boolean(v.inventory?.inStock);
    result.set(value, {
      available: true,
      inStock: existing?.inStock || vInStock,
    });
  }
  return result;
}

interface VariantSelectorProps {
  variants: ProductViewVariant[];
  selections: Record<string, string>;
  onSelect: (optionCode: string, value: string) => void;
}

export function VariantSelector({ variants, selections, onSelect }: VariantSelectorProps) {
  const options = useMemo(() => extractOptions(variants), [variants]);

  // A single-valued axis is not a choice — rendering "Colour — Red" with one
  // swatch the shopper cannot change is UI that asks for a decision already
  // made for them.
  const choosable = options.filter((o) => o.values.length > 1);
  if (choosable.length === 0) return null;

  return (
    <div className="space-y-4">
      {choosable.map((option) => {
        const availability = getAvailableValues(variants, option.code, selections);
        const isColor = isColorOption(option.code);
        const selected = selections[option.code];

        return (
          <div key={option.code}>
            <p className="mb-2 text-sm font-medium text-surface-ink">
              {option.label}
              {/* The chosen value is named in text, never signalled by the
                  swatch ring alone — colour is not an accessible channel. */}
              {selected && (
                <span className="ml-1.5 font-normal text-surface-ink-muted">
                  — {selected}
                </span>
              )}
            </p>
            <div
              className="-mx-1 flex flex-wrap gap-2 overflow-x-auto px-1 py-1"
              role="group"
              aria-label={option.label}
            >
              {option.values.map((value) => {
                const info = availability.get(value);
                const disabled = !info?.inStock;
                const isSelected = selected === value;
                const hex = isColor ? colorHex(value) : null;

                if (isColor && hex) {
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={disabled}
                      onClick={() => onSelect(option.code, value)}
                      aria-label={`${value}${disabled ? ' (out of stock)' : ''}`}
                      aria-pressed={isSelected}
                      className={cn(
                        'relative h-9 w-9 rounded-full border transition-all disabled:cursor-not-allowed disabled:opacity-30',
                        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-2',
                        isSelected
                          ? 'border-surface-ink ring-2 ring-surface-ink ring-offset-2'
                          : 'border-surface-ink/20 hover:border-surface-ink/50',
                      )}
                    >
                      <span
                        className="absolute inset-[3px] rounded-full"
                        style={{ backgroundColor: hex }}
                      />
                      {disabled && (
                        <span className="absolute inset-0 flex items-center justify-center">
                          <span className="block h-[1px] w-8 rotate-45 bg-surface-ink/40" />
                        </span>
                      )}
                    </button>
                  );
                }

                return (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSelect(option.code, value)}
                    className={cn(
                      'min-h-11 rounded-sm border px-3.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                      isSelected
                        ? 'border-surface-ink bg-surface-ink text-white'
                        : 'border-surface-ink/15 bg-white text-surface-ink hover:border-surface-ink/40',
                    )}
                  >
                    {value}
                    {disabled && ' (OOS)'}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
