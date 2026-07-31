import type { ColorScale } from './colors';
import { joy, trust, forest, sunrise, ember, sky } from './brand-colors';
import { surfaces } from './brand-surfaces';

function hexToHsl(hex: string): string {
  const normalized = hex.replace('#', '');
  const r = parseInt(normalized.slice(0, 2), 16) / 255;
  const g = parseInt(normalized.slice(2, 4), 16) / 255;
  const b = parseInt(normalized.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      default:
        h = ((r - g) / d + 4) / 6;
    }
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function scaleToCssVars(scale: ColorScale, prefix: string): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const step of [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const) {
    vars[`--color-${prefix}-${step}`] = hexToHsl(scale[step]);
  }
  return vars;
}

/** shadcn compatibility: brand → semantic CSS variable mapping */
export const shadcnAliases = {
  primary: 'var(--color-spark-500)',
  accent: 'var(--surface-cream)',
  success: 'var(--color-forest-500)',
  warning: 'var(--color-sunrise-500)',
  destructive: 'var(--color-ember-500)',
  info: 'var(--color-sky-500)',
  background: 'var(--surface-cloud)',
  card: 'var(--surface-snow)',
} as const;

export const brandCssVarMap = {
  joy: scaleToCssVars(joy, 'joy'),
  trust: scaleToCssVars(trust, 'trust'),
  forest: scaleToCssVars(forest, 'forest'),
  sunrise: scaleToCssVars(sunrise, 'sunrise'),
  ember: scaleToCssVars(ember, 'ember'),
  sky: scaleToCssVars(sky, 'sky'),
  surfaces: {
    '--surface-cloud': hexToHsl(surfaces.light.cloud),
    '--surface-cream': hexToHsl(surfaces.light.cream),
    '--surface-snow': '0 0% 100%',
    '--surface-mist': hexToHsl(surfaces.light.mist),
    '--surface-ink': hexToHsl(surfaces.light.ink),
    '--surface-ink-muted': hexToHsl(surfaces.light.inkMuted),
  },
} as const;
