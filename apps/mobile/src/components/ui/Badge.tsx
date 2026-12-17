import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme';

export type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'info';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: StyleProp<ViewStyle>;
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps): React.JSX.Element {
  const { colors, radius, spacing, typography } = useTheme();

  const toneMap: Record<BadgeTone, { bg: string; fg: string }> = {
    neutral: { bg: colors.surfaceSecondary, fg: colors.textSecondary },
    accent: { bg: colors.accentSoft, fg: colors.accentText },
    success: { bg: colors.successSoft, fg: colors.success },
    warning: { bg: colors.warningSoft, fg: colors.warning },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    info: { bg: colors.infoSoft, fg: colors.info },
  };

  const palette = toneMap[tone];

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderRadius: radius.full,
          paddingHorizontal: spacing.xs,
          paddingVertical: 3,
        },
        style,
      ]}
    >
      <Text style={[typography.badge, { color: palette.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
  },
});
