import { getEnv } from '../config/env.js';
import { getLogger, maskEmail } from './logger.js';

export interface OtpDispatchPayload {
  email: string;
  otp: string;
  purpose: 'email_verify' | 'password_reset';
  expiresMinutes: number;
}

export async function dispatchOtpEmail(payload: OtpDispatchPayload): Promise<void> {
  const env = getEnv();
  const logger = getLogger();

  // In production, integrate an email provider (e.g., AWS SES / Postmark / Resend) via HTTPS API.
  // Never log raw OTPs in production logs or return them in HTTP responses.
  if (env.NODE_ENV === 'development') {
    logger.info(
      {
        maskedRecipient: maskEmail(payload.email),
        purpose: payload.purpose,
        expiresMinutes: payload.expiresMinutes,
        devOnlyOtpPreview: payload.otp,
      },
      'Dispatched OTP email (development preview)'
    );
    return;
  }

  logger.info(
    {
      maskedRecipient: maskEmail(payload.email),
      purpose: payload.purpose,
      expiresMinutes: payload.expiresMinutes,
    },
    'Queued OTP email delivery'
  );
}
