import type { ExpoConfig } from 'expo/config';

const appEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'dev';

const envMetadata: Record<
  string,
  { name: string; androidPackage: string; iosBundleId: string }
> = {
  dev: {
    name: 'SecureShop (Dev)',
    androidPackage: 'com.example.secureshop.dev',
    iosBundleId: 'com.example.secureshop.dev',
  },
  staging: {
    name: 'SecureShop (Staging)',
    androidPackage: 'com.example.secureshop.staging',
    iosBundleId: 'com.example.secureshop.staging',
  },
  prod: {
    name: 'SecureShop',
    androidPackage: 'com.example.secureshop',
    iosBundleId: 'com.example.secureshop',
  },
};

const currentMeta = envMetadata[appEnv] ?? envMetadata.dev!;

/**
 * Expo Configuration (Compatible with Expo Go & EAS Build).
 *
 * NATIVE HARDENING NOTE (Applied when moving from Expo Go -> EAS Development/Production Build):
 * 1. SSL / Certificate Pinning: Enable via EAS Config Plugin / native OkHttp CertificatePinner
 *    (Android) & TrustKit/URLSession delegate (iOS) with primary + backup SPKI pins.
 * 2. Code Obfuscation: Enable ProGuard / R8 minifyEnabled & shrinkResources on Android release.
 * 3. Deep Link Verification: Upgrade `scheme: "secureshop"` to verified Android App Links
 *    (`intentFilters` with `autoVerify: true`) and iOS Universal Links (`associatedDomains`).
 */
const config: ExpoConfig = {
  name: currentMeta.name,
  slug: 'secure-ecommerce-mobile',
  version: '1.0.0',
  orientation: 'portrait',
  scheme: 'secureshop',
  userInterfaceStyle: 'light',
  ios: {
    supportsTablet: false,
    bundleIdentifier: currentMeta.iosBundleId,
    buildNumber: '1',
    infoPlist: {
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: false,
      },
      NSFaceIDUsageDescription: 'Protect your shopping account and checkout actions with Face ID.',
      NSCameraUsageDescription: 'Take product review or profile photos.',
      NSPhotoLibraryUsageDescription: 'Select review or profile images from your library.',
    },
  },
  android: {
    package: currentMeta.androidPackage,
    versionCode: 1,
    permissions: ['USE_BIOMETRIC', 'USE_FINGERPRINT'],
  },
  plugins: [
    'expo-secure-store',
    'expo-local-authentication',
    'expo-font',
    'expo-splash-screen',
    'expo-status-bar',
    [
      'expo-image-picker',
      {
        photosPermission: 'Allow SecureShop to access your photos for profile and review images.',
        cameraPermission: 'Allow SecureShop to use the camera for review images.',
      },
    ],
  ],
  extra: {
    appEnv,
  },
};

export default config;
