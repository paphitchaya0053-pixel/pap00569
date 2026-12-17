import { clearTokens, saveTokens } from '../storage/tokenStorage';
import type { Address, ConsentRecord, LoginResult, UserProfile } from '../types/api';
import { apiRequest } from './apiClient';

export async function registerUser(input: {
  email: string;
  password: string;
  fullName: string;
  acceptTerms: true;
  acceptPrivacyPolicy: true;
  marketingConsent?: boolean;
}): Promise<{ userId: string; email: string; verificationRequired: boolean }> {
  return apiRequest('/auth/register', {
    method: 'POST',
    body: input,
  });
}

export async function verifyEmailOtp(input: {
  email: string;
  otp: string;
}): Promise<{ verified: boolean }> {
  return apiRequest('/auth/verify-otp', {
    method: 'POST',
    body: input,
  });
}

export async function resendOtp(email: string): Promise<{ sent: boolean }> {
  return apiRequest('/auth/resend-otp', {
    method: 'POST',
    body: { email },
  });
}

export async function forgotPassword(email: string): Promise<{ sent: boolean }> {
  return apiRequest('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export async function resetPassword(input: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ reset: boolean }> {
  return apiRequest('/auth/reset-password', {
    method: 'POST',
    body: input,
  });
}

export async function loginUser(input: {
  email: string;
  password: string;
  deviceName?: string;
}): Promise<LoginResult> {
  const result = await apiRequest<LoginResult>('/auth/login', {
    method: 'POST',
    body: input,
  });
  await saveTokens(result.accessToken, result.refreshToken);
  return result;
}

export async function logoutUser(): Promise<void> {
  try {
    await apiRequest('/auth/logout', {
      method: 'POST',
      authenticated: true,
    });
  } finally {
    await clearTokens();
  }
}

export async function fetchMyProfile(): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>('/users/me', {
    authenticated: true,
  });
  return res.user;
}

export async function updateMyProfile(input: {
  fullName?: string;
  phone?: string | null;
}): Promise<UserProfile> {
  const res = await apiRequest<{ user: UserProfile }>('/users/me', {
    method: 'PATCH',
    body: input,
    authenticated: true,
  });
  return res.user;
}

export async function fetchMyAddresses(): Promise<Address[]> {
  const res = await apiRequest<{ addresses: Address[] }>('/addresses', {
    authenticated: true,
  });
  return res.addresses;
}

export async function createAddress(input: {
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  subdistrict: string;
  district: string;
  province: string;
  postalCode: string;
  isDefault?: boolean;
}): Promise<Address> {
  const res = await apiRequest<{ address: Address }>('/addresses', {
    method: 'POST',
    body: input,
    authenticated: true,
  });
  return res.address;
}

export async function deleteAddress(addressId: string): Promise<void> {
  await apiRequest(`/addresses/${addressId}`, {
    method: 'DELETE',
    authenticated: true,
  });
}

export async function fetchMyConsents(): Promise<ConsentRecord[]> {
  const res = await apiRequest<{ consents: ConsentRecord[] }>('/consents', {
    authenticated: true,
  });
  return res.consents;
}

export async function updateConsent(input: {
  consentType: ConsentRecord['consentType'];
  granted: boolean;
}): Promise<ConsentRecord> {
  const res = await apiRequest<{ consent: ConsentRecord }>('/consents', {
    method: 'PUT',
    body: input,
    authenticated: true,
  });
  return res.consent;
}

export async function deleteMyAccount(password: string): Promise<void> {
  await apiRequest('/users/me', {
    method: 'DELETE',
    body: { password },
    authenticated: true,
  });
  await clearTokens();
}
