import { z } from 'zod';

export const paymentOrderParamSchema = z
  .object({
    orderId: z.string().uuid('Invalid order ID'),
  })
  .strict();

export const stripeWebhookPayloadSchema = z.object({
  id: z.string().min(3).max(128),
  type: z.string().min(3).max(100),
  data: z.object({
    object: z.object({
      id: z.string().min(3).max(128),
      amount_received: z.number().int().nonnegative().optional(),
      amount: z.number().int().nonnegative().optional(),
      currency: z.string().min(3).max(10).optional(),
      metadata: z
        .object({
          orderId: z.string().uuid().optional(),
        })
        .passthrough()
        .optional(),
      last_payment_error: z
        .object({
          code: z.string().max(64).optional(),
        })
        .optional(),
    }),
  }),
});
