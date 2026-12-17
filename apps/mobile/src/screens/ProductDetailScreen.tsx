import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Dimensions,
  Image,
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
  ProductDetailSkeleton,
  SkuPickerBottomSheet,
  Toast,
} from '../components/ui';
import {
  fetchProductDetail,
  fetchProductReviews,
  formatThbFromMinor,
  submitProductReview,
  uploadImageFile,
  upsertCartItem,
} from '../services/shopApi';
import { useTheme } from '../theme';
import type { ProductDetail, ProductSku, ReviewItem } from '../types/api';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface ProductDetailScreenProps {
  productId: string;
  onBack: () => void;
  onAddedToCart: () => void;
  onCartChanged?: () => void;
}

const SCREEN_WIDTH = Dimensions.get('window').width;

export function ProductDetailScreen({
  productId,
  onBack,
  onAddedToCart,
  onCartChanged,
}: ProductDetailScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [selectedSku, setSelectedSku] = useState<ProductSku | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewImageKey, setReviewImageKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [skuSheetVisible, setSkuSheetVisible] = useState(false);
  const [buyNowMode, setBuyNowMode] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [imageErrors, setImageErrors] = useState<Record<number, boolean>>({});
  const [activeSlide, setActiveSlide] = useState(0);

  const showToast = (message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2400);
  };

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const [detail, revRes] = await Promise.all([
          fetchProductDetail(productId),
          fetchProductReviews(productId),
        ]);
        setProduct(detail);
        setSelectedSku(detail.skus[0] ?? null);
        setReviews(revRes.items);
        setLoadError(null);
      } catch (err) {
        const msg = mapUiErrorMessage(err);
        setLoadError(msg);
        Alert.alert('Error', msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [productId]
  );

  useEffect(() => {
    void loadDetail(false);
  }, [loadDetail]);

  const handleAddToCart = async (goToCart: boolean) => {
    if (!selectedSku) return;
    setSubmitting(true);
    try {
      await upsertCartItem(selectedSku.id, quantity);
      setSkuSheetVisible(false);
      onCartChanged?.();
      if (goToCart) {
        onAddedToCart();
      } else {
        showToast(`เพิ่ม ${product?.name ?? 'สินค้า'} ลงตะกร้าแล้ว`);
      }
    } catch (err) {
      Alert.alert('Unable to Add', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickReviewImage = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Permission Needed',
          'Photo library access was denied. You can still submit a text review.'
        );
        return;
      }

      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.8,
        allowsEditing: true,
      });

      if (picked.canceled || !picked.assets[0]) {
        return;
      }

      setSubmitting(true);
      const uploaded = await uploadImageFile('review', picked.assets[0]);
      setReviewImageKey(uploaded.imageKey);
      showToast('อัปโหลดรูปภาพรีวิวเรียบร้อยแล้ว');
    } catch (err) {
      Alert.alert('Upload Failed', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReview = async () => {
    if (!reviewTitle.trim() || !reviewBody.trim()) {
      Alert.alert('Validation', 'Please provide both a title and review body.');
      return;
    }
    setSubmitting(true);
    try {
      await submitProductReview(productId, {
        rating,
        title: reviewTitle.trim(),
        body: reviewBody.trim(),
        imageKey: reviewImageKey,
      });
      setReviewTitle('');
      setReviewBody('');
      setReviewImageKey(null);
      await loadDetail(true);
      showToast('บันทึกรีวิวของคุณเรียบร้อยแล้ว');
    } catch (err) {
      Alert.alert('Review Rejected', mapUiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background }]}>
        <ProductDetailSkeleton />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, justifyContent: 'center' }]}>
        <EmptyState
          icon="alert-circle-outline"
          title="ไม่สามารถโหลดข้อมูลสินค้าได้"
          description={loadError ?? 'กรุณาลองใหม่อีกครั้ง'}
          actionLabel="กลับหน้าหลัก"
          onAction={onBack}
        />
      </View>
    );
  }

  const gallerySlides: Array<{ uri: string | null; label: string }> = product.imageUrl
    ? [
        { uri: product.imageUrl, label: 'มุมมองหลัก' },
        { uri: product.imageUrl, label: 'รายละเอียดวัสดุ' },
      ]
    : [{ uri: null, label: product.name }];

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.headerBar, { backgroundColor: colors.surface, borderBottomColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: spacing.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ย้อนกลับ"
          onPress={onBack}
          style={styles.backTouch}
        >
          <Ionicons name="arrow-back" size={22} color={colors.textPrimary} />
          <Text style={[typography.bodySemibold, { color: colors.textPrimary, marginLeft: 6 }]}>
            ย้อนกลับ
          </Text>
        </Pressable>
        <Badge label={product.category.name} tone="accent" />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 110 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadDetail(true)}
            tintColor={colors.accent}
          />
        }
      >
        <View style={{ backgroundColor: colors.surfaceSecondary }}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
              setActiveSlide(idx);
            }}
          >
            {gallerySlides.map((slide, idx) => (
              <View key={idx} style={[styles.slideBox, { width: SCREEN_WIDTH }]}>
                {slide.uri && !imageErrors[idx] ? (
                  <Image
                    source={{ uri: slide.uri }}
                    style={styles.heroImage}
                    resizeMode="cover"
                    onError={() => setImageErrors((prev) => ({ ...prev, [idx]: true }))}
                  />
                ) : (
                  <View style={styles.heroPlaceholder}>
                    <Ionicons name="cube-outline" size={56} color={colors.textMuted} />
                    <Text style={[typography.caption, { color: colors.textMuted, marginTop: spacing.xs }]}>
                      {slide.label}
                    </Text>
                  </View>
                )}
              </View>
            ))}
          </ScrollView>
          {gallerySlides.length > 1 && (
            <View style={[styles.dotsRow, { paddingBottom: spacing.sm }]}>
              {gallerySlides.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      backgroundColor: idx === activeSlide ? colors.accent : colors.border,
                    },
                  ]}
                />
              ))}
            </View>
          )}
        </View>

        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderBottomColor: colors.border,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.priceRatingRow}>
            <Text style={[typography.priceLg, { color: colors.textPrimary }]}>
              {selectedSku ? formatThbFromMinor(selectedSku.priceMinor) : '—'}
            </Text>
            <View style={[styles.ratingPill, { backgroundColor: colors.warningSoft, borderRadius: radius.full, paddingHorizontal: spacing.xs, paddingVertical: 4 }]}>
              <Ionicons name="star" size={14} color={colors.starActive} />
              <Text style={[typography.captionSemibold, { color: colors.warning, marginLeft: 4 }]}>
                {product.avgRating !== null ? product.avgRating.toFixed(1) : 'ใหม่'} ({reviews.length} รีวิว)
              </Text>
            </View>
          </View>

          <Text style={[typography.h2, { color: colors.textPrimary, marginTop: spacing.xs }]}>
            {product.name}
          </Text>
          <Text style={[typography.body, { color: colors.textSecondary, marginTop: spacing.xs }]}>
            {product.description || 'ไม่มีคำอธิบายเพิ่มเติม'}
          </Text>
        </View>

        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginTop: spacing.xs,
              padding: spacing.md,
            },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[typography.h3, { color: colors.textPrimary }]}>เลือกตัวเลือกสินค้า (SKU)</Text>
            <Pressable
              onPress={() => {
                setBuyNowMode(false);
                setSkuSheetVisible(true);
              }}
            >
              <Text style={[typography.captionSemibold, { color: colors.accent }]}>
                ดูตัวเลือกทั้งหมด
              </Text>
            </Pressable>
          </View>

          <View style={[styles.chipWrap, { gap: spacing.xs, marginTop: spacing.sm }]}>
            {product.skus.map((sku) => {
              const active = selectedSku?.id === sku.id;
              const soldOut = sku.availableQty <= 0;
              return (
                <Pressable
                  key={sku.id}
                  onPress={() => {
                    setSelectedSku(sku);
                    setQuantity(1);
                  }}
                  style={[
                    styles.skuChip,
                    {
                      borderRadius: radius.sm,
                      borderColor: active ? colors.accent : colors.border,
                      borderWidth: active ? 1.5 : 1,
                      backgroundColor: active ? colors.accentSoft : colors.surface,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: spacing.xs,
                      opacity: soldOut ? 0.5 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.captionSemibold,
                      { color: active ? colors.accentText : colors.textPrimary },
                    ]}
                  >
                    {sku.skuCode} • {formatThbFromMinor(sku.priceMinor)}
                  </Text>
                  <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>
                    {soldOut ? 'สินค้าหมด' : `คงเหลือ ${sku.availableQty}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {selectedSku && (
            <View style={[styles.qtyRow, { marginTop: spacing.md }]}>
              <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>จำนวนที่สั่งซื้อ</Text>
              <View style={[styles.qtyControls, { gap: spacing.sm }]}>
                <Pressable
                  onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                  style={[styles.qtyBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm }]}
                >
                  <Ionicons name="remove" size={18} color={colors.textPrimary} />
                </Pressable>
                <Text style={[typography.bodySemibold, { color: colors.textPrimary, minWidth: 24, textAlign: 'center' }]}>
                  {quantity}
                </Text>
                <Pressable
                  onPress={() =>
                    setQuantity((q) => Math.min(Math.max(1, selectedSku.availableQty), q + 1))
                  }
                  style={[styles.qtyBtn, { backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm }]}
                >
                  <Ionicons name="add" size={18} color={colors.textPrimary} />
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <View
          style={[
            styles.sectionCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginTop: spacing.xs,
              padding: spacing.md,
            },
          ]}
        >
          <Text style={[typography.h3, { color: colors.textPrimary, marginBottom: spacing.sm }]}>
            รีวิวจากผู้ซื้อจริง ({reviews.length})
          </Text>

          {reviews.length === 0 ? (
            <Text style={[typography.body, { color: colors.textMuted, marginBottom: spacing.md }]}>
              ยังไม่มีรีวิวสำหรับสินค้านี้
            </Text>
          ) : (
            reviews.map((rev) => (
              <View
                key={rev.id}
                style={[
                  styles.reviewCard,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                    borderRadius: radius.md,
                    padding: spacing.sm,
                    marginBottom: spacing.xs,
                  },
                ]}
              >
                <View style={styles.reviewTop}>
                  <Text style={[typography.bodySemibold, { color: colors.textPrimary, flex: 1 }]}>
                    {rev.title}
                  </Text>
                  <View style={styles.starRow}>
                    <Ionicons name="star" size={13} color={colors.starActive} />
                    <Text style={[typography.captionSemibold, { color: colors.textPrimary, marginLeft: 3 }]}>
                      {rev.rating}.0
                    </Text>
                  </View>
                </View>
                <Text style={[typography.caption, { color: colors.textMuted, marginBottom: 4 }]}>
                  โดย {rev.authorName}
                </Text>
                <Text style={[typography.body, { color: colors.textSecondary }]}>{rev.body}</Text>
              </View>
            ))
          )}

          <View style={[styles.writeReviewBox, { borderTopColor: colors.divider, marginTop: spacing.md, paddingTop: spacing.md }]}>
            <Text style={[typography.bodySemibold, { color: colors.textPrimary, marginBottom: spacing.xs }]}>
              เขียนรีวิวสินค้า (เฉพาะผู้ที่ได้รับสินค้าแล้ว)
            </Text>
            <View style={[styles.ratingSelectRow, { gap: spacing.xs, marginBottom: spacing.sm }]}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Pressable key={star} onPress={() => setRating(star)} hitSlop={6}>
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={28}
                    color={star <= rating ? colors.starActive : colors.starInactive}
                  />
                </Pressable>
              ))}
            </View>
            <InputField
              label="หัวข้อรีวิว"
              placeholder="สรุปความประทับใจสั้น ๆ"
              value={reviewTitle}
              onChangeText={setReviewTitle}
            />
            <InputField
              label="รายละเอียดรีวิว"
              placeholder="เล่าประสบการณ์การใช้งานจริง"
              multiline
              style={{ minHeight: 72, textAlignVertical: 'top' }}
              value={reviewBody}
              onChangeText={setReviewBody}
            />
            <View style={{ gap: spacing.xs }}>
              <Button
                title={reviewImageKey ? 'แนบรูปภาพสำเร็จ ✓' : 'แนบรูปภาพรีวิว (ไม่บังคับ)'}
                variant="secondary"
                iconName="image-outline"
                onPress={() => void handlePickReviewImage()}
                disabled={submitting}
              />
              <Button
                title="ส่งรีวิว"
                variant="primary"
                loading={submitting}
                onPress={() => void handleSubmitReview()}
              />
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.stickyFooter,
          shadows.sticky,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            gap: spacing.xs,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Button
            title="เพิ่มลงตะกร้า"
            variant="secondary"
            iconName="cart-outline"
            disabled={!selectedSku || selectedSku.availableQty <= 0}
            loading={submitting}
            haptic
            onPress={() => {
              if (product.skus.length > 1) {
                setBuyNowMode(false);
                setSkuSheetVisible(true);
              } else {
                void handleAddToCart(false);
              }
            }}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title={selectedSku && selectedSku.availableQty > 0 ? 'ซื้อเลย' : 'สินค้าหมด'}
            variant="primary"
            disabled={!selectedSku || selectedSku.availableQty <= 0}
            loading={submitting}
            haptic
            onPress={() => {
              if (product.skus.length > 1) {
                setBuyNowMode(true);
                setSkuSheetVisible(true);
              } else {
                void handleAddToCart(true);
              }
            }}
          />
        </View>
      </View>

      <SkuPickerBottomSheet
        visible={skuSheetVisible}
        productName={product.name}
        skus={product.skus}
        selectedSku={selectedSku}
        quantity={quantity}
        submitting={submitting}
        onSelectSku={(sku) => {
          setSelectedSku(sku);
          setQuantity(1);
        }}
        onChangeQuantity={setQuantity}
        onConfirmAdd={() => void handleAddToCart(buyNowMode)}
        onClose={() => setSkuSheetVisible(false)}
      />

      <Toast visible={toastVisible} message={toastMessage} tone="success" />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  slideBox: {
    height: 270,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroPlaceholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  sectionCard: {
    borderBottomWidth: 1,
  },
  priceRatingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  skuChip: {
    minWidth: '47%',
  },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  reviewCard: {
    borderWidth: 1,
  },
  reviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  starRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  writeReviewBox: {
    borderTopWidth: 1,
  },
  ratingSelectRow: {
    flexDirection: 'row',
  },
  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    borderTopWidth: 1,
  },
});
