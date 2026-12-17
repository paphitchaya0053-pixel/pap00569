import { z } from 'zod';

export const addressIdParamSchema = z
  .object({
    addressId: z.string().uuid('Invalid address ID'),
  })
  .strict();

export const createAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(50),
    recipientName: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Invalid phone number format'),
    line1: z.string().trim().min(3).max(255),
    line2: z.string().trim().max(255).nullable().optional().default(null),
    subdistrict: z.string().trim().min(1).max(100),
    district: z.string().trim().min(1).max(100),
    province: z.string().trim().min(1).max(100),
    postalCode: z.string().trim().regex(/^[0-9A-Za-z-]{3,20}$/, 'Invalid postal code'),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Must be a 2-letter ISO country code')
      .optional()
      .default('TH'),
    isDefault: z.boolean().optional().default(false),
  })
  .strict();

export const updateAddressSchema = z
  .object({
    label: z.string().trim().min(1).max(50).optional(),
    recipientName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().regex(/^\+?[0-9]{8,15}$/, 'Invalid phone number format').optional(),
    line1: z.string().trim().min(3).max(255).optional(),
    line2: z.string().trim().max(255).nullable().optional(),
    subdistrict: z.string().trim().min(1).max(100).optional(),
    district: z.string().trim().min(1).max(100).optional(),
    province: z.string().trim().min(1).max(100).optional(),
    postalCode: z.string().trim().regex(/^[0-9A-Za-z-]{3,20}$/, 'Invalid postal code').optional(),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Must be a 2-letter ISO country code')
      .optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
