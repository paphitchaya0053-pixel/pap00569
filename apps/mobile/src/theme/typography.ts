import type { TextStyle } from 'react-native';

export const fontFamilies = {
  regular: 'IBMPlexSansThai_400Regular',
  medium: 'IBMPlexSansThai_500Medium',
  semibold: 'IBMPlexSansThai_600SemiBold',
  bold: 'IBMPlexSansThai_700Bold',
} as const;

export const typography: Record<
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'body'
  | 'bodyMedium'
  | 'bodySemibold'
  | 'priceLg'
  | 'priceMd'
  | 'priceStrike'
  | 'caption'
  | 'captionSemibold'
  | 'badge',
  TextStyle
> = {
  display: {
    fontFamily: fontFamilies.bold,
    fontSize: 28,
    lineHeight: 36,
    letterSpacing: -0.4,
  },
  h1: {
    fontFamily: fontFamilies.bold,
    fontSize: 24,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  h2: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: fontFamilies.semibold,
    fontSize: 17,
    lineHeight: 24,
  },
  body: {
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  bodyMedium: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 22,
  },
  bodySemibold: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 22,
  },
  priceLg: {
    fontFamily: fontFamilies.bold,
    fontSize: 22,
    lineHeight: 28,
  },
  priceMd: {
    fontFamily: fontFamilies.bold,
    fontSize: 16,
    lineHeight: 22,
  },
  priceStrike: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 16,
    textDecorationLine: 'line-through',
  },
  caption: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  captionSemibold: {
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
  badge: {
    fontFamily: fontFamilies.semibold,
    fontSize: 11,
    lineHeight: 14,
  },
};
