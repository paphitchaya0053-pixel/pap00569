import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  adjustStockHandler,
  createCouponHandler,
  createProductHandler,
  createSkuHandler,
  listAuditLogsHandler,
  listOrdersAdminHandler,
  updateCouponHandler,
  updateOrderStatusAdminHandler,
  updateProductHandler,
} from './admin.controller.js';
import {
  adjustStockSchema,
  adminCouponIdParamSchema,
  adminListOrdersQuerySchema,
  adminOrderIdParamSchema,
  adminProductIdParamSchema,
  adminSkuIdParamSchema,
  createCouponSchema,
  createProductSchema,
  createSkuSchema,
  listAuditLogsQuerySchema,
  updateCouponSchema,
  updateOrderStatusSchema,
  updateProductSchema,
} from './admin.schema.js';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole('admin'));

adminRouter.post(
  '/products',
  validateRequest({ body: createProductSchema }),
  asyncHandler(createProductHandler)
);

adminRouter.patch(
  '/products/:productId',
  validateRequest({ params: adminProductIdParamSchema, body: updateProductSchema }),
  asyncHandler(updateProductHandler)
);

adminRouter.post(
  '/products/:productId/skus',
  validateRequest({ params: adminProductIdParamSchema, body: createSkuSchema }),
  asyncHandler(createSkuHandler)
);

adminRouter.patch(
  '/skus/:skuId/stock',
  validateRequest({ params: adminSkuIdParamSchema, body: adjustStockSchema }),
  asyncHandler(adjustStockHandler)
);

adminRouter.post(
  '/coupons',
  validateRequest({ body: createCouponSchema }),
  asyncHandler(createCouponHandler)
);

adminRouter.patch(
  '/coupons/:couponId',
  validateRequest({ params: adminCouponIdParamSchema, body: updateCouponSchema }),
  asyncHandler(updateCouponHandler)
);

adminRouter.get(
  '/orders',
  validateRequest({ query: adminListOrdersQuerySchema }),
  asyncHandler(listOrdersAdminHandler)
);

adminRouter.patch(
  '/orders/:orderId/status',
  validateRequest({ params: adminOrderIdParamSchema, body: updateOrderStatusSchema }),
  asyncHandler(updateOrderStatusAdminHandler)
);

adminRouter.get(
  '/audit-logs',
  validateRequest({ query: listAuditLogsQuerySchema }),
  asyncHandler(listAuditLogsHandler)
);
