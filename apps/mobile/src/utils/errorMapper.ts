import { ApiClientError } from '../services/apiClient';

const USER_FRIENDLY_ERROR_MESSAGES: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: 'Invalid email or password.',
  AUTH_ACCOUNT_LOCKED: 'Account temporarily locked due to repeated failed attempts. Please wait and try again.',
  AUTH_EMAIL_NOT_VERIFIED: 'Please verify your email address with the 6-digit OTP first.',
  AUTH_TOKEN_REUSE_DETECTED: 'Your session was terminated for security. Please sign in again.',
  AUTH_TOKEN_EXPIRED: 'Your session expired. Please sign in again.',
  RATE_LIMIT_EXCEEDED: 'Too many requests. Please wait a moment before trying again.',
  INSUFFICIENT_STOCK: 'Requested quantity is no longer available in stock.',
  COUPON_INVALID: 'Coupon code is invalid or inactive.',
  COUPON_EXPIRED: 'This coupon has expired.',
  COUPON_MIN_ORDER_NOT_MET: 'Your order does not meet the minimum amount for this coupon.',
  COUPON_QUOTA_EXHAUSTED: 'This coupon has reached its redemption limit.',
  COUPON_USER_LIMIT_REACHED: 'You have already used this coupon the maximum number of times.',
  REVIEW_NOT_ELIGIBLE: 'You can only review products from delivered orders.',
  NETWORK_OFFLINE: 'Unable to reach the server. Check your internet connection.',
  REQUEST_TIMEOUT: 'The request timed out. Please try again.',
  CONFIG_MISSING: 'กรุณาตั้งค่า EXPO_PUBLIC_API_BASE_URL ในไฟล์ apps/mobile/.env เพื่อเชื่อมต่อ Backend',
};

export function mapUiErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ApiClientError) {
    return USER_FRIENDLY_ERROR_MESSAGES[err.code] ?? err.message ?? fallback;
  }
  return fallback;
}
