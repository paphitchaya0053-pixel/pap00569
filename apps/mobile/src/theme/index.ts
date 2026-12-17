import React, { createContext, useContext } from 'react';
import { darkColors, lightColors, type ThemePalette } from './colors';
import { radius } from './radius';
import { shadows } from './shadows';
import { spacing } from './spacing';
import { fontFamilies, typography } from './typography';

export interface AppTheme {
  colors: ThemePalette;
  spacing: typeof spacing;
  typography: typeof typography;
  fontFamilies: typeof fontFamilies;
  radius: typeof radius;
  shadows: typeof shadows;
}

const defaultTheme: AppTheme = {
  colors: lightColors,
  spacing,
  typography,
  fontFamilies,
  radius,
  shadows,
};

export const darkTheme: AppTheme = {
  ...defaultTheme,
  colors: darkColors,
};

const ThemeContext = createContext<AppTheme>(defaultTheme);

export function ThemeProvider({
  mode = 'light',
  children,
}: {
  mode?: 'light' | 'dark';
  children: React.ReactNode;
}): React.JSX.Element {
  const value = mode === 'dark' ? darkTheme : defaultTheme;
  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme(): AppTheme {
  return useContext(ThemeContext);
}

export { lightColors, darkColors, spacing, typography, fontFamilies, radius, shadows };
