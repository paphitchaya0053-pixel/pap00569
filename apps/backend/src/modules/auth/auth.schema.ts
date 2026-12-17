import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character');

const emailSchema = z.string().trim().toLowerCase().email().max(255);
const otpCodeSchema = z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code');

export const registerSchema = z
  .object({
    email: emailSchema,
    password: strongPasswordSchema,
    fullName: z.string().trim().min(2).max(120),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{8,15}$/, 'Invalid phone number format')
      .optional(),
    acceptTerms: z.literal(true, {
      errorMap: () => ({ message: 'You must accept Terms of Service' }),
    }),
    acceptPrivacyPolicy: z.literal(true, {
      errorMap: () => ({ message: 'You must accept Privacy Policy' }),
    }),
    marketingConsent: z.boolean().optional().default(false),
  })
  .strict();

export const verifyOtpSchema = z
  .object({
    email: emailSchema,
    otp: otpCodeSchema,
  })
  .strict();

export const resendOtpSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1).max(128),
    deviceName: z.string().trim().min(1).max(120).optional(),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(20).max(512),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    otp: otpCodeSchema,
    newPassword: strongPasswordSchema,
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type ResendOtpInput = z.infer<typeof resendOtpSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
