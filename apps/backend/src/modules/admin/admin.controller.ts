import type { Request, Response } from 'express';
import { UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import type { OrderStatus } from '../orders/orderStateMachine.js';
import type {
  AdjustStockInput,
  CreateCouponInput,
  CreateProductInput,
  CreateSkuInput,
  UpdateCouponInput,
  UpdateOrderStatusInput,
  UpdateProductInput,
} from './admin.schema.js';
import * as adminService from './admin.service.js';

function getAdminCtx(req: Request, res: Response): adminService.AdminContext {
  if (!req.auth) {
    throw new UnauthorizedError();
  }
  return {
    actor: req.auth,
    ipAddress: req.ip ?? null,
    userAgent: req.header('user-agent') ?? null,
    requestId: (res.locals.requestId as string | undefined) ?? null,
  };
}

export async function createProductHandler(req: Request, res: Response): Promise<void> {
  const product = await adminService.createProduct(
    req.body as CreateProductInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, { product }, 201);
}

export async function updateProductHandler(req: Request, res: Response): Promise<void> {
  const productId = req.params.productId;
  if (typeof productId !== 'string') {
    throw new UnauthorizedError();
  }
  const product = await adminService.updateProduct(
    productId,
    req.body as UpdateProductInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, { product });
}

export async function createSkuHandler(req: Request, res: Response): Promise<void> {
  const productId = req.params.productId;
  if (typeof productId !== 'string') {
    throw new UnauthorizedError();
  }
  const sku = await adminService.createSku(
    productId,
    req.body as CreateSkuInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, { sku }, 201);
}

export async function adjustStockHandler(req: Request, res: Response): Promise<void> {
  const skuId = req.params.skuId;
  if (typeof skuId !== 'string') {
    throw new UnauthorizedError();
  }
  const result = await adminService.adjustSkuStock(
    skuId,
    req.body as AdjustStockInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, result);
}

export async function createCouponHandler(req: Request, res: Response): Promise<void> {
  const coupon = await adminService.createCoupon(
    req.body as CreateCouponInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, { coupon }, 201);
}

export async function updateCouponHandler(req: Request, res: Response): Promise<void> {
  const couponId = req.params.couponId;
  if (typeof couponId !== 'string') {
    throw new UnauthorizedError();
  }
  const coupon = await adminService.updateCoupon(
    couponId,
    req.body as UpdateCouponInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, { coupon });
}

export async function listOrdersAdminHandler(req: Request, res: Response): Promise<void> {
  const q = req.query as unknown as { status?: OrderStatus; page: number; limit: number };
  const params: { status?: OrderStatus; page: number; limit: number } = {
    page: q.page,
    limit: q.limit,
  };
  if (q.status !== undefined) {
    params.status = q.status;
  }
  const result = await adminService.listOrdersForAdmin(params);
  sendSuccess(res, result);
}

export async function updateOrderStatusAdminHandler(
  req: Request,
  res: Response
): Promise<void> {
  const orderId = req.params.orderId;
  if (typeof orderId !== 'string') {
    throw new UnauthorizedError();
  }
  const result = await adminService.updateOrderStatusByAdmin(
    orderId,
    req.body as UpdateOrderStatusInput,
    getAdminCtx(req, res)
  );
  sendSuccess(res, result);
}

export async function listAuditLogsHandler(req: Request, res: Response): Promise<void> {
  const q = req.query as unknown as {
    action?: string;
    status?: 'success' | 'failure';
    page: number;
    limit: number;
  };
  const params: {
    action?: string;
    status?: 'success' | 'failure';
    page: number;
    limit: number;
  } = {
    page: q.page,
    limit: q.limit,
  };
  if (q.action !== undefined) {
    params.action = q.action;
  }
  if (q.status !== undefined) {
    params.status = q.status;
  }
  const result = await adminService.listAuditLogsForAdmin(params);
  sendSuccess(res, result);
}
