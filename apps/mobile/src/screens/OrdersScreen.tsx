import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  Button,
  EmptyState,
  SkeletonBox,
  StatusPill,
  Toast,
} from '../components/ui';
import { hostedCheckoutPaymentAdapter } from '../services/paymentAdapter';
import {
  cancelOrder,
  fetchOrderDetail,
  fetchOrders,
  formatThbFromMinor,
} from '../services/shopApi';
import { useTheme } from '../theme';
import type { Order } from '../types/api';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface OrdersScreenProps {
  onNetworkError: (msg: string | null) => void;
  onBrowseShop?: () => void;
}

export function OrdersScreen({
  onNetworkError,
  onBrowseShop,
}: OrdersScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2400);
  };

  const loadOrders = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const res = await fetchOrders(1);
        setOrders(res.items);
        setFetchError(null);
        onNetworkError(null);
      } catch (err) {
        const msg = mapUiErrorMessage(err);
        setFetchError(msg);
        onNetworkError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNetworkError]
  );

  useEffect(() => {
    void loadOrders(false);
  }, [loadOrders]);

  const handleOpenOrder = async (orderId: string) => {
    setBusy(true);
    try {
      const detail = await fetchOrderDetail(orderId);
      setSelectedOrder(detail);
    } catch (err) {
      Alert.alert('Error', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPayment = async (orderId: string) => {
    setBusy(true);
    try {
      const status = await hostedCheckoutPaymentAdapter.verifyPaymentStatus(orderId);
      showToast(`สถานะคำสั่งซื้อ ${status.orderNumber}: ${status.orderStatus}`);
      await loadOrders(true);
      if (selectedOrder?.id === orderId) {
        const refreshed = await fetchOrderDetail(orderId);
        setSelectedOrder(refreshed);
      }
    } catch (err) {
      Alert.alert('Verification Failed', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = (orderId: string) => {
    Alert.alert('Cancel Order', 'Cancel this pending order and release stock?', [
      { text: 'Keep Order', style: 'cancel' },
      {
        text: 'Cancel Order',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true);
            try {
              const updated = await cancelOrder(orderId, 'Cancelled by customer in app');
              setSelectedOrder(updated);
              await loadOrders(true);
              showToast('ยกเลิกคำสั่งซื้อเรียบร้อยแล้ว');
            } catch (err) {
              Alert.alert('Cannot Cancel', mapUiErrorMessage(err));
            } finally {
              setBusy(false);
            }
          })();
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, padding: spacing.md, gap: spacing.sm }]}>
        <SkeletonBox width="45%" height={28} />
        <SkeletonBox height={96} borderRadius={radius.md} />
        <SkeletonBox height={96} borderRadius={radius.md} />
        <SkeletonBox height={96} borderRadius={radius.md} />
      </View>
    );
  }

  if (selectedOrder) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.headerBar,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedOrder(null)}
            style={styles.backTouch}
          >
            <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
            <Text style={[typography.bodySemibold, { color: colors.textPrimary, marginLeft: 6 }]}>
              รายการคำสั่งซื้อ
            </Text>
          </Pressable>
          <StatusPill status={selectedOrder.status} />
        </View>

        <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}>
          <View
            style={[
              styles.card,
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
            <Text style={[typography.caption, { color: colors.textMuted }]}>หมายเลขคำสั่งซื้อ</Text>
            <Text style={[typography.h2, { color: colors.textPrimary, marginTop: 2 }]}>
              {selectedOrder.orderNumber}
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 4 }]}>
              สั่งซื้อเมื่อ {selectedOrder.createdAt.slice(0, 10)}
            </Text>
          </View>

          <View
            style={[
              styles.card,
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
            <Text style={[typography.h3, { color: colors.textPrimary, marginBottom: spacing.sm }]}>
              รายการสินค้า
            </Text>
            {selectedOrder.items.map((item, idx) => (
              <View
                key={item.id}
                style={[
                  styles.itemRow,
                  {
                    borderTopWidth: idx === 0 ? 0 : 1,
                    borderTopColor: colors.divider,
                    paddingVertical: spacing.xs,
                  },
                ]}
              >
                <View style={{ flex: 1, paddingRight: spacing.sm }}>
                  <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                    {item.productName}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>
                    {item.skuCode} × {item.quantity}
                  </Text>
                </View>
                <Text style={[typography.bodySemibold, { color: colors.textPrimary }]}>
                  {formatThbFromMinor(item.lineTotalMinor)}
                </Text>
              </View>
            ))}

            <View style={[styles.totalRow, { borderTopColor: colors.border, paddingTop: spacing.sm, marginTop: spacing.xs }]}>
              <Text style={[typography.h3, { color: colors.textPrimary }]}>ยอดรวมสุทธิ</Text>
              <Text style={[typography.priceLg, { color: colors.accent }]}>
                {formatThbFromMinor(selectedOrder.totalMinor)}
              </Text>
            </View>
          </View>

          {selectedOrder.status === 'pending_payment' && (
            <View style={{ gap: spacing.xs }}>
              <Button
                title="ชำระเงินตอนนี้ (Hosted Checkout)"
                variant="primary"
                iconName="card-outline"
                loading={busy}
                haptic
                onPress={() => void hostedCheckoutPaymentAdapter.startPayment(selectedOrder.id)}
              />
              <Button
                title="ตรวจสอบสถานะการชำระเงินล่าสุด"
                variant="secondary"
                iconName="refresh-outline"
                loading={busy}
                onPress={() => void handleVerifyPayment(selectedOrder.id)}
              />
              <Button
                title="ยกเลิกคำสั่งซื้อ"
                variant="danger"
                iconName="close-circle-outline"
                loading={busy}
                onPress={() => handleCancel(selectedOrder.id)}
              />
            </View>
          )}
        </ScrollView>

        <Toast visible={toastVisible} message={toastMsg} tone="info" />
      </View>
    );
  }

  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.topHeader,
          {
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
          },
        ]}
      >
        <Text style={[typography.h1, { color: colors.textPrimary }]}>คำสั่งซื้อของฉัน</Text>
      </View>

      <FlatList
        data={orders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          padding: spacing.md,
          flexGrow: 1,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadOrders(true)}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          fetchError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="ไม่สามารถโหลดรายการคำสั่งซื้อได้"
              description={fetchError}
              actionLabel="ลองใหม่อีกครั้ง"
              onAction={() => void loadOrders(false)}
            />
          ) : (
            <EmptyState
              icon="receipt-outline"
              title="ยังไม่มีคำสั่งซื้อ"
              description="เมื่อคุณสั่งซื้อสินค้า ประวัติและสถานะการจัดส่งจะแสดงที่นี่"
              actionLabel={onBrowseShop ? 'เลือกดูสินค้า' : undefined}
              onAction={onBrowseShop}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => void handleOpenOrder(item.id)}
            style={({ pressed }) => [
              styles.card,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radius.md,
                padding: spacing.md,
                marginBottom: spacing.sm,
                opacity: pressed ? 0.94 : 1,
              },
            ]}
          >
            <View style={[styles.row, { marginBottom: spacing.xs }]}>
              <Text style={[typography.bodySemibold, { color: colors.textPrimary }]}>
                {item.orderNumber}
              </Text>
              <StatusPill status={item.status} />
            </View>
            <View style={styles.row}>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                วันที่ {item.createdAt.slice(0, 10)}
              </Text>
              <View style={styles.priceChevron}>
                <Text style={[typography.priceMd, { color: colors.textPrimary }]}>
                  {formatThbFromMinor(item.totalMinor)}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
              </View>
            </View>
          </Pressable>
        )}
      />

      <Toast visible={toastVisible} message={toastMsg} tone="info" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topHeader: {
    borderBottomWidth: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    minHeight: 52,
  },
  backTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    paddingRight: 12,
  },
  card: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceChevron: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
  },
});
