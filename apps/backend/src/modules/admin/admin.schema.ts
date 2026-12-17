import { z } from 'zod';

const safeImageKeySchema = z
  .string()
  .trim()
  .regex(/^product\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i, 'Invalid product image key')
  .max(512);

export const adminProductIdParamSchema = z
  .object({ productId: z.string().uuid('Invalid product ID') })
  .strict();

export const adminSkuIdParamSchema = z
  .object({ skuId: z.string().uuid('Invalid SKU ID') })
  .strict();

export const adminCouponIdParamSchema = z
  .object({ couponId: z.string().uuid('Invalid coupon ID') })
  .strict();

export const adminOrderIdParamSchema = z
  .object({ orderId: z.string().uuid('Invalid order ID') })
  .strict();

export const createProductSchema = z
  .object({
    categoryId: z.string().uuid('Invalid category ID'),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, 'Slug may contain only lowercase letters, digits, and hyphens')
      .min(2)
      .max(160),
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().max(5000).optional().default(''),
    imageKey: safeImageKeySchema.nullable().optional().default(null),
    status: z.enum(['draft', 'active', 'archived']).optional().default('draft'),
  })
  .strict();

export const updateProductSchema = z
  .object({
    categoryId: z.string().uuid('Invalid category ID').optional(),
    name: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(5000).optional(),
    imageKey: safeImageKeySchema.nullable().optional(),
    status: z.enum(['draft', 'active', 'archived']).optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'At least one field must be provided',
  });

export const createSkuSchema = z
  .object({
    skuCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{2,64}$/, 'Invalid SKU code'),
    attributes: z.record(z.string().max(100)).optional().default({}),
    priceMinor: z.number().int().min(0),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional().default('THB'),
    stockQty: z.number().int().min(0),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const adjustStockSchema = z
  .object({
    stockQty: z.number().int().min(0),
    reason: z.string().trim().min(3).max(250),
  })
  .strict();

export const createCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9_-]{2,40}$/, 'Invalid coupon code'),
    discountType: z.enum(['fixed_minor', 'percentage_bps']),
    discountValue: z.number().int().min(1),
    maxDiscountMinor: z.number().int().min(0).nullable().optional().default(null),
    minOrderMinor: z.number().int().min(0).optional().default(0),
    usageLimit: z.number().int().min(1).nullable().optional().default(null),
    perUserLimit: z.number().int().min(1).optional().default(1),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const updateCouponSchema = z
  .object({
    isActive: z.boolean().optional(),
    usageLimit: z.number().int().min(1).nullable().optional(),
    perUserLimit: z.number().int().min(1).optional(),
    endsAt: z.string().datetime().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'At least one field must be provided',
  });

export const adminListOrdersQuerySchema = z
  .object({
    status: z
      .enum([
        'pending_payment',
        'paid',
        'processing',
        'shipped',
        'delivered',
        'cancelled',
        'refunded',
      ])
      .optional(),
    page: z.coerce.number().int().min(1).max(500).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum(['paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded']),
    reason: z.string().trim().max(250).optional(),
  })
  .strict();

export const listAuditLogsQuerySchema = z
  .object({
    action: z.string().trim().max(64).optional(),
    status: z.enum(['success', 'failure']).optional(),
    page: z.coerce.number().int().min(1).max(500).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(30),
  })
  .strict();

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateSkuInput = z.infer<typeof createSkuSchema>;
export type AdjustStockInput = z.infer<typeof adjustStockSchema>;
export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
