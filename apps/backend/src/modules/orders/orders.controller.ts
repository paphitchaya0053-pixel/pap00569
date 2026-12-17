import type { Request, Response } from 'express';
import { UnauthorizedError, ValidationError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { CancelOrderInput, CheckoutInput } from './orders.schema.js';
import * as ordersService from './orders.service.js';

function extractContext(req: Request, res: Response) {
  return {
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function checkoutHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }

  const idempotencyKey = req.header('idempotency-key')?.trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new ValidationError(
      'Idempotency-Key header (8-128 chars) is required for checkout'
    );
  }

  const result = await ordersService.checkoutFromCart(
    req.auth,
    req.body as CheckoutInput,
    idempotencyKey,
    extractContext(req, res)
  );

  sendSuccess(res, { order: result.order }, result.idempotentReplay ? 200 : 201);
}

export async function listOrdersHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const query = req.query as unknown as { page: number; limit: number };
  const result = await ordersService.listMyOrders(req.auth.userId, query.page, query.limit);
  sendSuccess(res, result);
}

export async function getOrderDetailHandler(req: Request, res: Response): Promise<void> {
  const orderId = req.params.orderId;
  if (!req.auth || typeof orderId !== 'string') {
    throw new UnauthorizedError();
  }
  const order = await ordersService.getMyOrderDetail(req.auth.userId, orderId);
  sendSuccess(res, { order });
}

export async function cancelOrderHandler(req: Request, res: Response): Promise<void> {
  const orderId = req.params.orderId;
  if (!req.auth || typeof orderId !== 'string') {
    throw new UnauthorizedError();
  }
  const order = await ordersService.cancelMyOrder(
    req.auth,
    orderId,
    req.body as CancelOrderInput,
    extractContext(req, res)
  );
  sendSuccess(res, { order });
}
