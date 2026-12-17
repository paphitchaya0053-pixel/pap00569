import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, InputField } from '../components/ui';
import {
  forgotPassword,
  loginUser,
  registerUser,
  resendOtp,
  resetPassword,
  verifyEmailOtp,
} from '../services/authApi';
import { useTheme } from '../theme';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface AuthScreenProps {
  onAuthenticated: () => void;
}

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

export function AuthScreen({ onAuthenticated }: AuthScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [otp, setOtp] = useState('');
  const [acceptPdpa, setAcceptPdpa] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const clearErrors = () => {
    setFormError(null);
    setEmailError(null);
    setPasswordError(null);
  };

  const switchMode = (nextMode: AuthMode) => {
    clearErrors();
    setMode(nextMode);
  };

  const handleLogin = async () => {
    clearErrors();
    if (!email.trim()) {
      setEmailError('กรุณากรอกอีเมล');
      return;
    }
    if (!password) {
      setPasswordError('กรุณากรอกรหัสผ่าน');
      return;
    }

    setLoading(true);
    try {
      await loginUser({
        email: email.trim(),
        password,
        deviceName: `Expo Go (${Platform.OS})`,
      });
      onAuthenticated();
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Sign In Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    clearErrors();
    if (!email.trim()) {
      setEmailError('กรุณากรอกอีเมล');
      return;
    }
    if (!fullName.trim()) {
      setFormError('กรุณากรอกชื่อ-นามสกุล');
      return;
    }
    if (!acceptPdpa) {
      const msg = 'Please accept Terms of Service and Privacy Policy.';
      setFormError(msg);
      Alert.alert('Consent Required', msg);
      return;
    }
    setLoading(true);
    try {
      await registerUser({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        acceptTerms: true,
        acceptPrivacyPolicy: true,
        marketingConsent,
      });
      Alert.alert('Verify Email', 'Enter the 6-digit OTP sent to your email.');
      switchMode('verify');
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Registration Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    clearErrors();
    setLoading(true);
    try {
      await verifyEmailOtp({ email: email.trim(), otp: otp.trim() });
      Alert.alert('Verified', 'Email verified successfully. You can now sign in.');
      switchMode('login');
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Verification Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    clearErrors();
    setLoading(true);
    try {
      await resendOtp(email.trim());
      Alert.alert('OTP Sent', 'If the account is eligible, a new OTP has been sent.');
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Notice', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    clearErrors();
    setLoading(true);
    try {
      await forgotPassword(email.trim());
      Alert.alert('Check Email', 'If the account exists, a password reset OTP has been sent.');
      switchMode('reset');
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Error', msg);
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    clearErrors();
    setLoading(true);
    try {
      await resetPassword({
        email: email.trim(),
        otp: otp.trim(),
        newPassword: password,
      });
      Alert.alert('Password Reset', 'Your password was updated. Please sign in.');
      setPassword('');
      setOtp('');
      switchMode('login');
    } catch (err) {
      const msg = mapUiErrorMessage(err);
      setFormError(msg);
      Alert.alert('Reset Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  const onPrimaryPress = () => {
    if (mode === 'login') return void handleLogin();
    if (mode === 'register') return void handleRegister();
    if (mode === 'verify') return void handleVerifyOtp();
    if (mode === 'forgot') return void handleForgotPassword();
    return void handleResetPassword();
  };

  const modeTitle =
    mode === 'login'
      ? 'ยินดีต้อนรับกลับมา'
      : mode === 'register'
        ? 'สร้างบัญชีใหม่'
        : mode === 'verify'
          ? 'ยืนยันอีเมลด้วย OTP'
          : mode === 'forgot'
            ? 'กู้คืนรหัสผ่าน'
            : 'ตั้งรหัสผ่านใหม่';

  const modeSubtitle =
    mode === 'login'
      ? 'เข้าสู่ระบบอย่างปลอดภัยเพื่อเลือกซื้อสินค้าและติดตามออเดอร์'
      : mode === 'register'
        ? 'สมัครสมาชิกเพื่อรับสิทธิพิเศษและจัดการคำสั่งซื้อได้สะดวก'
        : mode === 'verify'
          ? 'กรอกรหัส OTP 6 หลักที่ส่งไปยังอีเมลของคุณ'
          : mode === 'forgot'
            ? 'กรอกอีเมลของคุณเพื่อรับรหัส OTP สำหรับรีเซ็ตรหัสผ่าน'
            : 'กรอกรหัส OTP และกำหนดรหัสผ่านใหม่ที่ปลอดภัย';

  const buttonLabel =
    mode === 'login'
      ? 'เข้าสู่ระบบ'
      : mode === 'register'
        ? 'สร้างบัญชี'
        : mode === 'verify'
          ? 'ยืนยัน OTP'
          : mode === 'forgot'
            ? 'ส่งรหัส OTP'
            : 'ยืนยันเปลี่ยนรหัสผ่าน';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[styles.container, { padding: spacing.xl }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.brandSection, { marginBottom: spacing.xl }]}>
            <View
              style={[
                styles.logoBadge,
                shadows.md,
                {
                  backgroundColor: colors.primary,
                  borderRadius: radius.lg,
                  marginBottom: spacing.md,
                },
              ]}
            >
              <Ionicons name="shield-checkmark" size={30} color={colors.textInverse} />
            </View>
            <Text style={[typography.display, { color: colors.textPrimary }]}>SecureShop</Text>
            <Text
              style={[
                typography.caption,
                { color: colors.accent, marginTop: 2 },
              ]}
            >
              Minimal Tech & Lifestyle Store
            </Text>
          </View>

          <View
            style={[
              styles.formCard,
              shadows.sm,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radius.lg,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[typography.h2, { color: colors.textPrimary }]}>{modeTitle}</Text>
            <Text
              style={[
                typography.caption,
                { color: colors.textSecondary, marginTop: spacing.xxs, marginBottom: spacing.lg },
              ]}
            >
              {modeSubtitle}
            </Text>

            {formError && (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.dangerSoft,
                    borderColor: colors.danger,
                    borderRadius: radius.sm,
                    padding: spacing.sm,
                    marginBottom: spacing.md,
                    gap: spacing.xs,
                  },
                ]}
              >
                <Ionicons name="warning-outline" size={18} color={colors.danger} />
                <Text style={[typography.caption, { color: colors.danger, flex: 1 }]}>
                  {formError}
                </Text>
              </View>
            )}

            <InputField
              label="อีเมล"
              leadingIcon="mail-outline"
              placeholder="name@example.com"
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              value={email}
              onChangeText={(t) => {
                setEmail(t);
                if (emailError) setEmailError(null);
              }}
              error={emailError}
            />

            {mode === 'register' && (
              <InputField
                label="ชื่อ-นามสกุล"
                leadingIcon="person-outline"
                placeholder="เช่น สมชาย ใจดี"
                value={fullName}
                onChangeText={setFullName}
              />
            )}

            {(mode === 'verify' || mode === 'reset') && (
              <InputField
                label="รหัส OTP 6 หลัก"
                leadingIcon="keypad-outline"
                placeholder="000000"
                keyboardType="number-pad"
                maxLength={6}
                value={otp}
                onChangeText={setOtp}
              />
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <InputField
                label={mode === 'reset' ? 'รหัสผ่านใหม่' : 'รหัสผ่าน'}
                leadingIcon="lock-closed-outline"
                isPassword
                placeholder="••••••••••••"
                helperText={
                  mode === 'login'
                    ? undefined
                    : 'อย่างน้อย 12 ตัวอักษร (ตัวพิมพ์ใหญ่ เล็ก ตัวเลข และสัญลักษณ์)'
                }
                value={password}
                onChangeText={(t) => {
                  setPassword(t);
                  if (passwordError) setPasswordError(null);
                }}
                error={passwordError}
              />
            )}

            {mode === 'register' && (
              <View style={[styles.consentBox, { marginTop: spacing.xs, marginBottom: spacing.md, gap: spacing.sm }]}>
                <View style={styles.switchRow}>
                  <Switch
                    value={acceptPdpa}
                    onValueChange={setAcceptPdpa}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.surface}
                  />
                  <Text style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}>
                    ยอมรับข้อกำหนดการใช้งาน และนโยบายความเป็นส่วนตัว (PDPA) (จำเป็น)
                  </Text>
                </View>
                <View style={styles.switchRow}>
                  <Switch
                    value={marketingConsent}
                    onValueChange={setMarketingConsent}
                    trackColor={{ false: colors.border, true: colors.accent }}
                    thumbColor={colors.surface}
                  />
                  <Text style={[typography.caption, { color: colors.textSecondary, flex: 1 }]}>
                    ยินยอมรับข่าวสารและโปรโมชันพิเศษทางอีเมล (ไม่บังคับ)
                  </Text>
                </View>
              </View>
            )}

            <Button
              title={buttonLabel}
              onPress={onPrimaryPress}
              loading={loading}
              haptic
              style={{ marginTop: spacing.xs }}
            />

            {mode === 'verify' && (
              <Button
                title="ส่งรหัส OTP อีกครั้ง"
                variant="ghost"
                onPress={() => void handleResendOtp()}
                disabled={loading}
                style={{ marginTop: spacing.xs }}
              />
            )}
          </View>

          <View style={[styles.footerLinks, { marginTop: spacing.lg, gap: spacing.xs }]}>
            {mode === 'login' && (
              <>
                <Pressable
                  onPress={() => switchMode('forgot')}
                  style={styles.linkTouch}
                >
                  <Text style={[typography.bodyMedium, { color: colors.accent }]}>
                    ลืมรหัสผ่าน?
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => switchMode('register')}
                  style={styles.linkTouch}
                >
                  <Text style={[typography.body, { color: colors.textSecondary }]}>
                    ยังไม่มีบัญชี?{' '}
                    <Text style={[typography.bodySemibold, { color: colors.accent }]}>
                      สมัครสมาชิก
                    </Text>
                  </Text>
                </Pressable>
              </>
            )}

            {mode !== 'login' && (
              <Pressable onPress={() => switchMode('login')} style={styles.linkTouch}>
                <Text style={[typography.bodySemibold, { color: colors.accent }]}>
                  กลับไปหน้าเข้าสู่ระบบ
                </Text>
              </Pressable>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center' },
  brandSection: {
    alignItems: 'center',
  },
  logoBadge: {
    width: 64,
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
  },
  formCard: {
    borderWidth: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  consentBox: {
    width: '100%',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  footerLinks: {
    alignItems: 'center',
  },
  linkTouch: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
});
