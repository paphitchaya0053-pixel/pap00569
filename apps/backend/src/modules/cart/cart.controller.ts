import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { UpsertCartItemInput, ValidateCouponInput } from './cart.schema.js';
import * as cartService from './cart.service.js';

export async function getCartHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const couponCode =
    typeof req.query.couponCode === 'string' ? req.query.couponCode : undefined;
  const cart = await cartService.getCartSummary(req.auth.userId, couponCode);
  sendSuccess(res, { cart });
}

export async function upsertCartItemHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const cart = await cartService.upsertCartItem(
    req.auth.userId,
    req.body as UpsertCartItemInput
  );
  sendSuccess(res, { cart });
}

export async function deleteCartItemHandler(req: Request, res: Response): Promise<void> {
  const skuId = req.params.skuId;
  if (!req.auth || typeof skuId !== 'string') {
    throw new UnauthorizedError();
  }
  const cart = await cartService.removeCartItem(req.auth.userId, skuId);
  sendSuccess(res, { cart });
}

export async function clearCartHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const cart = await cartService.emptyCart(req.auth.userId);
  sendSuccess(res, { cart });
}

export async function validateCouponHandler(req: Request, res: Response): Promise<void> {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  const { couponCode } = req.body as ValidateCouponInput;
  const result = await cartService.previewCoupon(req.auth.userId, couponCode);
  sendSuccess(res, result);
}
