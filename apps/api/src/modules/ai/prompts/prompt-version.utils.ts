export type PromptVersionStatus = 'draft' | 'testing' | 'production' | 'archived';

const TRANSITIONS: Record<PromptVersionStatus, PromptVersionStatus[]> = {
  draft: ['testing', 'archived'],
  testing: ['production', 'draft', 'archived'],
  production: ['archived'],
  archived: ['production'], // rollback path
};

export function canTransitionPromptStatus(
  from: PromptVersionStatus,
  to: PromptVersionStatus,
): boolean {
  if (from === to) return true;
  return (TRANSITIONS[from] ?? []).includes(to);
}

/** Extract `{{variable}}` names from a template string. */
export function extractTemplateVariables(...templates: string[]): string[] {
  const found = new Set<string>();
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  for (const t of templates) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(t)) !== null) {
      found.add(m[1]!);
    }
  }
  return [...found].sort();
}

export function missingVariables(
  required: string[],
  provided: Record<string, unknown>,
): string[] {
  return required.filter((k) => {
    const v = provided[k];
    return v == null || String(v).trim() === '';
  });
}

export function diffPromptVersions(
  a: { systemPrompt: string; userPromptTemplate: string; temperature: string | number; maxTokens: number | null; model: string | null; provider: string | null },
  b: { systemPrompt: string; userPromptTemplate: string; temperature: string | number; maxTokens: number | null; model: string | null; provider: string | null },
) {
  const fields = [
    'systemPrompt',
    'userPromptTemplate',
    'temperature',
    'maxTokens',
    'model',
    'provider',
  ] as const;
  return fields
    .filter((f) => String(a[f] ?? '') !== String(b[f] ?? ''))
    .map((f) => ({
      field: f,
      from: a[f],
      to: b[f],
    }));
}
