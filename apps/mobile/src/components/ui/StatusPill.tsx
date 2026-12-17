import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';
import type { OrderStatus } from '../../types/api';

const ORDER_STATUS_META: Record<
  OrderStatus,
  {
    label: string;
    tone: 'warning' | 'info' | 'accent' | 'success' | 'danger' | 'neutral';
    icon: keyof typeof Ionicons.glyphMap;
  }
> = {
  pending_payment: {
    label: 'รอชำระเงิน',
    tone: 'warning',
    icon: 'time-outline',
  },
  paid: {
    label: 'ชำระเงินแล้ว',
    tone: 'info',
    icon: 'checkmark-circle-outline',
  },
  processing: {
    label: 'กำลังเตรียมจัดส่ง',
    tone: 'accent',
    icon: 'cube-outline',
  },
  shipped: {
    label: 'อยู่ระหว่างจัดส่ง',
    tone: 'info',
    icon: 'airplane-outline',
  },
  delivered: {
    label: 'จัดส่งสำเร็จ',
    tone: 'success',
    icon: 'bag-check-outline',
  },
  cancelled: {
    label: 'ยกเลิกแล้ว',
    tone: 'danger',
    icon: 'close-circle-outline',
  },
  refunded: {
    label: 'คืนเงินแล้ว',
    tone: 'neutral',
    icon: 'refresh-circle-outline',
  },
};

export function StatusPill({ status }: { status: OrderStatus }): React.JSX.Element {
  const { colors, radius, spacing, typography } = useTheme();
  const meta = ORDER_STATUS_META[status];

  const palette = {
    warning: { bg: colors.warningSoft, fg: colors.warning },
    info: { bg: colors.infoSoft, fg: colors.info },
    accent: { bg: colors.accentSoft, fg: colors.accentText },
    success: { bg: colors.successSoft, fg: colors.success },
    danger: { bg: colors.dangerSoft, fg: colors.danger },
    neutral: { bg: colors.surfaceSecondary, fg: colors.textSecondary },
  }[meta.tone];

  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: palette.bg,
          borderRadius: radius.full,
          paddingHorizontal: spacing.xs,
          paddingVertical: 4,
          gap: 4,
        },
      ]}
    >
      <Ionicons name={meta.icon} size={13} color={palette.fg} />
      <Text style={[typography.badge, { color: palette.fg }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
});
