import { z } from 'zod';

export const SORT_KEYS = ['newest', 'price_asc', 'price_desc', 'name_asc'] as const;
export type ProductSortKey = (typeof SORT_KEYS)[number];

export const listProductsQuerySchema = z
  .object({
    q: z.string().trim().max(100).optional(),
    categorySlug: z
      .string()
      .trim()
      .regex(/^[a-z0-9-]+$/, 'Invalid category slug')
      .max(120)
      .optional(),
    minPriceMinor: z.coerce.number().int().min(0).optional(),
    maxPriceMinor: z.coerce.number().int().min(0).optional(),
    inStockOnly: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    sortBy: z.enum(SORT_KEYS).optional().default('newest'),
    page: z.coerce.number().int().min(1).max(500).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

export const productIdParamSchema = z
  .object({
    productId: z.string().uuid('Invalid product ID'),
  })
  .strict();

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
