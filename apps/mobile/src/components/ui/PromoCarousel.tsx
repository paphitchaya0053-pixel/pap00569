import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatThbFromMinor } from '../../services/shopApi';
import { useTheme } from '../../theme';
import type { ProductListItem } from '../../types/api';
import { Badge } from './Badge';

export interface PromoBannerItem {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
  icon: keyof typeof Ionicons.glyphMap;
  categorySlug?: string;
}

const DEFAULT_BANNERS: readonly PromoBannerItem[] = [
  {
    id: 'promo-1',
    tag: 'COLLECTION 2026',
    title: 'Minimal Tech & Daily Gear',
    subtitle: 'ช้อปมั่นใจ คุ้มครองข้อมูลและการชำระเงินมาตรฐานสากล',
    icon: 'shield-checkmark-outline',
  },
  {
    id: 'promo-2',
    tag: 'FREE SHIPPING',
    title: 'ส่งฟรีเมื่อช้อปครบ ฿1,000',
    subtitle: 'คำนวณส่วนลดและค่าจัดส่งโปร่งใสแบบเรียลไทม์',
    icon: 'sparkles-outline',
  },
];

export function PromoCarousel({
  featuredProducts,
  onPressBanner,
  onSelectProduct,
}: {
  featuredProducts: ProductListItem[];
  onPressBanner?: (banner: PromoBannerItem) => void;
  onSelectProduct: (productId: string) => void;
}): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();

  return (
    <View style={{ marginBottom: spacing.md }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: spacing.sm }}
      >
        {DEFAULT_BANNERS.map((banner, index) => (
          <Pressable
            key={banner.id}
            onPress={() => onPressBanner?.(banner)}
            style={({ pressed }) => [
              styles.bannerCard,
              shadows.md,
              {
                backgroundColor: index === 0 ? colors.primary : colors.accent,
                borderRadius: radius.lg,
                padding: spacing.md,
                opacity: pressed ? 0.94 : 1,
              },
            ]}
          >
            <View style={styles.bannerTop}>
              <Badge label={banner.tag} tone="neutral" />
              <Ionicons name={banner.icon} size={22} color={colors.textInverse} />
            </View>
            <Text style={[typography.h2, { color: colors.textInverse, marginTop: spacing.sm }]}>
              {banner.title}
            </Text>
            <Text
              style={[
                typography.caption,
                { color: 'rgba(255,255,255,0.85)', marginTop: spacing.xxs },
              ]}
              numberOfLines={2}
            >
              {banner.subtitle}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {featuredProducts.length > 0 && (
        <View style={{ marginTop: spacing.md }}>
          <Text
            style={[
              typography.h3,
              { color: colors.textPrimary, marginBottom: spacing.xs },
            ]}
          >
            สินค้าแนะนำสำหรับคุณ
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm }}
          >
            {featuredProducts.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => onSelectProduct(item.id)}
                style={({ pressed }) => [
                  styles.featuredCard,
                  shadows.sm,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderRadius: radius.md,
                    padding: spacing.sm,
                    opacity: pressed ? 0.92 : 1,
                  },
                ]}
              >
                <Text style={[typography.caption, { color: colors.accent }]} numberOfLines={1}>
                  {item.category.name}
                </Text>
                <Text
                  style={[
                    typography.bodySemibold,
                    { color: colors.textPrimary, marginTop: 2, minHeight: 40 },
                  ]}
                  numberOfLines={2}
                >
                  {item.name}
                </Text>
                <Text
                  style={[
                    typography.priceMd,
                    { color: colors.textPrimary, marginTop: spacing.xs },
                  ]}
                >
                  {formatThbFromMinor(item.minPriceMinor)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bannerCard: {
    width: 296,
    minHeight: 132,
    justifyContent: 'space-between',
  },
  bannerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  featuredCard: {
    width: 168,
    borderWidth: 1,
  },
});
