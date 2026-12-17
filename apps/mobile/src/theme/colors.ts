export interface ThemePalette {
  mode: 'light' | 'dark';
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  background: string;
  surface: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  border: string;
  borderFocus: string;
  divider: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  skeletonBase: string;
  skeletonHighlight: string;
  overlay: string;
  starActive: string;
  starInactive: string;
}

export const lightColors: ThemePalette = {
  mode: 'light',
  primary: '#111827',
  primaryPressed: '#1F2937',
  onPrimary: '#FFFFFF',
  accent: '#4338CA', // Indigo-700: >= 7:1 contrast against white (WCAG AAA/AA)
  accentSoft: '#EEF2FF',
  accentText: '#3730A3',
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceSecondary: '#F1F5F9',
  surfaceElevated: '#FFFFFF',
  border: '#E2E8F0',
  borderFocus: '#4338CA',
  divider: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textInverse: '#FFFFFF',
  success: '#047857',
  successSoft: '#ECFDF5',
  warning: '#B45309',
  warningSoft: '#FFFBEB',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  info: '#1D4ED8',
  infoSoft: '#EFF6FF',
  skeletonBase: '#E2E8F0',
  skeletonHighlight: '#F1F5F9',
  overlay: 'rgba(15, 23, 42, 0.5)',
  starActive: '#D97706',
  starInactive: '#CBD5E1',
};

export const darkColors: ThemePalette = {
  mode: 'dark',
  primary: '#F8FAFC',
  primaryPressed: '#E2E8F0',
  onPrimary: '#0F172A',
  accent: '#818CF8',
  accentSoft: '#1E1B4B',
  accentText: '#C7D2FE',
  background: '#090D16',
  surface: '#111827',
  surfaceSecondary: '#1E293B',
  surfaceElevated: '#1E293B',
  border: '#334155',
  borderFocus: '#818CF8',
  divider: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textInverse: '#0F172A',
  success: '#34D399',
  successSoft: '#064E3B',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  danger: '#F87171',
  dangerSoft: '#450A0A',
  info: '#60A5FA',
  infoSoft: '#172554',
  skeletonBase: '#1E293B',
  skeletonHighlight: '#334155',
  overlay: 'rgba(0, 0, 0, 0.7)',
  starActive: '#FBBF24',
  starInactive: '#475569',
};

export const colors = lightColors;
