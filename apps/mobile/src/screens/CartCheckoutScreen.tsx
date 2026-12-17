import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Badge,
  Button,
  EmptyState,
  InputField,
  SkeletonBox,
  Toast,
} from '../components/ui';
import { generateIdempotencyKey } from '../security/idempotency';
import { fetchMyAddresses } from '../services/authApi';
import { hostedCheckoutPaymentAdapter } from '../services/paymentAdapter';
import {
  checkoutOrder,
  fetchCart,
  formatThbFromMinor,
  removeCartItem,
  upsertCartItem,
  validateCoupon,
} from '../services/shopApi';
import { useTheme } from '../theme';
import type { Address, CartSummary } from '../types/api';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface CartCheckoutScreenProps {
  onOrderCreated: () => void;
  onNetworkError: (msg: string | null) => void;
  onBrowseShop?: () => void;
  onCartCountChange?: (count: number) => void;
  onGoToProfile?: () => void;
}

export function CartCheckoutScreen({
  onOrderCreated,
  onNetworkError,
  onBrowseShop,
  onCartCountChange,
  onGoToProfile,
}: CartCheckoutScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | undefined>();
  const [checkoutIdempotencyKey, setCheckoutIdempotencyKey] = useState(() =>
    generateIdempotencyKey()
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2400);
  };

  const syncCartCount = useCallback(
    (summary: CartSummary | null) => {
      const totalQty = summary?.items.reduce((acc, it) => acc + it.quantity, 0) ?? 0;
      onCartCountChange?.(totalQty);
    },
    [onCartCountChange]
  );

  const loadData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const [cartData, addrList] = await Promise.all([
          fetchCart(appliedCouponCode),
          fetchMyAddresses(),
        ]);
        setCart(cartData);
        syncCartCount(cartData);
        setAddresses(addrList);
        const defaultAddr = addrList.find((a) => a.isDefault) ?? addrList[0] ?? null;
        setSelectedAddressId((prev) => prev ?? defaultAddr?.id ?? null);
        setLoadError(null);
        onNetworkError(null);
      } catch (err) {
        const msg = mapUiErrorMessage(err);
        setLoadError(msg);
        onNetworkError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedCouponCode, onNetworkError, syncCartCount]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const handleQtyChange = async (skuId: string, nextQty: number) => {
    setSubmitting(true);
    try {
      const updated =
        nextQty <= 0 ? await removeCartItem(skuId) : await upsertCartItem(skuId, nextQty);
      setCart(updated);
      syncCartCount(updated);
      setCheckoutIdempotencyKey(generateIdempotencyKey());
    } catch (err) {
      Alert.alert('Cart Update Failed', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCouponCode(undefined);
      return;
    }
    setSubmitting(true);
    try {
      await validateCoupon(code);
      setAppliedCouponCode(code);
      setCheckoutIdempotencyKey(generateIdempotencyKey());
      showToast(`ใช้โค้ดส่วนลด ${code} สำเร็จ`);
    } catch (err) {
      Alert.alert('Invalid Coupon', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async () => {
    if (!selectedAddressId) {
      Alert.alert('Address Required', 'Please add and select a shipping address in Profile.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await checkoutOrder({
        addressId: selectedAddressId,
        couponCode: appliedCouponCode,
        idempotencyKey: checkoutIdempotencyKey,
      });

      const paymentResult = await hostedCheckoutPaymentAdapter.startPayment(order.id);
      setCheckoutIdempotencyKey(generateIdempotencyKey());
      setAppliedCouponCode(undefined);
      setCouponInput('');
      syncCartCount(null);

      if (!paymentResult.launched) {
        Alert.alert(
          'Order Created',
          `Order ${order.orderNumber} created. Please complete payment from Orders.`
        );
      }
      onOrderCreated();
    } catch (err) {
      Alert.alert('Checkout Failed', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, padding: spacing.md, gap: spacing.sm }]}>
        <SkeletonBox width="45%" height={28} />
        <SkeletonBox height={110} borderRadius={radius.md} />
        <SkeletonBox height={110} borderRadius={radius.md} />
        <SkeletonBox height={140} borderRadius={radius.md} />
      </View>
    );
  }

  if (loadError && !cart) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, justifyContent: 'center' }]}>
        <EmptyState
          icon="cloud-offline-outline"
          title="โหลดข้อมูลตะกร้าไม่สำเร็จ"
          description={loadError}
          actionLabel="ลองใหม่อีกครั้ง"
          onAction={() => void loadData(false)}
        />
      </View>
    );
  }

  const isEmpty = !cart || cart.items.length === 0;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.topHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.sm }]}>
        <Text style={[typography.h1, { color: colors.textPrimary }]}>ตะกร้าและชำระเงิน</Text>
        {!isEmpty && (
          <Badge label={`${cart.items.length} รายการ`} tone="accent" />
        )}
      </View>

      {isEmpty ? (
        <ScrollView
          contentContainerStyle={[styles.flex, { justifyContent: 'center' }]}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadData(true)}
              tintColor={colors.accent}
            />
          }
        >
          <EmptyState
            icon="cart-outline"
            title="ตะกร้าสินค้าของคุณยังว่างอยู่"
            description="เลือกดูสินค้าคุณภาพเยี่ยมและเพิ่มลงตะกร้าเพื่อเริ่มต้นสั่งซื้อได้เลย"
            actionLabel={onBrowseShop ? 'เลือกดูสินค้า' : undefined}
            onAction={onBrowseShop}
          />
        </ScrollView>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void loadData(true)}
                tintColor={colors.accent}
              />
            }
          >
            {/* Card 1: Shipping Address */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <View style={[styles.cardHeaderRow, { marginBottom: spacing.sm }]}>
                <View style={styles.cardTitleGroup}>
                  <Ionicons name="location-outline" size={18} color={colors.accent} />
                  <Text style={[typography.h3, { color: colors.textPrimary }]}>ที่อยู่จัดส่ง</Text>
                </View>
                {onGoToProfile && (
                  <Pressable onPress={onGoToProfile}>
                    <Text style={[typography.captionSemibold, { color: colors.accent }]}>
                      จัดการที่อยู่
                    </Text>
                  </Pressable>
                )}
              </View>

              {addresses.length === 0 ? (
                <View style={[styles.warnBox, { backgroundColor: colors.warningSoft, borderRadius: radius.sm, padding: spacing.sm }]}>
                  <Text style={[typography.caption, { color: colors.warning }]}>
                    ยังไม่มีที่อยู่จัดส่ง กรุณาเพิ่มที่อยู่ในแท็บโปรไฟล์ก่อนสั่งซื้อ
                  </Text>
                </View>
              ) : (
                <View style={{ gap: spacing.xs }}>
                  {addresses.map((addr) => {
                    const active = selectedAddressId === addr.id;
                    return (
                      <Pressable
                        key={addr.id}
                        onPress={() => setSelectedAddressId(addr.id)}
                        style={[
                          styles.addrCard,
                          {
                            borderRadius: radius.sm,
                            borderColor: active ? colors.accent : colors.border,
                            borderWidth: active ? 1.5 : 1,
                            backgroundColor: active ? colors.accentSoft : colors.background,
                            padding: spacing.sm,
                          },
                        ]}
                      >
                        <View style={styles.addrTop}>
                          <Text style={[typography.bodySemibold, { color: colors.textPrimary }]}>
                            {addr.label} • {addr.recipientName}
                          </Text>
                          {active && (
                            <Ionicons name="checkmark-circle" size={18} color={colors.accent} />
                          )}
                        </View>
                        <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                          {addr.line1}, {addr.district}, {addr.province} {addr.postalCode}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Card 2: Cart Items */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <View style={[styles.cardTitleGroup, { marginBottom: spacing.sm }]}>
                <Ionicons name="bag-outline" size={18} color={colors.accent} />
                <Text style={[typography.h3, { color: colors.textPrimary }]}>รายการสินค้า</Text>
              </View>

              {cart.items.map((item, idx) => (
                <View
                  key={item.skuId}
                  style={[
                    styles.itemRow,
                    {
                      borderTopWidth: idx === 0 ? 0 : 1,
                      borderTopColor: colors.divider,
                      paddingTop: idx === 0 ? 0 : spacing.sm,
                      marginTop: idx === 0 ? 0 : spacing.sm,
                    },
                  ]}
                >
                  <View style={styles.itemHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={[typography.bodySemibold, { color: colors.textPrimary }]} numberOfLines={2}>
                        {item.productName}
                      </Text>
                      <Text style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
                        SKU: {item.skuCode} • ชิ้นละ {formatThbFromMinor(item.unitPriceMinor)}
                      </Text>
                    </View>
                    <Text style={[typography.priceMd, { color: colors.textPrimary }]}>
                      {formatThbFromMinor(item.lineTotalMinor)}
                    </Text>
                  </View>

                  <View style={[styles.itemActions, { marginTop: spacing.xs }]}>
                    <View style={[styles.qtyControls, { gap: spacing.xs }]}>
                      <Pressable
                        disabled={submitting}
                        onPress={() => void handleQtyChange(item.skuId, item.quantity - 1)}
                        style={[
                          styles.qtyBtn,
                          { backgroundColor: colors.surfaceSecondary, borderRadius: radius.xs },
                        ]}
                      >
                        <Ionicons name="remove" size={16} color={colors.textPrimary} />
                      </Pressable>
                      <Text style={[typography.bodySemibold, { color: colors.textPrimary, minWidth: 26, textAlign: 'center' }]}>
                        {item.quantity}
                      </Text>
                      <Pressable
                        disabled={submitting || item.quantity >= item.availableQty}
                        onPress={() => void handleQtyChange(item.skuId, item.quantity + 1)}
                        style={[
                          styles.qtyBtn,
                          {
                            backgroundColor: colors.surfaceSecondary,
                            borderRadius: radius.xs,
                            opacity: item.quantity >= item.availableQty ? 0.45 : 1,
                          },
                        ]}
                      >
                        <Ionicons name="add" size={16} color={colors.textPrimary} />
                      </Pressable>
                    </View>

                    <Pressable
                      disabled={submitting}
                      onPress={() => void handleQtyChange(item.skuId, 0)}
                      style={styles.removeBtn}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      <Text style={[typography.captionSemibold, { color: colors.danger, marginLeft: 4 }]}>
                        ลบ
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>

            {/* Card 3: Coupon */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <View style={[styles.cardTitleGroup, { marginBottom: spacing.xs }]}>
                <Ionicons name="pricetag-outline" size={18} color={colors.accent} />
                <Text style={[typography.h3, { color: colors.textPrimary }]}>โค้ดส่วนลด</Text>
              </View>
              <View style={[styles.couponRow, { gap: spacing.xs }]}>
                <View style={{ flex: 1 }}>
                  <InputField
                    placeholder="กรอกโค้ดส่วนลด"
                    autoCapitalize="characters"
                    value={couponInput}
                    onChangeText={setCouponInput}
                    containerStyle={{ marginBottom: 0 }}
                  />
                </View>
                <Button
                  title="ใช้โค้ด"
                  variant="secondary"
                  size="md"
                  fullWidth={false}
                  disabled={submitting}
                  onPress={() => void handleApplyCoupon()}
                />
              </View>
            </View>

            {/* Card 4: Server Pricing Summary */}
            <View
              style={[
                styles.sectionCard,
                shadows.sm,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.xs,
                },
              ]}
            >
              <Text style={[typography.h3, { color: colors.textPrimary, marginBottom: spacing.xxs }]}>
                สรุปยอดคำสั่งซื้อ (คำนวณจากเซิร์ฟเวอร์)
              </Text>
              <View style={styles.summaryRow}>
                <Text style={[typography.body, { color: colors.textSecondary }]}>ยอดรวมสินค้า</Text>
                <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                  {formatThbFromMinor(cart.pricing.subtotalMinor)}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[typography.body, { color: colors.textSecondary }]}>ส่วนลด</Text>
                <Text style={[typography.bodyMedium, { color: colors.success }]}>
                  -{formatThbFromMinor(cart.pricing.discountMinor)}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[typography.body, { color: colors.textSecondary }]}>ค่าจัดส่ง</Text>
                <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                  {cart.pricing.shippingMinor === 0
                    ? 'ฟรี'
                    : formatThbFromMinor(cart.pricing.shippingMinor)}
                </Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={[typography.body, { color: colors.textSecondary }]}>ภาษีมูลค่าเพิ่ม (VAT)</Text>
                <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                  {formatThbFromMinor(cart.pricing.taxMinor)}
                </Text>
              </View>
              <View style={[styles.summaryRow, styles.totalDivider, { borderTopColor: colors.border, paddingTop: spacing.xs, marginTop: spacing.xxs }]}>
                <Text style={[typography.h3, { color: colors.textPrimary }]}>ยอดชำระสุทธิ</Text>
                <Text style={[typography.priceLg, { color: colors.accent }]}>
                  {formatThbFromMinor(cart.pricing.totalMinor)}
                </Text>
              </View>
            </View>
          </ScrollView>

          <View
            style={[
              styles.stickyCheckout,
              shadows.sticky,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <View>
              <Text style={[typography.caption, { color: colors.textMuted }]}>ยอดรวมทั้งหมด</Text>
              <Text style={[typography.priceLg, { color: colors.textPrimary }]}>
                {formatThbFromMinor(cart.pricing.totalMinor)}
              </Text>
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <Button
                title="ยืนยันสั่งซื้อและชำระเงิน"
                variant="primary"
                iconName="lock-closed-outline"
                loading={submitting}
                haptic
                onPress={() => void handleCheckout()}
              />
            </View>
          </View>
        </>
      )}

      <Toast visible={toastVisible} message={toastMsg} tone="success" />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  sectionCard: {
    borderWidth: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  warnBox: {},
  addrCard: {},
  addrTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemRow: {},
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  itemActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  qtyBtn: {
    width: 34,
    height: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 34,
    paddingHorizontal: 6,
  },
  couponRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalDivider: {
    borderTopWidth: 1,
  },
  stickyCheckout: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
  },
});
