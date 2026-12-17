import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  clearCartHandler,
  deleteCartItemHandler,
  getCartHandler,
  upsertCartItemHandler,
  validateCouponHandler,
} from './cart.controller.js';
import {
  cartSkuParamSchema,
  getCartQuerySchema,
  upsertCartItemSchema,
  validateCouponSchema,
} from './cart.schema.js';

export const cartRouter = Router();

cartRouter.use(authenticate);

cartRouter.get(
  '/',
  validateRequest({ query: getCartQuerySchema }),
  asyncHandler(getCartHandler)
);

cartRouter.put(
  '/items',
  validateRequest({ body: upsertCartItemSchema }),
  asyncHandler(upsertCartItemHandler)
);

cartRouter.delete(
  '/items/:skuId',
  validateRequest({ params: cartSkuParamSchema }),
  asyncHandler(deleteCartItemHandler)
);

cartRouter.delete('/', asyncHandler(clearCartHandler));

cartRouter.post(
  '/validate-coupon',
  validateRequest({ body: validateCouponSchema }),
  asyncHandler(validateCouponHandler)
);
