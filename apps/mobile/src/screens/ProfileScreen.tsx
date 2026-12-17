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
  Switch,
  Text,
  View,
} from 'react-native';
import {
  Badge,
  Button,
  InputField,
  SkeletonBox,
  Toast,
} from '../components/ui';
import {
  checkBiometricAvailability,
  promptBiometricUnlock,
} from '../security/biometricLock';
import {
  createAddress,
  deleteAddress,
  deleteMyAccount,
  fetchMyAddresses,
  fetchMyConsents,
  fetchMyProfile,
  logoutUser,
  updateConsent,
  updateMyProfile,
} from '../services/authApi';
import {
  isBiometricLockEnabled,
  setBiometricLockEnabled,
} from '../storage/tokenStorage';
import { useTheme } from '../theme';
import type { Address, ConsentRecord, UserProfile } from '../types/api';
import { mapUiErrorMessage } from '../utils/errorMapper';

interface ProfileScreenProps {
  onSignedOut: () => void;
}

export function ProfileScreen({ onSignedOut }: ProfileScreenProps): React.JSX.Element {
  const { colors, radius, shadows, spacing, typography } = useTheme();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [marketingGranted, setMarketingGranted] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricSupported, setBiometricSupported] = useState(false);

  const [newLabel, setNewLabel] = useState('Home');
  const [newLine1, setNewLine1] = useState('');
  const [newProvince, setNewProvince] = useState('Bangkok');
  const [newPostal, setNewPostal] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteBox, setShowDeleteBox] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    setTimeout(() => setToastVisible(false), 2400);
  };

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const [user, consents, addrList, bioAvail, bioEnabled] = await Promise.all([
        fetchMyProfile(),
        fetchMyConsents(),
        fetchMyAddresses(),
        checkBiometricAvailability(),
        isBiometricLockEnabled(),
      ]);
      setProfile(user);
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      setAddresses(addrList);
      const marketing = consents.find((c: ConsentRecord) => c.consentType === 'marketing_email');
      setMarketingGranted(Boolean(marketing?.granted));
      setBiometricSupported(bioAvail.supported && bioAvail.enrolled);
      setBiometricEnabled(bioEnabled);
    } catch (err) {
      Alert.alert('Error', mapUiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  const handleSaveProfile = async () => {
    setBusy(true);
    try {
      const updated = await updateMyProfile({
        fullName: fullName.trim(),
        phone: phone.trim() ? phone.trim() : null,
      });
      setProfile(updated);
      showToast('บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว');
    } catch (err) {
      Alert.alert('Update Failed', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async () => {
    if (!newLine1.trim() || !newPostal.trim()) {
      Alert.alert('Validation', 'Please fill street address and postal code.');
      return;
    }
    setBusy(true);
    try {
      await createAddress({
        label: newLabel.trim() || 'Home',
        recipientName: fullName.trim() || 'Customer',
        phone: phone.trim() || '+66800000000',
        line1: newLine1.trim(),
        subdistrict: 'Central',
        district: 'Pathum Wan',
        province: newProvince.trim() || 'Bangkok',
        postalCode: newPostal.trim(),
        isDefault: addresses.length === 0,
      });
      setNewLine1('');
      setNewPostal('');
      await loadAll(true);
      showToast('เพิ่มที่อยู่จัดส่งเรียบร้อยแล้ว');
    } catch (err) {
      Alert.alert('Address Error', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    setBusy(true);
    try {
      await deleteAddress(id);
      await loadAll(true);
      showToast('ลบที่อยู่แล้ว');
    } catch (err) {
      Alert.alert('Error', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMarketing = async (nextValue: boolean) => {
    setMarketingGranted(nextValue);
    try {
      await updateConsent({ consentType: 'marketing_email', granted: nextValue });
      showToast('อัปเดตการยินยอม PDPA แล้ว');
    } catch (err) {
      setMarketingGranted(!nextValue);
      Alert.alert('Error', mapUiErrorMessage(err));
    }
  };

  const handleToggleBiometric = async (nextValue: boolean) => {
    if (nextValue) {
      const res = await promptBiometricUnlock('Enable Biometric Lock for SecureShop');
      if (!res.success) {
        Alert.alert('Biometric Lock', res.errorMessage ?? 'Verification failed');
        return;
      }
    }
    await setBiometricLockEnabled(nextValue);
    setBiometricEnabled(nextValue);
    showToast(nextValue ? 'เปิดใช้งานล็อกด้วยชีวมิติแล้ว' : 'ปิดการใช้งานล็อกด้วยชีวมิติแล้ว');
  };

  const handleDeleteAccount = async () => {
    if (!deletePassword) {
      Alert.alert('Re-authentication Required', 'Enter your password to confirm deletion.');
      return;
    }
    setBusy(true);
    try {
      await deleteMyAccount(deletePassword);
      Alert.alert('Account Deleted', 'Your account and personal data have been erased.');
      onSignedOut();
    } catch (err) {
      Alert.alert('Deletion Failed', mapUiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logoutUser();
      onSignedOut();
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, padding: spacing.md, gap: spacing.sm }]}>
        <SkeletonBox width="50%" height={28} />
        <SkeletonBox height={160} borderRadius={radius.md} />
        <SkeletonBox height={180} borderRadius={radius.md} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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
        <View style={styles.headerRow}>
          <View>
            <Text style={[typography.h1, { color: colors.textPrimary }]}>โปรไฟล์และความปลอดภัย</Text>
            <Text style={[typography.caption, { color: colors.textSecondary }]}>
              {profile?.email}
            </Text>
          </View>
          {profile && (
            <Badge
              label={profile.role === 'admin' ? 'Admin' : 'Verified Member'}
              tone={profile.role === 'admin' ? 'warning' : 'success'}
            />
          )}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadAll(true)}
            tintColor={colors.accent}
          />
        }
      >
        {profile?.role === 'admin' && (
          <View
            style={[
              styles.adminBanner,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
                borderRadius: radius.md,
                padding: spacing.sm,
                marginBottom: spacing.md,
                gap: spacing.xs,
              },
            ]}
          >
            <Ionicons name="shield-outline" size={20} color={colors.warning} />
            <Text style={[typography.caption, { color: colors.warning, flex: 1 }]}>
              Admin role detected: Backoffice operations (catalog, stock, audit logs) are
              restricted to the dedicated Web Admin Portal and enforced server-side.
            </Text>
          </View>
        )}

        {/* Section 1: Personal Info */}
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
            ข้อมูลส่วนตัว
          </Text>
          <InputField
            label="ชื่อ-นามสกุล"
            leadingIcon="person-outline"
            value={fullName}
            onChangeText={setFullName}
          />
          <InputField
            label="เบอร์โทรศัพท์"
            leadingIcon="call-outline"
            value={phone}
            onChangeText={setPhone}
            placeholder="+66812345678"
            keyboardType="phone-pad"
          />
          <Button
            title="บันทึกข้อมูลโปรไฟล์"
            variant="primary"
            loading={busy}
            onPress={() => void handleSaveProfile()}
          />
        </View>

        {/* Section 2: Addresses */}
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
            ที่อยู่จัดส่ง ({addresses.length})
          </Text>

          {addresses.map((addr) => (
            <View
              key={addr.id}
              style={[
                styles.addrRow,
                {
                  borderBottomColor: colors.divider,
                  paddingVertical: spacing.xs,
                  marginBottom: spacing.xs,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: spacing.xs }}>
                <View style={styles.addrTitleRow}>
                  <Text style={[typography.bodySemibold, { color: colors.textPrimary }]}>
                    {addr.label}
                  </Text>
                  {addr.isDefault && <Badge label="ค่าเริ่มต้น" tone="accent" />}
                </View>
                <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  {addr.line1}, {addr.province} {addr.postalCode}
                </Text>
              </View>
              <Pressable
                accessibilityLabel="ลบที่อยู่"
                onPress={() => void handleDeleteAddress(addr.id)}
                hitSlop={8}
                style={styles.deleteAddrBtn}
              >
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          ))}

          <View style={{ marginTop: spacing.xs }}>
            <InputField
              label="ชื่อเรียกที่อยู่"
              leadingIcon="bookmark-outline"
              placeholder="Home / Office"
              value={newLabel}
              onChangeText={setNewLabel}
            />
            <InputField
              label="ที่อยู่ (บ้านเลขที่ / ถนน)"
              leadingIcon="location-outline"
              placeholder="123 ถนนพระราม 1"
              value={newLine1}
              onChangeText={setNewLine1}
            />
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              <View style={{ flex: 1 }}>
                <InputField
                  label="จังหวัด"
                  placeholder="Bangkok"
                  value={newProvince}
                  onChangeText={setNewProvince}
                />
              </View>
              <View style={{ flex: 1 }}>
                <InputField
                  label="รหัสไปรษณีย์"
                  placeholder="10330"
                  value={newPostal}
                  onChangeText={setNewPostal}
                />
              </View>
            </View>
            <Button
              title="เพิ่มที่อยู่ใหม่"
              variant="secondary"
              iconName="add-circle-outline"
              loading={busy}
              onPress={() => void handleAddAddress()}
            />
          </View>
        </View>

        {/* Section 3: PDPA & Biometric Lock */}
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
            ความเป็นส่วนตัว (PDPA) และความปลอดภัย
          </Text>
          <View style={[styles.switchRow, { paddingVertical: spacing.xs }]}>
            <View style={{ flex: 1, paddingRight: spacing.sm }}>
              <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                รับข่าวสารโปรโมชันทางอีเมล (PDPA)
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                สามารถถอนความยินยอมได้ตลอดเวลา
              </Text>
            </View>
            <Switch
              value={marketingGranted}
              onValueChange={(v) => void handleToggleMarketing(v)}
              trackColor={{ false: colors.border, true: colors.accent }}
              thumbColor={colors.surface}
            />
          </View>

          {biometricSupported && (
            <View
              style={[
                styles.switchRow,
                {
                  borderTopWidth: 1,
                  borderTopColor: colors.divider,
                  paddingTop: spacing.sm,
                  marginTop: spacing.xs,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={[typography.bodyMedium, { color: colors.textPrimary }]}>
                  ล็อกแอปด้วย Face ID / ลายนิ้วมือ
                </Text>
                <Text style={[typography.caption, { color: colors.textMuted }]}>
                  ยืนยันตัวตนทุกครั้งที่เปิดแอป
                </Text>
              </View>
              <Switch
                value={biometricEnabled}
                onValueChange={(v) => void handleToggleBiometric(v)}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={colors.surface}
              />
            </View>
          )}
        </View>

        <Button
          title="ออกจากระบบ (เพิกถอน Session)"
          variant="danger"
          iconName="log-out-outline"
          loading={busy}
          onPress={() => void handleLogout()}
          style={{ marginBottom: spacing.sm }}
        />

        <Button
          title="ลบบัญชีและข้อมูลส่วนบุคคล (PDPA)"
          variant="ghost"
          onPress={() => setShowDeleteBox((prev) => !prev)}
        />

        {showDeleteBox && (
          <View
            style={[
              styles.card,
              {
                backgroundColor: colors.dangerSoft,
                borderColor: colors.danger,
                borderRadius: radius.md,
                padding: spacing.md,
                marginTop: spacing.xs,
              },
            ]}
          >
            <Text style={[typography.captionSemibold, { color: colors.danger, marginBottom: spacing.sm }]}>
              กรุณากรอกรหัสผ่านปัจจุบันเพื่อยืนยันการลบบัญชีและข้อมูลส่วนบุคคลอย่างถาวร:
            </Text>
            <InputField
              label="รหัสผ่านปัจจุบัน"
              leadingIcon="lock-closed-outline"
              isPassword
              placeholder="กรอกรหัสผ่าน"
              value={deletePassword}
              onChangeText={setDeletePassword}
            />
            <Button
              title="ยืนยันการลบบัญชีถาวร"
              variant="danger"
              loading={busy}
              onPress={() => void handleDeleteAccount()}
            />
          </View>
        )}
      </ScrollView>

      <Toast visible={toastVisible} message={toastMsg} tone="success" />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topHeader: {
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  card: {
    borderWidth: 1,
  },
  addrRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  addrTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteAddrBtn: {
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
