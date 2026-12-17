import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { formatThbFromMinor } from '../../services/shopApi';
import { useTheme } from '../../theme';
import type { ProductListItem } from '../../types/api';
import { Badge, type BadgeTone } from './Badge';

export interface ProductCardProps {
  product: ProductListItem;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

function resolveProductBadge(product: ProductListItem): {
  label: string;
  tone: BadgeTone;
} | null {
  if (product.availableQty <= 0) {
    return { label: 'สินค้าหมด', tone: 'danger' };
  }
  if (product.availableQty <= 5) {
    return { label: `เหลือ ${product.availableQty} ชิ้น`, tone: 'warning' };
  }
  if (product.maxPriceMinor > product.minPriceMinor) {
    return { label: 'มีหลายรุ่น/ราคาพิเศษ', tone: 'accent' };
  }
  if ((product.avgRating ?? 0) >= 4.5 && product.reviewCount >= 3) {
    return { label: 'ขายดี', tone: 'success' };
  }
  return null;
}

export function ProductCard({ product, onPress, style }: ProductCardProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [imageError, setImageError] = useState(false);

  const badge = resolveProductBadge(product);
  const showImage = Boolean(product.imageUrl) && !imageError;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={product.name}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        shadows.sm,
        {
          backgroundColor: colors.surface,
          borderRadius: radius.md,
          borderColor: colors.border,
          opacity: pressed ? 0.92 : 1,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.imageContainer,
          {
            backgroundColor: colors.surfaceSecondary,
            borderTopLeftRadius: radius.md,
            borderTopRightRadius: radius.md,
          },
        ]}
      >
        {showImage ? (
          <Image
            source={{ uri: product.imageUrl! }}
            style={styles.image}
            resizeMode="cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="cube-outline" size={32} color={colors.textMuted} />
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: 4 }]}>
              SecureShop
            </Text>
          </View>
        )}

        {badge && (
          <View style={[styles.badgeOverlay, { top: spacing.xs, left: spacing.xs }]}>
            <Badge label={badge.label} tone={badge.tone} />
          </View>
        )}
      </View>

      <View style={[styles.body, { padding: spacing.sm }]}>
        <Text
          style={[typography.caption, { color: colors.textMuted }]}
          numberOfLines={1}
        >
          {product.category.name}
        </Text>

        <Text
          style={[
            typography.bodySemibold,
            { color: colors.textPrimary, marginTop: 2, minHeight: 44 },
          ]}
          numberOfLines={2}
        >
          {product.name}
        </Text>

        <View style={[styles.priceRow, { marginTop: spacing.xs }]}>
          <Text style={[typography.priceMd, { color: colors.textPrimary }]}>
            {formatThbFromMinor(product.minPriceMinor)}
          </Text>
          {product.maxPriceMinor > product.minPriceMinor && (
            <Text style={[typography.priceStrike, { color: colors.textMuted, marginLeft: 6 }]}>
              {formatThbFromMinor(product.maxPriceMinor)}
            </Text>
          )}
        </View>

        <View style={[styles.metaRow, { marginTop: spacing.xxs }]}>
          <View style={styles.ratingBox}>
            <Ionicons name="star" size={12} color={colors.starActive} />
            <Text style={[typography.caption, { color: colors.textSecondary, marginLeft: 3 }]}>
              {product.avgRating !== null ? product.avgRating.toFixed(1) : 'ใหม่'}
            </Text>
          </View>
          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {product.availableQty > 0 ? `คลัง ${product.availableQty}` : 'หมด'}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  imageContainer: {
    width: '100%',
    aspectRatio: 1.05,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeOverlay: {
    position: 'absolute',
  },
  body: {
    justifyContent: 'space-between',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
