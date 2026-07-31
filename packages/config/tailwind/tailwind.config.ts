// @ts-nocheck
import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';
import { fontSize } from '../tokens/typography';
import { spacing } from '../tokens/spacing';
import { shadows } from '../tokens/shadows';
import { brandShadows } from '../tokens/brand-shadows';
import { brandSpacing } from '../tokens/brand-spacing';
import { brandMotion, brandEasing } from '../tokens/brand-motion';
import { zIndex } from '../tokens/z-index';
import { screens, containers } from '../tokens/breakpoints';

function scaleColors(name: string) {
  return {
    500: `hsl(var(--color-${name}-500) / <alpha-value>)`,
    600: `hsl(var(--color-${name}-600, var(--color-${name}-500)) / <alpha-value>)`,
    700: `hsl(var(--color-${name}-700, var(--color-${name}-500)) / <alpha-value>)`,
    DEFAULT: `hsl(var(--color-${name}-500) / <alpha-value>)`,
  };
}

function joyScale() {
  return {
    50: 'hsl(var(--color-joy-50) / <alpha-value>)',
    100: 'hsl(var(--color-joy-100) / <alpha-value>)',
    200: 'hsl(var(--color-joy-200) / <alpha-value>)',
    300: 'hsl(var(--color-joy-300) / <alpha-value>)',
    400: 'hsl(var(--color-joy-400) / <alpha-value>)',
    500: 'hsl(var(--color-joy-500) / <alpha-value>)',
    600: 'hsl(var(--color-joy-600) / <alpha-value>)',
    700: 'hsl(var(--color-joy-700) / <alpha-value>)',
    800: 'hsl(var(--color-joy-800) / <alpha-value>)',
    900: 'hsl(var(--color-joy-900) / <alpha-value>)',
    DEFAULT: 'hsl(var(--color-joy-500) / <alpha-value>)',
  };
}

const config: Config = {
  darkMode: ['class'],
  content: [],
  theme: {
    container: {
      center: true,
      padding: '1rem',
      screens: containers,
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        signature: ['var(--font-signature)', 'var(--font-signature-fallback)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: { ...fontSize },
      spacing: { ...spacing, ...brandSpacing },
      boxShadow: { ...shadows, ...brandShadows },
      zIndex,
      transitionDuration: {
        swift: `${brandMotion.swift}ms`,
        delight: `${brandMotion.delight}ms`,
        gentle: `${brandMotion.gentle}ms`,
      },
      transitionTimingFunction: {
        delight: `cubic-bezier(${brandEasing.delight.join(', ')})`,
        spring: `cubic-bezier(${brandEasing.spring.join(', ')})`,
      },
      screens,
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        joy: joyScale(),
        trust: scaleColors('trust'),
        forest: scaleColors('forest'),
        sunrise: scaleColors('sunrise'),
        spark: {
          ...scaleColors('spark'),
          400: 'hsl(var(--color-spark-400, var(--color-spark-500)) / <alpha-value>)',
        },
        ember: scaleColors('ember'),
        sky: scaleColors('sky'),
        wonder: scaleColors('wonder'),
        surface: {
          cloud: 'hsl(var(--surface-cloud))',
          cream: 'hsl(var(--surface-cream, var(--surface-cloud)))',
          snow: 'hsl(var(--surface-snow))',
          mist: 'hsl(var(--surface-mist))',
          ink: 'hsl(var(--surface-ink))',
          'ink-muted': 'hsl(var(--surface-ink-muted))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        success: {
          DEFAULT: 'hsl(var(--success))',
          foreground: 'hsl(var(--success-foreground))',
        },
        warning: {
          DEFAULT: 'hsl(var(--warning))',
          foreground: 'hsl(var(--warning-foreground))',
        },
        info: {
          DEFAULT: 'hsl(var(--info))',
          foreground: 'hsl(var(--info-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
      },
      borderRadius: {
        lg: 'var(--radius-friendly)',
        md: 'calc(var(--radius-button) - 2px)',
        sm: 'calc(var(--radius-button) - 4px)',
        card: 'var(--radius-friendly)',
        button: 'var(--radius-button)',
        friendly: 'var(--radius-friendly)',
      },
    },
  },
  plugins: [animate],
};

export default config;
