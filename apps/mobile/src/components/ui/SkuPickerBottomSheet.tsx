import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatThbFromMinor } from '../../services/shopApi';
import { useTheme } from '../../theme';
import type { ProductSku } from '../../types/api';
import { Button } from './Button';

export interface SkuPickerBottomSheetProps {
  visible: boolean;
  productName: string;
  skus: ProductSku[];
  selectedSku: ProductSku | null;
  quantity: number;
  submitting: boolean;
  onSelectSku: (sku: ProductSku) => void;
  onChangeQuantity: (nextQty: number) => void;
  onConfirmAdd: () => void;
  onClose: () => void;
}

function formatSkuAttributes(attributes: Record<string, unknown>): string {
  const entries = Object.entries(attributes);
  if (entries.length === 0) return 'มาตรฐาน';
  return entries.map(([k, v]) => `${k}: ${String(v)}`).join(' • ');
}

export function SkuPickerBottomSheet({
  visible,
  productName,
  skus,
  selectedSku,
  quantity,
  submitting,
  onSelectSku,
  onChangeQuantity,
  onConfirmAdd,
  onClose,
}: SkuPickerBottomSheetProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        onPress={onClose}
      >
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            styles.sheet,
            shadows.sticky,
            {
              backgroundColor: colors.surface,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              padding: spacing.lg,
            },
          ]}
        >
          <View style={styles.handleBarWrapper}>
            <View style={[styles.handleBar, { backgroundColor: colors.border }]} />
          </View>

          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={[typography.h3, { color: colors.textPrimary }]} numberOfLines={1}>
                เลือกตัวเลือกสินค้า
              </Text>
              <Text style={[typography.caption, { color: colors.textSecondary }]} numberOfLines={1}>
                {productName}
              </Text>
            </View>
            <Pressable
              accessibilityLabel="ปิดหน้าต่างเลือกตัวเลือก"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView style={{ maxHeight: 260, marginVertical: spacing.sm }}>
            <View style={{ gap: spacing.xs }}>
              {skus.map((sku) => {
                const active = selectedSku?.id === sku.id;
                const outOfStock = sku.availableQty <= 0;
                return (
                  <Pressable
                    key={sku.id}
                    disabled={outOfStock}
                    onPress={() => onSelectSku(sku)}
                    style={[
                      styles.skuOption,
                      {
                        borderRadius: radius.md,
                        borderColor: active ? colors.accent : colors.border,
                        borderWidth: active ? 1.5 : 1,
                        backgroundColor: active ? colors.accentSoft : colors.surface,
                        padding: spacing.sm,
                        opacity: outOfStock ? 0.5 : 1,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodySemibold, { color: colors.textPrimary }]}>
                        {sku.skuCode}
                      </Text>
                      <Text style={[typography.caption, { color: colors.textSecondary }]}>
                        {formatSkuAttributes(sku.attributes)} • คงเหลือ {sku.availableQty}
                      </Text>
                    </View>
                    <Text style={[typography.priceMd, { color: colors.textPrimary }]}>
                      {formatThbFromMinor(sku.priceMinor)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {selectedSku && (
            <View style={[styles.qtyRow, { marginBottom: spacing.md }]}>
              <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>จำนวน</Text>
              <View style={[styles.qtyControls, { gap: spacing.sm }]}>
                <Pressable
                  onPress={() => onChangeQuantity(Math.max(1, quantity - 1))}
                  style={[
                    styles.qtyBtn,
                    { backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm },
                  ]}
                >
                  <Ionicons name="remove" size={18} color={colors.textPrimary} />
                </Pressable>
                <Text style={[typography.bodySemibold, { color: colors.textPrimary, minWidth: 24, textAlign: 'center' }]}>
                  {quantity}
                </Text>
                <Pressable
                  onPress={() =>
                    onChangeQuantity(Math.min(Math.max(1, selectedSku.availableQty), quantity + 1))
                  }
                  style={[
                    styles.qtyBtn,
                    { backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm },
                  ]}
                >
                  <Ionicons name="add" size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
            </View>
          )}

          <Button
            title={
              selectedSku && selectedSku.availableQty > 0
                ? `เพิ่มลงตะกร้า • ${formatThbFromMinor(selectedSku.priceMinor * quantity)}`
                : 'สินค้าหมด'
            }
            disabled={!selectedSku || selectedSku.availableQty <= 0}
            loading={submitting}
            haptic
            iconName="cart-outline"
            onPress={onConfirmAdd}
          />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    paddingBottom: 28,
  },
  handleBarWrapper: {
    alignItems: 'center',
    marginBottom: 10,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  closeBtn: {
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
