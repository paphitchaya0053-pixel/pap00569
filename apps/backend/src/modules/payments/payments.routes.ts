import express, { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createCheckoutSessionHandler,
  getPaymentStatusHandler,
  stripeWebhookHandler,
} from './payments.controller.js';
import { paymentOrderParamSchema } from './payments.schema.js';

export const paymentsRouter = Router();

paymentsRouter.use(authenticate);

paymentsRouter.post(
  '/orders/:orderId/checkout-session',
  validateRequest({ params: paymentOrderParamSchema }),
  asyncHandler(createCheckoutSessionHandler)
);

paymentsRouter.get(
  '/orders/:orderId/status',
  validateRequest({ params: paymentOrderParamSchema }),
  asyncHandler(getPaymentStatusHandler)
);

export const webhooksRouter = Router();

// Webhook MUST parse raw Buffer BEFORE express.json() so HMAC signature matches exact wire bytes
webhooksRouter.post(
  '/stripe',
  express.raw({ type: 'application/json', limit: '256kb' }),
  asyncHandler(stripeWebhookHandler)
);
