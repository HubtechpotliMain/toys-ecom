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
import { mpFontSize, mpSpacing, mpRadius, mpDuration, mpColorVar } from '../tokens/marketplace';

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
        // 'KJ Rupee' covers only U+20B9 with an installed font; see globals.css.
        sans: ['"KJ Rupee"', 'var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['"KJ Rupee"', 'var(--font-display)', 'system-ui', 'sans-serif'],
        // Playfair Display used to sit in this stack as a fallback for
        // Cormorant — a second *downloaded* italic serif standing in for the
        // first. If Cormorant loads it is never used; if it fails, Georgia is
        // already there and costs nothing. Dropped.
        signature: ['var(--font-signature)', 'Georgia', 'serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        ...fontSize,
        'mp-xs': [mpFontSize.xs, { lineHeight: '1.4', fontWeight: '400' }],
        'mp-sm': [mpFontSize.sm, { lineHeight: '1.4', fontWeight: '400' }],
        'mp-md': [mpFontSize.md, { lineHeight: '1.4', fontWeight: '400' }],
        'mp-lg': [mpFontSize.lg, { lineHeight: '1.35', fontWeight: '400' }],
        'mp-xl': [mpFontSize.xl, { lineHeight: '1.35', fontWeight: '500' }],
        'mp-2xl': [mpFontSize['2xl'], { lineHeight: '1.3', fontWeight: '600' }],
        'mp-3xl': [mpFontSize['3xl'], { lineHeight: '1.3', fontWeight: '600' }],
        'mp-4xl': [mpFontSize['4xl'], { lineHeight: '1.2', fontWeight: '700' }],
      },
      spacing: {
        ...spacing,
        ...brandSpacing,
        'mp-1': mpSpacing[1],
        'mp-2': mpSpacing[2],
        'mp-3': mpSpacing[3],
        'mp-4': mpSpacing[4],
        'mp-5': mpSpacing[5],
        'mp-6': mpSpacing[6],
        'mp-7': mpSpacing[7],
        'mp-8': mpSpacing[8],
        'mp-9': mpSpacing[9],
        'mp-10': mpSpacing[10],
        'mp-11': mpSpacing[11],
        'mp-12': mpSpacing[12],
      },
      boxShadow: { ...shadows, ...brandShadows },
      zIndex,
      transitionDuration: {
        swift: `${brandMotion.swift}ms`,
        delight: `${brandMotion.delight}ms`,
        gentle: `${brandMotion.gentle}ms`,
        'mp-instant': mpDuration.instant,
        'mp-fast': mpDuration.fast,
      },
      transitionTimingFunction: {
        delight: `cubic-bezier(${brandEasing.delight.join(', ')})`,
        spring: `cubic-bezier(${brandEasing.spring.join(', ')})`,
      },
      // Micro-interactions that previously pulled framer-motion into the shared
      // layout chunk — a badge appearing, a button press, a count pulse. These
      // are one-shot transforms on a single element, which is exactly what CSS
      // animations are for; a physics engine in the baseline bundle of every
      // route was ~34 KB gzip for effects this small.
      keyframes: {
        'badge-in': {
          from: { transform: 'scale(0.9)', opacity: '0' },
          to: { transform: 'scale(1)', opacity: '1' },
        },
        'count-pulse': {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.08)' },
        },
        'press-tap': {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(0.97)' },
        },
        // 18s of travel followed by an 8s pause, matching framer's
        // { duration: 18, repeatDelay: 8 } over a 26s cycle.
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'logo-fade': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'train-marquee': {
          '0%': { transform: 'translate(-12%, -50%)' },
          '69.23%': { transform: 'translate(112vw, -50%)' },
          '100%': { transform: 'translate(112vw, -50%)' },
        },
        // OTP entry (components/auth/OtpField.tsx). Same reasoning as above:
        // six cells each running a looping animation is exactly the case where
        // a JS physics engine costs the most and buys the least — these are
        // transform/opacity only, so the compositor runs them off the main
        // thread and typing stays responsive on a low-end phone.
        'otp-pop': {
          '0%': { transform: 'scale(0.86)' },
          '60%': { transform: 'scale(1.04)' },
          '100%': { transform: 'scale(1)' },
        },
        // The left-to-right sweep while verification is genuinely in flight.
        // Each cell offsets this by its index, so the highlight travels.
        'otp-sweep': {
          '0%, 60%, 100%': { transform: 'translateY(0)', opacity: '1' },
          '30%': { transform: 'translateY(-5px)', opacity: '0.72' },
        },
        // The sheen that runs across the row underneath the cells.
        'otp-shimmer': {
          '0%': { transform: 'translateX(-120%)' },
          '100%': { transform: 'translateX(120%)' },
        },
        'otp-success': {
          '0%': { transform: 'scale(1)' },
          '45%': { transform: 'scale(1.08)' },
          '100%': { transform: 'scale(1)' },
        },
        'otp-shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-5px)' },
          '40%': { transform: 'translateX(4px)' },
          '60%': { transform: 'translateX(-3px)' },
          '80%': { transform: 'translateX(2px)' },
        },
      },
      animation: {
        'badge-in': `badge-in ${brandMotion.swift}ms cubic-bezier(0, 0, 0.2, 1)`,
        'count-pulse': `count-pulse ${brandMotion.delight}ms cubic-bezier(0, 0, 0.2, 1)`,
        'press-tap': `press-tap ${brandMotion.swift}ms cubic-bezier(0, 0, 0.2, 1)`,
        'rise-in': `rise-in ${brandMotion.swift}ms cubic-bezier(0, 0, 0.2, 1) both`,
        'logo-fade': `logo-fade ${brandMotion.gentle}ms cubic-bezier(${brandEasing.delight.join(', ')})`,
        'train-marquee': 'train-marquee 26s linear infinite',
        'otp-pop': `otp-pop ${brandMotion.swift}ms cubic-bezier(${brandEasing.spring.join(', ')})`,
        'otp-sweep': 'otp-sweep 1100ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
        'otp-shimmer': 'otp-shimmer 1100ms cubic-bezier(0.4, 0, 0.2, 1) infinite',
        'otp-success': `otp-success ${brandMotion.delight}ms cubic-bezier(${brandEasing.spring.join(', ')})`,
        'otp-shake': `otp-shake ${brandMotion.delight}ms cubic-bezier(0.4, 0, 0.2, 1)`,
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
        mp: {
          text: {
            primary: mpColorVar.textPrimary,
            secondary: mpColorVar.textSecondary,
            tertiary: mpColorVar.textTertiary,
            inverse: mpColorVar.textInverse,
          },
          surface: {
            base: mpColorVar.surfaceBase,
            muted: mpColorVar.surfaceMuted,
            raised: mpColorVar.surfaceRaised,
          },
          brand: {
            primary: mpColorVar.brandPrimary,
            secondary: mpColorVar.brandSecondary,
          },
          border: {
            DEFAULT: mpColorVar.borderDefault,
            strong: mpColorVar.borderStrong,
          },
          success: mpColorVar.success,
          warning: mpColorVar.warning,
          error: mpColorVar.error,
          info: mpColorVar.info,
        },
      },
      borderRadius: {
        lg: 'var(--radius-friendly)',
        md: 'calc(var(--radius-button) - 2px)',
        sm: 'calc(var(--radius-button) - 4px)',
        card: 'var(--radius-friendly)',
        button: 'var(--radius-button)',
        friendly: 'var(--radius-friendly)',
        'mp-xs': mpRadius.xs,
        'mp-sm': mpRadius.sm,
        'mp-md': mpRadius.md,
      },
    },
  },
  plugins: [animate],
};

export default config;
