import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  cancelOrderHandler,
  checkoutHandler,
  getOrderDetailHandler,
  listOrdersHandler,
} from './orders.controller.js';
import {
  cancelOrderSchema,
  checkoutSchema,
  listOrdersQuerySchema,
  orderIdParamSchema,
} from './orders.schema.js';

export const ordersRouter = Router();

ordersRouter.use(authenticate);

ordersRouter.post(
  '/checkout',
  validateRequest({ body: checkoutSchema }),
  asyncHandler(checkoutHandler)
);

ordersRouter.get(
  '/',
  validateRequest({ query: listOrdersQuerySchema }),
  asyncHandler(listOrdersHandler)
);

ordersRouter.get(
  '/:orderId',
  validateRequest({ params: orderIdParamSchema }),
  asyncHandler(getOrderDetailHandler)
);

ordersRouter.post(
  '/:orderId/cancel',
  validateRequest({ params: orderIdParamSchema, body: cancelOrderSchema }),
  asyncHandler(cancelOrderHandler)
);
