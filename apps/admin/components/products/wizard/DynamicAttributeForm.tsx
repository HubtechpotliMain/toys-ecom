'use client';

import { Input } from '@repo/ui/input';
import type { DynamicFormGroup } from '@repo/types';

/**
 * Renders attribute fields from DynamicFormSchema — no hardcoded field names.
 */
export function DynamicAttributeForm({
  groups,
  values,
  onChange,
}: {
  groups: DynamicFormGroup[];
  values: Record<string, unknown>;
  onChange: (attributeId: string, value: unknown, dataType: string) => void;
}) {
  if (!groups.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No attributes for this type/brand yet. Assign an attribute set in Catalog Management, or pick a template.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.code} className="space-y-3">
          <h3 className="text-sm font-semibold tracking-tight">{g.name}</h3>
          <div className="grid gap-4 md:grid-cols-2">
            {g.fields.map((f) => {
              const val = values[f.attributeId];
              return (
                <div key={f.attributeId} className="space-y-1.5">
                  <label className="text-xs font-medium">
                    {f.label}
                    {f.required ? <span className="text-red-600"> *</span> : null}
                    {f.unit ? <span className="text-muted-foreground"> ({f.unit})</span> : null}
                  </label>
                  {f.dataType === 'boolean' ? (
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) => onChange(f.attributeId, e.target.checked, f.dataType)}
                      />
                      Yes
                    </label>
                  ) : f.dataType === 'select' ? (
                    <select
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={String(val ?? '')}
                      onChange={(e) => onChange(f.attributeId, e.target.value, f.dataType)}
                    >
                      <option value="">Select…</option>
                      {f.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : f.dataType === 'multiselect' ? (
                    <select
                      multiple
                      className="min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                      value={Array.isArray(val) ? (val as string[]) : []}
                      onChange={(e) => {
                        const selected = Array.from(e.target.selectedOptions).map((o) => o.value);
                        onChange(f.attributeId, selected, f.dataType);
                      }}
                    >
                      {f.options.map((o) => (
                        <option key={o} value={o}>
                          {o}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={f.dataType === 'number' ? 'number' : 'text'}
                      value={val == null ? '' : String(val)}
                      onChange={(e) =>
                        onChange(
                          f.attributeId,
                          f.dataType === 'number' ? e.target.value : e.target.value,
                          f.dataType,
                        )
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
