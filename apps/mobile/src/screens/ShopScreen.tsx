import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  Button,
  EmptyState,
  ProductCard,
  ProductGridSkeleton,
  PromoCarousel,
} from '../components/ui';
import { fetchCategories, fetchProducts } from '../services/shopApi';
import { useTheme } from '../theme';
import type { Category, ProductListItem } from '../types/api';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface ShopScreenProps {
  mode?: 'home' | 'categories';
  onSelectProduct: (productId: string) => void;
  onNetworkError: (msg: string | null) => void;
}

type SortOption = 'newest' | 'price_asc' | 'price_desc' | 'name_asc';

export function ShopScreen({
  mode = 'home',
  onSelectProduct,
  onNetworkError,
}: ShopScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategorySlug, setSelectedCategorySlug] = useState<string | undefined>();
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const loadShop = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const [cats, prodRes] = await Promise.all([
          fetchCategories(),
          fetchProducts({
            q: searchText.trim() || undefined,
            categorySlug: selectedCategorySlug,
            sortBy,
            page,
            limit: 12,
          }),
        ]);
        setCategories(cats);
        setProducts(prodRes.items);
        setTotalPages(prodRes.pagination.totalPages);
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
    [searchText, selectedCategorySlug, sortBy, page, onNetworkError]
  );

  useEffect(() => {
    void loadShop(false);
  }, [loadShop]);

  const resetFilters = () => {
    setSearchText('');
    setSelectedCategorySlug(undefined);
    setSortBy('newest');
    setPage(1);
  };

  const featuredProducts = products.slice(0, 5);
  const showHomeHero = mode === 'home' && !searchText.trim() && !selectedCategorySlug && page === 1;

  const renderHeader = () => (
    <View style={{ paddingTop: spacing.xs }}>
      <View style={[styles.topBar, { marginBottom: spacing.sm }]}>
        <View>
          <Text style={[typography.h1, { color: colors.textPrimary }]}>
            {mode === 'categories' ? 'หมวดหมู่สินค้า' : 'SecureShop'}
          </Text>
          <Text style={[typography.caption, { color: colors.textSecondary }]}>
            {mode === 'categories'
              ? 'เลือกดูสินค้าตามหมวดหมู่และเรียงลำดับราคา'
              : 'สินค้าคัดสรร คุณภาพพรีเมียม'}
          </Text>
        </View>
      </View>

      <View
        style={[
          styles.searchBox,
          shadows.sm,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderRadius: radius.md,
            paddingHorizontal: spacing.sm,
            marginBottom: spacing.sm,
          },
        ]}
      >
        <Ionicons name="search-outline" size={18} color={colors.textMuted} />
        <TextInput
          style={[typography.body, styles.searchInput, { color: colors.textPrimary }]}
          placeholder="ค้นหาสินค้าที่ต้องการ..."
          placeholderTextColor={colors.textMuted}
          value={searchText}
          onChangeText={(t) => {
            setPage(1);
            setSearchText(t);
          }}
          returnKeyType="search"
        />
        {searchText.length > 0 && (
          <Pressable
            accessibilityLabel="ล้างคำค้นหา"
            hitSlop={8}
            onPress={() => {
              setPage(1);
              setSearchText('');
            }}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>

      {showHomeHero && (
        <PromoCarousel
          featuredProducts={featuredProducts}
          onSelectProduct={onSelectProduct}
          onPressBanner={() => {
            setPage(1);
            setSortBy('price_asc');
          }}
        />
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: spacing.sm }}
        contentContainerStyle={{ gap: spacing.xs, paddingVertical: 2 }}
      >
        <Pressable
          onPress={() => {
            setPage(1);
            setSelectedCategorySlug(undefined);
          }}
          style={[
            styles.chip,
            {
              backgroundColor: !selectedCategorySlug ? colors.primary : colors.surface,
              borderColor: !selectedCategorySlug ? colors.primary : colors.border,
              borderRadius: radius.full,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
            },
          ]}
        >
          <Text
            style={[
              typography.captionSemibold,
              { color: !selectedCategorySlug ? colors.textInverse : colors.textSecondary },
            ]}
          >
            ทั้งหมด
          </Text>
        </Pressable>

        {categories.map((cat) => {
          const active = selectedCategorySlug === cat.slug;
          return (
            <Pressable
              key={cat.id}
              onPress={() => {
                setPage(1);
                setSelectedCategorySlug(active ? undefined : cat.slug);
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderColor: active ? colors.primary : colors.border,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                },
              ]}
            >
              <Text
                style={[
                  typography.captionSemibold,
                  { color: active ? colors.textInverse : colors.textSecondary },
                ]}
              >
                {cat.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.sortRow, { gap: spacing.xs, marginBottom: spacing.md }]}>
        {(
          [
            ['newest', 'มาใหม่'],
            ['price_asc', 'ราคาต่ำ-สูง'],
            ['price_desc', 'ราคาสูง-ต่ำ'],
            ['name_asc', 'ชื่อ A-Z'],
          ] as const
        ).map(([option, label]) => {
          const active = sortBy === option;
          return (
            <Pressable
              key={option}
              onPress={() => {
                setPage(1);
                setSortBy(option);
              }}
              style={[
                styles.sortPill,
                {
                  borderRadius: radius.sm,
                  borderColor: active ? colors.accent : colors.border,
                  backgroundColor: active ? colors.accentSoft : colors.surface,
                  paddingHorizontal: spacing.xs,
                  paddingVertical: 6,
                },
              ]}
            >
              <Text
                style={[
                  typography.captionSemibold,
                  { color: active ? colors.accentText : colors.textSecondary },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && <ProductGridSkeleton />}
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={loading ? [] : products}
        numColumns={2}
        keyExtractor={(item) => item.id}
        columnWrapperStyle={[styles.columnWrapper, { gap: spacing.sm }]}
        contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xl }}
        ListHeaderComponent={renderHeader}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadShop(true)}
            tintColor={colors.accent}
          />
        }
        ListEmptyComponent={
          loading ? undefined : fetchError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้"
              description={fetchError}
              actionLabel="ลองใหม่อีกครั้ง"
              onAction={() => void loadShop(false)}
            />
          ) : (
            <EmptyState
              icon="search-outline"
              title="ไม่พบสินค้าที่ค้นหา"
              description="ลองเปลี่ยนคำค้นหา หรือล้างตัวกรองเพื่อดูสินค้าทั้งหมด"
              actionLabel="ดูสินค้าทั้งหมด"
              onAction={resetFilters}
            />
          )
        }
        renderItem={({ item }) => (
          <View style={[styles.gridItem, { marginBottom: spacing.sm }]}>
            <ProductCard product={item} onPress={() => onSelectProduct(item.id)} />
          </View>
        )}
        ListFooterComponent={
          !loading && totalPages > 1 ? (
            <View style={[styles.pagination, { marginTop: spacing.md, gap: spacing.md }]}>
              <Button
                title="ก่อนหน้า"
                variant="secondary"
                size="md"
                fullWidth={false}
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
              />
              <Text style={[typography.bodyMedium, { color: colors.textSecondary }]}>
                หน้า {page} / {totalPages}
              </Text>
              <Button
                title="ถัดไป"
                variant="secondary"
                size="md"
                fullWidth={false}
                disabled={page >= totalPages}
                onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
              />
            </View>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 48,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
  },
  chip: {
    borderWidth: 1,
  },
  sortRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  sortPill: {
    borderWidth: 1,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  gridItem: {
    width: '48.4%',
  },
  pagination: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
