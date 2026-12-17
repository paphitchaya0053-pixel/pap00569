import {
  IBMPlexSansThai_400Regular,
  IBMPlexSansThai_500Medium,
  IBMPlexSansThai_600SemiBold,
  IBMPlexSansThai_700Bold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans-thai';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BottomTabBar, Button, EmptyState, type MainTabKey } from './src/components/ui';
import { mobileEnv } from './src/config/env';
import { AuthScreen } from './src/screens/AuthScreen';
import { CartCheckoutScreen } from './src/screens/CartCheckoutScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { ShopScreen } from './src/screens/ShopScreen';
import { promptBiometricUnlock } from './src/security/biometricLock';
import { setSessionExpiredListener } from './src/services/apiClient';
import { hostedCheckoutPaymentAdapter } from './src/services/paymentAdapter';
import { fetchCart } from './src/services/shopApi';
import { getAccessToken, isBiometricLockEnabled } from './src/storage/tokenStorage';
import { ThemeProvider, useTheme } from './src/theme';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  override render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={styles.errorBoundaryRoot}>
          <EmptyState
            icon="alert-circle-outline"
            title="ไม่สามารถแสดงหน้าจอได้"
            description="เกิดข้อผิดพลาดชั่วคราวในแอป กรุณาลองโหลดหน้าจอใหม่อีกครั้ง"
            actionLabel="ลองใหม่อีกครั้ง"
            onAction={() => this.setState({ hasError: false, message: '' })}
          />
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

function MainAppShell(): React.JSX.Element {
  const { colors, radius, spacing, typography } = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    IBMPlexSansThai_400Regular,
    IBMPlexSansThai_500Medium,
    IBMPlexSansThai_600SemiBold,
    IBMPlexSansThai_700Bold,
  });

  const [checkingSession, setCheckingSession] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [biometricLocked, setBiometricLocked] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTabKey>('home');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [networkError, setNetworkError] = useState<string | null>(mobileEnv.configError);
  const [splashDismissed, setSplashDismissed] = useState(false);

  const hideSplashSafely = useCallback(() => {
    setSplashDismissed(true);
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  const refreshCartBadge = useCallback(async () => {
    if (!mobileEnv.apiBaseUrl) {
      return;
    }
    try {
      const cart = await fetchCart();
      const total = cart.items.reduce((acc, item) => acc + item.quantity, 0);
      setCartCount(total);
    } catch {
      // Keep last known badge count on transient errors
    }
  }, []);

  const handleBiometricGate = useCallback(async () => {
    try {
      const enabled = await isBiometricLockEnabled();
      if (!enabled) {
        setBiometricLocked(false);
        return;
      }
      setBiometricLocked(true);
      const res = await promptBiometricUnlock('Unlock SecureShop');
      if (res.success) {
        setBiometricLocked(false);
      }
    } catch {
      setBiometricLocked(false);
    }
  }, []);

  useEffect(() => {
    setSessionExpiredListener(() => {
      setAuthenticated(false);
      setSelectedProductId(null);
      setCartCount(0);
      Alert.alert('Session Expired', 'Please sign in again.');
    });
    return () => setSessionExpiredListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    // Safety guard: never allow splash screen to block UI forever
    const fallbackTimer = setTimeout(() => {
      if (active) {
        setCheckingSession(false);
        hideSplashSafely();
      }
    }, 4000);

    (async () => {
      try {
        const token = await getAccessToken();
        if (!active) return;
        const hasSession = Boolean(token);
        setAuthenticated(hasSession);
        if (hasSession) {
          await handleBiometricGate();
          void refreshCartBadge();
        }
      } catch {
        if (active) {
          setAuthenticated(false);
        }
      } finally {
        clearTimeout(fallbackTimer);
        if (active) {
          setCheckingSession(false);
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(fallbackTimer);
    };
  }, [handleBiometricGate, hideSplashSafely, refreshCartBadge]);

  useEffect(() => {
    if ((fontsLoaded || fontError || splashDismissed) && !checkingSession) {
      hideSplashSafely();
    }
  }, [fontsLoaded, fontError, splashDismissed, checkingSession, hideSplashSafely]);

  useEffect(() => {
    const handleDeepLink = async (url: string) => {
      if (!authenticated) return;
      const parsed = Linking.parse(url);
      if (parsed.path === 'checkout/result' && typeof parsed.queryParams?.orderId === 'string') {
        try {
          const status = await hostedCheckoutPaymentAdapter.verifyPaymentStatus(
            parsed.queryParams.orderId
          );
          Alert.alert(
            'Payment Update',
            `Order ${status.orderNumber}: ${status.orderStatus}`
          );
          setActiveTab('orders');
        } catch {
          setActiveTab('orders');
        }
      }
    };

    const sub = Linking.addEventListener('url', (event) => {
      void handleDeepLink(event.url);
    });
    return () => sub.remove();
  }, [authenticated]);

  if ((!fontsLoaded && !fontError && !splashDismissed) || checkingSession) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={[typography.caption, { color: colors.textSecondary, marginTop: spacing.sm }]}>
          กำลังเตรียม SecureShop...
        </Text>
      </View>
    );
  }

  if (!authenticated) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <StatusBar style="dark" />
        {mobileEnv.configError && (
          <SafeAreaView edges={['top']} style={{ backgroundColor: colors.warningSoft }}>
            <View
              style={[
                styles.offlineBanner,
                {
                  backgroundColor: colors.warningSoft,
                  borderBottomColor: colors.warning,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                  gap: spacing.xs,
                },
              ]}
            >
              <Ionicons name="cloud-offline-outline" size={16} color={colors.warning} />
              <Text style={[typography.captionSemibold, { color: colors.warning, flex: 1 }]}>
                {mobileEnv.configError}
              </Text>
            </View>
          </SafeAreaView>
        )}
        <AuthScreen
          onAuthenticated={() => {
            setAuthenticated(true);
            void refreshCartBadge();
          }}
        />
      </View>
    );
  }

  if (biometricLocked) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background, padding: spacing.xl }]}>
        <View
          style={[
            styles.lockIconBox,
            {
              backgroundColor: colors.accentSoft,
              borderRadius: radius.full,
              marginBottom: spacing.md,
            },
          ]}
        >
          <Ionicons name="finger-print" size={38} color={colors.accent} />
        </View>
        <Text style={[typography.h2, { color: colors.textPrimary, marginBottom: spacing.xs }]}>
          SecureShop ถูกล็อกไว้
        </Text>
        <Text
          style={[
            typography.body,
            { color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg },
          ]}
        >
          ยืนยันตัวตนด้วย Biometrics เพื่อเข้าใช้งานบัญชีของคุณอย่างปลอดภัย
        </Text>
        <Button
          title="ปลดล็อกด้วย Biometrics"
          iconName="lock-open-outline"
          onPress={() => void handleBiometricGate()}
          fullWidth={false}
        />
      </SafeAreaView>
    );
  }

  const isShopTab = activeTab === 'home' || activeTab === 'categories';

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      {networkError && (
        <View
          style={[
            styles.offlineBanner,
            {
              backgroundColor: colors.dangerSoft,
              borderBottomColor: colors.danger,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              gap: spacing.xs,
            },
          ]}
        >
          <Ionicons name="cloud-offline-outline" size={16} color={colors.danger} />
          <Text style={[typography.captionSemibold, { color: colors.danger, flex: 1 }]}>
            {networkError}
          </Text>
        </View>
      )}

      <View style={[styles.content, { backgroundColor: colors.background }]}>
        {isShopTab && selectedProductId && (
          <ProductDetailScreen
            productId={selectedProductId}
            onBack={() => setSelectedProductId(null)}
            onCartChanged={() => void refreshCartBadge()}
            onAddedToCart={() => {
              setSelectedProductId(null);
              void refreshCartBadge();
              setActiveTab('cart');
            }}
          />
        )}

        {isShopTab && !selectedProductId && (
          <ShopScreen
            mode={activeTab === 'categories' ? 'categories' : 'home'}
            onSelectProduct={(id) => setSelectedProductId(id)}
            onNetworkError={setNetworkError}
          />
        )}

        {activeTab === 'cart' && (
          <CartCheckoutScreen
            onOrderCreated={() => {
              setCartCount(0);
              setActiveTab('orders');
            }}
            onNetworkError={setNetworkError}
            onBrowseShop={() => setActiveTab('home')}
            onCartCountChange={setCartCount}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        {activeTab === 'orders' && (
          <OrdersScreen
            onNetworkError={setNetworkError}
            onBrowseShop={() => setActiveTab('home')}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileScreen
            onSignedOut={() => {
              setAuthenticated(false);
              setSelectedProductId(null);
              setCartCount(0);
            }}
          />
        )}
      </View>

      <BottomTabBar
        activeTab={activeTab}
        cartCount={cartCount}
        onSelectTab={(tab) => {
          setSelectedProductId(null);
          setActiveTab(tab);
        }}
      />
    </SafeAreaView>
  );
}

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider mode="light">
        <AppErrorBoundary>
          <MainAppShell />
        </AppErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  errorBoundaryRoot: { flex: 1, justifyContent: 'center', backgroundColor: '#F8FAFC' },
  lockIconBox: {
    width: 76,
    height: 76,
    justifyContent: 'center',
    alignItems: 'center',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
});
