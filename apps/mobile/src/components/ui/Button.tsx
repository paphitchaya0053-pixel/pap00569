import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg';

export interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  disabled?: boolean;
  iconName?: keyof typeof Ionicons.glyphMap;
  fullWidth?: boolean;
  haptic?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled = false,
  iconName,
  fullWidth = true,
  haptic = false,
  style,
  accessibilityLabel,
}: ButtonProps): React.JSX.Element {
  const { colors, radius, spacing, typography } = useTheme();
  const isDisabled = disabled || loading;

  const handlePress = () => {
    if (isDisabled) return;
    if (haptic) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    }
    onPress();
  };

  const getContainerColors = (pressed: boolean): ViewStyle => {
    if (variant === 'primary') {
      return {
        backgroundColor: pressed ? colors.primaryPressed : colors.primary,
        borderColor: 'transparent',
        borderWidth: 0,
      };
    }
    if (variant === 'secondary') {
      return {
        backgroundColor: pressed ? colors.surfaceSecondary : colors.surface,
        borderColor: colors.border,
        borderWidth: 1,
      };
    }
    if (variant === 'danger') {
      return {
        backgroundColor: pressed ? '#991B1B' : colors.danger,
        borderColor: 'transparent',
        borderWidth: 0,
      };
    }
    // ghost
    return {
      backgroundColor: pressed ? colors.surfaceSecondary : 'transparent',
      borderColor: 'transparent',
      borderWidth: 0,
    };
  };

  const textColor =
    variant === 'primary' || variant === 'danger'
      ? colors.textInverse
      : variant === 'secondary'
        ? colors.textPrimary
        : colors.accent;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: size === 'lg' ? 50 : spacing.touchTargetMin,
          borderRadius: radius.md,
          paddingHorizontal: spacing.lg,
          width: fullWidth ? '100%' : undefined,
          opacity: isDisabled ? 0.5 : 1,
        },
        getContainerColors(pressed),
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        <View style={[styles.content, { gap: spacing.xs }]}>
          {iconName && <Ionicons name={iconName} size={18} color={textColor} />}
          <Text style={[typography.bodySemibold, { color: textColor }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
