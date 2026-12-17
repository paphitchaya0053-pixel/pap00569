# Transitioning from Expo Go to EAS Build & Store Readiness

## 1. Android Signing & Build (Preview `.apk` & Production `.aab`)

1. Generate an **Android Upload Keystore** securely on your workstation (NEVER commit `.jks` or keystore passwords to Git — `.gitignore` blocks `*.jks` and `*.keystore`):
   - Option A (Recommended): Let EAS manage credentials encrypted in EAS Servers (`eas credentials`).
   - Option B (Local generation):
     ```bash
     keytool -genkeypair -v -storetype PKCS12 -keystore upload-keystore.jks \
       -keyalg RSA -keysize 2048 -validity 10000 -alias upload
     ```
2. Build **Preview APK** (Staging testing on physical Android devices):
   ```bash
   cd apps/mobile
   eas build --platform android --profile preview
   ```
3. Build **Production AAB** for Google Play Console:
   ```bash
   eas build --platform android --profile production
   ```
   *(Enable Google Play App Signing so Google holds the final app signing key and your `.jks` acts only as the upload key.)*

## 2. iOS Signing, TestFlight & App Store Connect

1. Enroll in Apple Developer Program and configure `com.example.secureshop` in App Store Connect.
2. Let EAS manage Distribution Certificate & Provisioning Profile (`eas credentials` — never commit `.p12` or `.mobileprovision`).
3. Build & submit to TestFlight:
   ```bash
   cd apps/mobile
   eas build --platform ios --profile production
   eas submit --platform ios --profile production
   ```

## 3. Native Hardening Before Production Release

When switching from **Expo Go** to **EAS Development / Production Build**:
1. **SSL / Certificate Pinning (with Backup Pin & Rotation Plan):**
   - Pin SPKI SHA-256 hashes of your API's Leaf/Intermediate CA **plus** at least one pre-generated backup pin (e.g., Let's Encrypt / DigiCert backup intermediate).
   - Android: Configure `network_security_config.xml` `<pin-set expiration="...">` and OkHttp `CertificatePinner` via an Expo Config Plugin.
   - iOS: Configure TrustKit or custom `URLSessionDelegate` pinning.
   - **Rotation:** Ship new backup pin in an app update *before* rotating server certificates; monitor pinning failures via Sentry.
2. **ProGuard / R8 Obfuscation & Shrinking (Android):**
   - Enable `enableProguardInReleaseBuilds = true` and `enableShrinkResourcesInReleaseBuilds = true` via `expo-build-properties`.
   - Keep rules for React Native Hermes/Expo modules and Stripe SDK (`-keep class com.stripe.** { *; }`).
3. **Verified Deep Links (App Links & Universal Links):**
   - Replace custom `secureshop://` checkout callback with HTTPS App Links (`android.intentFilters` + `/.well-known/assetlinks.json`) and iOS Universal Links (`associatedDomains` + `/.well-known/apple-app-site-association`) to prevent URL scheme hijacking.
4. **Test Release Build on Physical Devices:**
   - Verify login, refresh rotation, biometric lock, camera/gallery denial handling, checkout, and deep-link payment verification on real Android & iOS hardware.

## 4. App Store & Google Play Readiness Checklist

- **Privacy Policy URL:** Public HTTPS URL matching PDPA consent version in backend.
- **Google Play Data Safety & Apple App Privacy:** Declare Email, Name, Phone, Shipping Address, Payment status (processed via Stripe), and Crash/Diagnostics if enabled.
- **Minimal Permissions:** Request only Camera, Photo Library, and Biometrics (justified in `Info.plist` & `app.config.ts`). Remove unused permissions.
- **In-App Account Deletion (Mandatory by Apple & Google):** Implemented via `DELETE /api/v1/users/me` with password re-authentication in `ProfileScreen.tsx`.
- **Demo Reviewer Account:** Provide a non-admin verified test customer account + instructions in App Store Review Notes / Play Console App Access.
- **Store Policy Checks Before Submission:**
  - Verify latest Google Play **Target API Level** (`targetSdkVersion`) & Xcode / iOS SDK version requirements in Play Console / App Store Connect.
  - **In-App Purchase (IAP) Policy:** Physical goods shipped to customers may use external gateways (Stripe), whereas digital goods/subscriptions delivered inside the app require Apple IAP / Google Play Billing.
