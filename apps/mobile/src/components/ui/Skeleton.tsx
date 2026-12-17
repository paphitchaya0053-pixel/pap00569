import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme';

export function SkeletonBox({
  width = '100%',
  height = 16,
  borderRadius,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}): React.JSX.Element {
  const { colors, radius } = useTheme();
  const opacity = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: borderRadius ?? radius.sm,
          backgroundColor: colors.skeletonBase,
          opacity,
        },
        style,
      ]}
    />
  );
}

export function ProductGridSkeleton(): React.JSX.Element {
  const { colors, radius, spacing } = useTheme();
  return (
    <View style={[styles.grid, { gap: spacing.sm }]}>
      {[0, 1, 2, 3].map((idx) => (
        <View
          key={idx}
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderRadius: radius.md,
              padding: spacing.sm,
            },
          ]}
        >
          <SkeletonBox height={130} borderRadius={radius.sm} />
          <SkeletonBox width="45%" height={12} style={{ marginTop: spacing.sm }} />
          <SkeletonBox width="90%" height={16} style={{ marginTop: spacing.xs }} />
          <SkeletonBox width="60%" height={18} style={{ marginTop: spacing.sm }} />
        </View>
      ))}
    </View>
  );
}

export function ProductDetailSkeleton(): React.JSX.Element {
  const { spacing, radius } = useTheme();
  return (
    <View style={{ padding: spacing.md, gap: spacing.sm }}>
      <SkeletonBox height={240} borderRadius={radius.lg} />
      <SkeletonBox width="70%" height={24} />
      <SkeletonBox width="40%" height={22} />
      <SkeletonBox width="100%" height={64} />
      <SkeletonBox width="100%" height={56} />
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  card: {
    width: '48.2%',
    borderWidth: 1,
  },
});
