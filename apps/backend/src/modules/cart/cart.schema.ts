import { z } from 'zod';

export const upsertCartItemSchema = z
  .object({
    skuId: z.string().uuid('Invalid SKU ID'),
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(100, 'Max 100 per SKU'),
  })
  .strict();

export const cartSkuParamSchema = z
  .object({
    skuId: z.string().uuid('Invalid SKU ID'),
  })
  .strict();

export const validateCouponSchema = z
  .object({
    couponCode: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Invalid coupon code format')
      .transform((v) => v.toUpperCase()),
  })
  .strict();

export const getCartQuerySchema = z
  .object({
    couponCode: z
      .string()
      .trim()
      .min(2)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
  })
  .strict();

export type UpsertCartItemInput = z.infer<typeof upsertCartItemSchema>;
export type ValidateCouponInput = z.infer<typeof validateCouponSchema>;
