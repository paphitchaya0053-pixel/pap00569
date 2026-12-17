import { z } from 'zod';

export const reviewProductParamsSchema = z
  .object({
    productId: z.string().uuid('Invalid product ID'),
  })
  .strict();

export const reviewIdParamsSchema = z
  .object({
    reviewId: z.string().uuid('Invalid review ID'),
  })
  .strict();

export const listReviewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).max(200).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  })
  .strict();

const safeImageKeySchema = z
  .string()
  .trim()
  .regex(/^(review|product|avatar)\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i, 'Invalid image key')
  .max(512);

export const createReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    title: z.string().trim().min(2).max(120),
    body: z.string().trim().min(2).max(2000),
    imageKey: safeImageKeySchema.nullable().optional(),
  })
  .strict();

export const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    title: z.string().trim().min(2).max(120).optional(),
    body: z.string().trim().min(2).max(2000).optional(),
    imageKey: safeImageKeySchema.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: 'At least one field must be provided',
  });

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type UpdateReviewInput = z.infer<typeof updateReviewSchema>;
