const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior)\s+(prompts?|instructions)/i,
  /you\s+are\s+now\s+(dan|jailbreak|unrestricted)/i,
  /system\s*:\s*you\s+are/i,
  /<\/?\s*script\s*>/i,
];

const MAX_FIELD_LENGTH = 8_000;

export function sanitizeAiText(input: string, maxLen = MAX_FIELD_LENGTH): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeVariables(
  vars: Record<string, string | number | boolean | null | undefined> = {},
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (value == null) {
      out[key] = '';
      continue;
    }
    out[key] = sanitizeAiText(String(value));
  }
  return out;
}

export function detectPromptInjection(text: string): { flagged: boolean; matches: string[] } {
  const matches = INJECTION_PATTERNS.filter((p) => p.test(text)).map((p) => p.source);
  return { flagged: matches.length > 0, matches };
}

export function interpolateTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => variables[key] ?? '');
}

export function truncateForLog(text: string, max = 4_000): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…[truncated]`;
}
