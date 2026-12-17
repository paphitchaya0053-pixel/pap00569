import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters long')
  .max(128, 'Password must be at most 128 characters long')
  .regex(/[a-z]/, 'Password must contain a lowercase letter')
  .regex(/[A-Z]/, 'Password must contain an uppercase letter')
  .regex(/[0-9]/, 'Password must contain a digit')
  .regex(/[^A-Za-z0-9]/, 'Password must contain a special character');

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{8,15}$/, 'Invalid phone number format')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.phone !== undefined, {
    message: 'At least one allowed field must be provided',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordSchema,
  })
  .strict();

export const deleteAccountSchema = z
  .object({
    password: z.string().min(1).max(128),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const userIdParamSchema = z
  .object({
    userId: z.string().uuid('Invalid user ID'),
  })
  .strict();

export const adminUpdateRoleSchema = z
  .object({
    role: z.enum(['customer', 'admin']),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
export type AdminUpdateRoleInput = z.infer<typeof adminUpdateRoleSchema>;
