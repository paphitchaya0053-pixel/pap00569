import type { Request, Response } from 'express';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { ListProductsQuery } from './catalog.schema.js';
import * as catalogService from './catalog.service.js';

export async function getCategoriesHandler(_req: Request, res: Response): Promise<void> {
  const categories = await catalogService.getCategories();
  sendSuccess(res, { categories });
}

export async function listProductsHandler(req: Request, res: Response): Promise<void> {
  const result = await catalogService.listProducts(req.query as unknown as ListProductsQuery);
  sendSuccess(res, result);
}

export async function getProductDetailHandler(req: Request, res: Response): Promise<void> {
  const productId = req.params.productId;
  if (typeof productId !== 'string') {
    throw new NotFoundError('Product not found');
  }
  const product = await catalogService.getProductDetail(productId);
  sendSuccess(res, { product });
}
