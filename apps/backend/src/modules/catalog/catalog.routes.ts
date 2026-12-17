import { Router } from 'express';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  getCategoriesHandler,
  getProductDetailHandler,
  listProductsHandler,
} from './catalog.controller.js';
import { listProductsQuerySchema, productIdParamSchema } from './catalog.schema.js';

export const catalogRouter = Router();

catalogRouter.get('/categories', asyncHandler(getCategoriesHandler));

catalogRouter.get(
  '/products',
  validateRequest({ query: listProductsQuerySchema }),
  asyncHandler(listProductsHandler)
);

catalogRouter.get(
  '/products/:productId',
  validateRequest({ params: productIdParamSchema }),
  asyncHandler(getProductDetailHandler)
);
