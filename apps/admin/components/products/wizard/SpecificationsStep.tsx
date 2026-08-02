'use client';

import { useRef, useState } from 'react';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';

export type SpecRow = { key: string; value: string; sortOrder: number; group?: string };

interface SpecificationsStepProps {
  rows: SpecRow[];
  onChange: (rows: SpecRow[]) => void;
  onSave: () => void;
  saving?: boolean;
  onContinue: () => void;
}

export function SpecificationsStep({ rows, onChange, onSave, saving, onContinue }: SpecificationsStepProps) {
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const addRow = () => onChange([...rows, { key: '', value: '', sortOrder: rows.length, group: '' }]);

  const updateRow = (index: number, patch: Partial<SpecRow>) => {
    onChange(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  };

  const removeRow = (index: number) => {
    onChange(rows.filter((_, i) => i !== index).map((r, i) => ({ ...r, sortOrder: i })));
  };

  const moveRow = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= rows.length) return;
    const copy = [...rows];
    [copy[index], copy[next]] = [copy[next]!, copy[index]!];
    onChange(copy.map((r, i) => ({ ...r, sortOrder: i })));
  };

  const exportJson = () => {
    setJsonText(JSON.stringify(rows, null, 2));
    setJsonError(null);
  };

  const importJson = (text: string) => {
    try {
      const parsed = JSON.parse(text) as unknown;
      if (!Array.isArray(parsed)) throw new Error('Expected an array');
      const next: SpecRow[] = parsed.map((item, i) => {
        const o = item as { key?: string; value?: string; group?: string; sortOrder?: number };
        return {
          key: String(o.key ?? ''),
          value: String(o.value ?? ''),
          group: o.group ? String(o.group) : undefined,
          sortOrder: typeof o.sortOrder === 'number' ? o.sortOrder : i,
        };
      });
      onChange(next);
      setJsonError(null);
    } catch (e) {
      setJsonError(e instanceof Error ? e.message : 'Invalid JSON');
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Freeform key/value rows for display specs. Use Attributes for filterable fields. Optional group column clusters
        related specs on the PDP.
      </p>

      <div className="space-y-2">
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No specifications yet.</p>
        ) : (
          rows.map((row, i) => (
            <div key={i} className="grid gap-2 rounded-md border p-3 md:grid-cols-[1fr_1fr_120px_auto]">
              <Input placeholder="Key" value={row.key ?? ''} onChange={(e) => updateRow(i, { key: e.target.value })} />
              <Input placeholder="Value" value={row.value ?? ''} onChange={(e) => updateRow(i, { value: e.target.value })} />
              <Input
                placeholder="Group (optional)"
                value={row.group ?? ''}
                onChange={(e) => updateRow(i, { group: e.target.value || undefined })}
              />
              <div className="flex items-center gap-1">
                <Button type="button" variant="ghost" size="sm" disabled={i === 0} onClick={() => moveRow(i, -1)}>
                  ↑
                </Button>
                <Button type="button" variant="ghost" size="sm" disabled={i === rows.length - 1} onClick={() => moveRow(i, 1)}>
                  ↓
                </Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => removeRow(i)}>
                  ✕
                </Button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={addRow}>
          Add row
        </Button>
        <Button type="button" variant="outline" onClick={exportJson}>
          Export JSON
        </Button>
        <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
          Import file
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            importJson(await file.text());
            e.target.value = '';
          }}
        />
      </div>

      <div className="space-y-1">
        <label className="text-xs font-medium">Import / export JSON</label>
        <textarea
          className="min-h-[100px] w-full rounded-md border px-3 py-2 font-mono text-xs"
          placeholder='[{"key":"Material","value":"Wood","group":"Build"}]'
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
        />
        {jsonError ? <p className="text-xs text-red-600">{jsonError}</p> : null}
        <Button type="button" variant="outline" size="sm" onClick={() => importJson(jsonText)} disabled={!jsonText.trim()}>
          Apply JSON
        </Button>
      </div>

      <div className="flex gap-2">
        <Button disabled={saving} onClick={onSave}>
          Save specifications
        </Button>
        <Button variant="outline" onClick={onContinue}>
          Continue
        </Button>
      </div>
    </div>
  );
}
