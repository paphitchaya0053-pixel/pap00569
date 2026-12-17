import type { Request, Response } from 'express';
import { UnauthorizedError, ValidationError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import * as paymentsService from './payments.service.js';

function extractContext(req: Request, res: Response) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function createCheckoutSessionHandler(
  req: Request,
  res: Response
): Promise<void> {
  const orderId = req.params.orderId;
  if (!req.auth || typeof orderId !== 'string') {
    throw new UnauthorizedError();
  }
  const result = await paymentsService.createHostedCheckoutForOrder(
    req.auth,
    orderId,
    extractContext(req, res)
  );
  sendSuccess(res, result, 201);
}

export async function getPaymentStatusHandler(req: Request, res: Response): Promise<void> {
  const orderId = req.params.orderId;
  if (!req.auth || typeof orderId !== 'string') {
    throw new UnauthorizedError();
  }
  const status = await paymentsService.getPaymentStatusForOrder(req.auth.userId, orderId);
  sendSuccess(res, status);
}

export async function stripeWebhookHandler(req: Request, res: Response): Promise<void> {
  if (!Buffer.isBuffer(req.body)) {
    throw new ValidationError('Webhook requires raw binary payload');
  }
  const signature = req.header('stripe-signature');
  const result = await paymentsService.handleStripeWebhook(
    req.body,
    signature,
    extractContext(req, res)
  );
  sendSuccess(res, result);
}
