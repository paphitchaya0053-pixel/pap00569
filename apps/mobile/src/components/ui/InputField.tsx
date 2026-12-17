import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme';

export interface InputFieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  helperText?: string;
  leadingIcon?: keyof typeof Ionicons.glyphMap;
  isPassword?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
}

export function InputField({
  label,
  error,
  helperText,
  leadingIcon,
  isPassword = false,
  containerStyle,
  style,
  onFocus,
  onBlur,
  secureTextEntry,
  ...rest
}: InputFieldProps): React.JSX.Element {
  const { colors, radius, spacing, typography } = useTheme();
  const [focused, setFocused] = useState(false);
  const [passwordHidden, setPasswordHidden] = useState(true);

  const hasError = Boolean(error);
  const borderColor = hasError
    ? colors.danger
    : focused
      ? colors.borderFocus
      : colors.border;

  return (
    <View style={[styles.wrapper, { marginBottom: spacing.sm }, containerStyle]}>
      {label && (
        <Text
          style={[
            typography.captionSemibold,
            { color: hasError ? colors.danger : colors.textSecondary, marginBottom: spacing.xxs },
          ]}
        >
          {label}
        </Text>
      )}

      <View
        style={[
          styles.inputBox,
          {
            minHeight: spacing.touchTargetMin,
            borderRadius: radius.md,
            borderColor,
            borderWidth: focused || hasError ? 1.5 : 1,
            backgroundColor: colors.surface,
            paddingHorizontal: spacing.sm,
          },
        ]}
      >
        {leadingIcon && (
          <Ionicons
            name={leadingIcon}
            size={18}
            color={hasError ? colors.danger : focused ? colors.accent : colors.textMuted}
            style={{ marginRight: spacing.xs }}
          />
        )}

        <TextInput
          {...rest}
          secureTextEntry={isPassword ? passwordHidden : secureTextEntry}
          placeholderTextColor={colors.textMuted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            typography.body,
            styles.input,
            { color: colors.textPrimary },
            style,
          ]}
        />

        {isPassword && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={passwordHidden ? 'Show password' : 'Hide password'}
            hitSlop={10}
            onPress={() => setPasswordHidden((prev) => !prev)}
            style={styles.toggleBtn}
          >
            <Ionicons
              name={passwordHidden ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        )}
      </View>

      {hasError ? (
        <View style={[styles.errorRow, { marginTop: spacing.xxs }]}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.danger} />
          <Text style={[typography.caption, { color: colors.danger, flex: 1 }]}>{error}</Text>
        </View>
      ) : helperText ? (
        <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xxs }]}>
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    paddingVertical: 10,
  },
  toggleBtn: {
    minWidth: 36,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
