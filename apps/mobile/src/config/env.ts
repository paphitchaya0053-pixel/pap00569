const rawEnv = process.env.EXPO_PUBLIC_APP_ENV ?? 'dev';
const rawApiBaseUrl =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? process.env.EXPO_PUBLIC_API_URL ?? '';
const rawStripePublishableKey = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

export type MobileAppEnv = 'dev' | 'staging' | 'prod';

function parseAppEnv(value: string): MobileAppEnv {
  if (value === 'dev' || value === 'staging' || value === 'prod') {
    return value;
  }
  return 'dev';
}

function validateApiBaseUrl(
  value: string,
  appEnv: MobileAppEnv
): { apiBaseUrl: string | null; configError: string | null } {
  if (!value.trim()) {
    return {
      apiBaseUrl: null,
      configError:
        'ยังไม่ได้ตั้งค่า EXPO_PUBLIC_API_BASE_URL ใน apps/mobile/.env (คัดลอกจาก .env.example และระบุ URL ของ Backend HTTPS)',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return {
      apiBaseUrl: null,
      configError: `EXPO_PUBLIC_API_BASE_URL ไม่ใช่ URL ที่ถูกต้อง: ${value}`,
    };
  }

  // OWASP MASVS-NETWORK: Enforce HTTPS in staging, production, and non-dev builds
  if ((!__DEV__ || appEnv !== 'dev') && parsed.protocol !== 'https:') {
    return {
      apiBaseUrl: null,
      configError: 'Staging/Production ต้องใช้ https:// สำหรับ EXPO_PUBLIC_API_BASE_URL เท่านั้น',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      apiBaseUrl: null,
      configError: 'EXPO_PUBLIC_API_BASE_URL ต้องขึ้นต้นด้วย https:// หรือ http://',
    };
  }

  return {
    apiBaseUrl: value.trim().replace(/\/+$/, ''),
    configError: null,
  };
}

const appEnv = parseAppEnv(rawEnv);
const validation = validateApiBaseUrl(rawApiBaseUrl, appEnv);

export const mobileEnv = {
  appEnv,
  apiBaseUrl: validation.apiBaseUrl,
  configError: validation.configError,
  stripePublishableKey: rawStripePublishableKey,
};

export function requireApiBaseUrl(): string {
  if (!mobileEnv.apiBaseUrl) {
    throw new Error(
      mobileEnv.configError ??
        'EXPO_PUBLIC_API_BASE_URL is not configured.'
    );
  }
  return mobileEnv.apiBaseUrl;
}
