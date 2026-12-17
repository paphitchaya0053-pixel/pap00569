import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastProps {
  visible: boolean;
  message: string;
  tone?: ToastTone;
}

export function Toast({
  visible,
  message,
  tone = 'success',
}: ToastProps): React.JSX.Element | null {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const translateY = useRef(new Animated.Value(24)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 24, duration: 180, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, opacity, translateY]);

  if (!visible || !message) {
    return null;
  }

  const iconName: keyof typeof Ionicons.glyphMap =
    tone === 'error'
      ? 'alert-circle'
      : tone === 'info'
        ? 'information-circle'
        : 'checkmark-circle';

  const bg =
    tone === 'error' ? colors.danger : tone === 'info' ? colors.accent : colors.primary;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.wrapper,
        {
          bottom: 76,
          left: spacing.md,
          right: spacing.md,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <View
        style={[
          styles.toast,
          shadows.md,
          {
            backgroundColor: bg,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: spacing.xs,
          },
        ]}
      >
        <Ionicons name={iconName} size={18} color={colors.textInverse} />
        <Text style={[typography.bodyMedium, { color: colors.textInverse, flex: 1 }]}>
          {message}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    zIndex: 50,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
