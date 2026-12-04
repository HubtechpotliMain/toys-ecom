'use client';

import { useState } from 'react';
import { Button } from '@repo/ui/button';
import type { ReviewField } from '@/lib/api/claude';
import { ProviderBadge } from '@/components/ai/provider-badge';

export const FIELD_LABELS: Record<string, string> = {
  meta_title: 'SEO title',
  meta_description: 'Meta description',
  focus_keyword: 'Focus keyword',
  short_description: 'Short description',
  description: 'Description',
  key_features: 'Key features',
  faqs: 'FAQs',
  missing_facts: 'Missing facts (note for staff)',
};

/** Human-readable form of a draft or live value. JSON lists are shown as lines. */
export function displayValue(contentType: string, value: unknown): string {
  if (value == null || value === '') return '';
  let v: unknown = value;
  if (typeof v === 'string' && (contentType === 'key_features' || contentType === 'faqs' || contentType === 'missing_facts')) {
    try {
      v = JSON.parse(v);
    } catch {
      return String(value);
    }
  }
  if (Array.isArray(v)) {
    return v
      .map((item) => {
        if (typeof item === 'string') return `• ${item}`;
        const o = item as Record<string, string>;
        if ('question' in o) return `Q: ${o.question}\nA: ${o.answer}`;
        if ('title' in o) return `• ${o.title}${o.description ? ` — ${o.description}` : ''}`;
        return JSON.stringify(item);
      })
      .join('\n');
  }
  return typeof v === 'string' ? v : JSON.stringify(v, null, 2);
}

const LENGTH_HINT: Record<string, [number, number]> = {
  meta_title: [50, 60],
  meta_description: [140, 160],
};

interface Props {
  field: ReviewField;
  busy: boolean;
  onApprove: (content?: string) => void;
  onReject: () => void;
}

/**
 * One draft beside the live value. Fact-check flags are shown first and the
 * Approve button says so when there are any, so an invented claim is never
 * approved by accident.
 */
export function ClaudeDraftField({ field, busy, onApprove, onReject }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(field.draft);
  const isList = field.contentType === 'key_features' || field.contentType === 'faqs';
  const isNote = field.contentType === 'missing_facts';
  const hint = LENGTH_HINT[field.contentType];
  const len = field.draft.length;

  return (
    <div className="rounded-md border p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {FIELD_LABELS[field.contentType] ?? field.contentType}
          <ProviderBadge provider={field.provider} />
        </span>
        {hint ? (
          <span className={`text-xs ${len < hint[0] || len > hint[1] ? 'text-amber-700' : 'text-muted-foreground'}`}>
            {len} characters (aim for {hint[0]}–{hint[1]})
          </span>
        ) : null}
      </div>

      {field.issues.length ? (
        <ul className="mb-2 space-y-1 rounded border border-red-200 bg-red-50 p-2 text-xs text-red-800" role="alert">
          {field.issues.map((i, n) => (
            <li key={n}>
              <strong>Check:</strong> {i.message}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-3 md:grid-cols-2">
        {!isNote ? (
          <div>
            <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">Live now</p>
            <p className="whitespace-pre-line text-sm text-muted-foreground">
              {displayValue(field.contentType, field.live) || <em>empty</em>}
            </p>
          </div>
        ) : null}
        <div className={isNote ? 'md:col-span-2' : ''}>
          <p className="mb-1 text-xs font-medium uppercase text-muted-foreground">
            {isNote ? 'What the product data is missing' : `Draft (${field.model ?? 'AI'})`}
          </p>
          {editing ? (
            <textarea
              aria-label={`Edit ${FIELD_LABELS[field.contentType] ?? field.contentType}`}
              className="min-h-32 w-full rounded border p-2 font-mono text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          ) : (
            <p className="whitespace-pre-line text-sm">{displayValue(field.contentType, field.draft)}</p>
          )}
          {editing && isList ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Keep the JSON list format: {field.contentType === 'faqs' ? '[{"question": "…", "answer": "…"}]' : '[{"title": "…", "description": "…"}]'}
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={field.issues.length ? 'outline' : 'default'}
          disabled={busy}
          onClick={() => onApprove(editing && text !== field.draft ? text : undefined)}
        >
          {isNote ? 'Mark as read' : field.issues.length ? 'Approve despite flags' : editing ? 'Approve edited text' : 'Approve'}
        </Button>
        {!isNote ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditing((e) => !e)}>
            {editing ? 'Cancel edit' : 'Edit'}
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" disabled={busy} onClick={onReject}>
          {isNote ? 'Dismiss' : 'Reject'}
        </Button>
      </div>
    </div>
  );
}
