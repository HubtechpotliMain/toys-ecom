/** Khilona Junction color scales — source of truth for EDS */

export type ColorScale = {
  50: string;
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
};

export const primary: ColorScale = {
  50: '#FFF7ED',
  100: '#FFEDD5',
  200: '#FED7AA',
  300: '#FDBA74',
  400: '#FB923C',
  500: '#F97316',
  600: '#EA580C',
  700: '#C2410C',
  800: '#9A3412',
  900: '#7C2D12',
};

export const accent: ColorScale = {
  50: '#EFF6FF',
  100: '#DBEAFE',
  200: '#BFDBFE',
  300: '#93C5FD',
  400: '#60A5FA',
  500: '#2563EB',
  600: '#1D4ED8',
  700: '#1E3A8A',
  800: '#172554',
  900: '#0F172A',
};

export const neutral: ColorScale = {
  50: '#FAFAF8',
  100: '#F5F5F3',
  200: '#E8E8E4',
  300: '#D4D4D0',
  400: '#A8A8A4',
  500: '#6B6B6B',
  600: '#525252',
  700: '#3D3D3D',
  800: '#2A2A2A',
  900: '#1A1A1A',
};

export const success: ColorScale = {
  50: '#EDF7F1',
  100: '#D4EDDF',
  200: '#A8DBC0',
  300: '#6FC49A',
  400: '#45A87A',
  500: '#2D8F5F',
  600: '#24734D',
  700: '#1D5C3E',
  800: '#184A33',
  900: '#143D2B',
};

export const warning: ColorScale = {
  50: '#FDF8ED',
  100: '#FAEFD4',
  200: '#F5DEA8',
  300: '#EDC872',
  400: '#E5B040',
  500: '#E5A020',
  600: '#C4840F',
  700: '#9E680C',
  800: '#7F530F',
  900: '#694512',
};

export const danger: ColorScale = {
  50: '#FDF2F2',
  100: '#FCE4E4',
  200: '#F9C8C8',
  300: '#F29D9D',
  400: '#E86B6B',
  500: '#D94040',
  600: '#C22E2E',
  700: '#A22525',
  800: '#862323',
  900: '#702323',
};

export const info: ColorScale = {
  50: '#EFF8FF',
  100: '#DBEEFE',
  200: '#B8DDFD',
  300: '#84C5FA',
  400: '#4AA5F5',
  500: '#2188EB',
  600: '#156BC8',
  700: '#1456A2',
  800: '#164986',
  900: '#173D6F',
};

export const semanticLight = {
  bg: neutral[50],
  surface: '#FFFFFF',
  text: neutral[900],
  textMuted: neutral[500],
  border: neutral[200],
  ring: 'rgba(249, 115, 22, 0.2)',
  overlay: 'rgba(26, 26, 26, 0.5)',
  glass: 'rgba(255, 255, 255, 0.72)',
};

export const semanticDark = {
  bg: '#0F0F0F',
  surface: '#1A1A1A',
  text: '#F5F5F5',
  textMuted: '#9B9B9B',
  border: '#2A2A2A',
  ring: 'rgba(251, 146, 60, 0.3)',
  overlay: 'rgba(0, 0, 0, 0.6)',
  glass: 'rgba(26, 26, 26, 0.72)',
};

export const colorScales = {
  primary,
  accent,
  neutral,
  success,
  warning,
  danger,
  info,
} as const;
