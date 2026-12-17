import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';

export type MainTabKey = 'home' | 'categories' | 'cart' | 'orders' | 'profile';

interface TabConfig {
  key: MainTabKey;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}

const TABS: readonly TabConfig[] = [
  { key: 'home', label: 'หน้าแรก', activeIcon: 'home', inactiveIcon: 'home-outline' },
  {
    key: 'categories',
    label: 'หมวดหมู่',
    activeIcon: 'grid',
    inactiveIcon: 'grid-outline',
  },
  { key: 'cart', label: 'ตะกร้า', activeIcon: 'cart', inactiveIcon: 'cart-outline' },
  {
    key: 'orders',
    label: 'ออเดอร์',
    activeIcon: 'receipt',
    inactiveIcon: 'receipt-outline',
  },
  { key: 'profile', label: 'โปรไฟล์', activeIcon: 'person', inactiveIcon: 'person-outline' },
];

export interface BottomTabBarProps {
  activeTab: MainTabKey;
  cartCount?: number;
  onSelectTab: (tab: MainTabKey) => void;
}

export function BottomTabBar({
  activeTab,
  cartCount = 0,
  onSelectTab,
}: BottomTabBarProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();

  return (
    <View
      style={[
        styles.bar,
        shadows.sticky,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      {TABS.map((tab) => {
        const active = activeTab === tab.key;
        const color = active ? colors.accent : colors.textMuted;
        const showBadge = tab.key === 'cart' && cartCount > 0;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={tab.label}
            onPress={() => onSelectTab(tab.key)}
            style={styles.tabItem}
          >
            <View style={styles.iconWrapper}>
              <Ionicons
                name={active ? tab.activeIcon : tab.inactiveIcon}
                size={22}
                color={color}
              />
              {showBadge && (
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor: colors.danger,
                      borderRadius: radius.full,
                      borderColor: colors.surface,
                    },
                  ]}
                >
                  <Text style={[typography.badge, { color: colors.textInverse, fontSize: 10 }]}>
                    {cartCount > 99 ? '99+' : String(cartCount)}
                  </Text>
                </View>
              )}
            </View>
            <Text
              style={[
                active ? typography.captionSemibold : typography.caption,
                { color, fontSize: 11, marginTop: 2 },
              ]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  iconWrapper: {
    position: 'relative',
    paddingHorizontal: 6,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
});
