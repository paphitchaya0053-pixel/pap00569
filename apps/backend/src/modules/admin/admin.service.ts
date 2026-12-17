import { withTransaction, query } from '../../db/pool.js';
import {
  ConflictError,
  NotFoundError,
  UnprocessableEntityError,
} from '../../utils/errors.js';
import type { UserRole } from '../../utils/jwt.js';
import { maskEmail } from '../../utils/logger.js';
import { recordAuditLog } from '../audit/audit.service.js';
import { assertOrderTransition, type OrderStatus } from '../orders/orderStateMachine.js';
import * as ordersRepo from '../orders/orders.repository.js';
import type {
  AdjustStockInput,
  CreateCouponInput,
  CreateProductInput,
  CreateSkuInput,
  UpdateCouponInput,
  UpdateOrderStatusInput,
  UpdateProductInput,
} from './admin.schema.js';

export interface AdminContext {
  actor: { userId: string; role: UserRole };
  ipAddress: string | null;
  userAgent: string | null;
  requestId: string | null;
}

export async function createProduct(input: CreateProductInput, ctx: AdminContext) {
  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      category_id: string;
      slug: string;
      name: string;
      description: string;
      image_key: string | null;
      status: string;
      created_at: Date;
    }>(
      `INSERT INTO products (category_id, slug, name, description, image_key, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, category_id, slug, name, description, image_key, status, created_at`,
      [
        input.categoryId,
        input.slug,
        input.name,
        input.description,
        input.imageKey,
        input.status,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new Error('Failed to create product');
    }

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'PRODUCT_CREATED',
        targetType: 'product',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { slug: row.slug, status: row.status },
      },
      client
    );

    return {
      id: row.id,
      categoryId: row.category_id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      imageKey: row.image_key,
      status: row.status,
      createdAt: row.created_at.toISOString(),
    };
  });
}

export async function updateProduct(
  productId: string,
  input: UpdateProductInput,
  ctx: AdminContext
) {
  return withTransaction(async (client) => {
    const sets: string[] = [];
    const params: unknown[] = [productId];

    if (input.categoryId !== undefined) {
      params.push(input.categoryId);
      sets.push(`category_id = $${params.length}`);
    }
    if (input.name !== undefined) {
      params.push(input.name);
      sets.push(`name = $${params.length}`);
    }
    if (input.description !== undefined) {
      params.push(input.description);
      sets.push(`description = $${params.length}`);
    }
    if (input.imageKey !== undefined) {
      params.push(input.imageKey);
      sets.push(`image_key = $${params.length}`);
    }
    if (input.status !== undefined) {
      params.push(input.status);
      sets.push(`status = $${params.length}`);
    }

    const res = await client.query<{
      id: string;
      category_id: string;
      slug: string;
      name: string;
      description: string;
      image_key: string | null;
      status: string;
      updated_at: Date;
    }>(
      `UPDATE products
       SET ${sets.join(', ')}
       WHERE id = $1 AND deleted_at IS NULL
       RETURNING id, category_id, slug, name, description, image_key, status, updated_at`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new NotFoundError('Product not found');
    }

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'PRODUCT_UPDATED',
        targetType: 'product',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );

    return {
      id: row.id,
      categoryId: row.category_id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      imageKey: row.image_key,
      status: row.status,
      updatedAt: row.updated_at.toISOString(),
    };
  });
}

export async function createSku(
  productId: string,
  input: CreateSkuInput,
  ctx: AdminContext
) {
  return withTransaction(async (client) => {
    const productCheck = await client.query<{ id: string }>(
      `SELECT id FROM products WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
      [productId]
    );
    if (!productCheck.rows[0]) {
      throw new NotFoundError('Product not found');
    }

    const res = await client.query<{
      id: string;
      product_id: string;
      sku_code: string;
      attributes: Record<string, unknown>;
      price_minor: string;
      currency: string;
      stock_qty: number;
      is_active: boolean;
    }>(
      `INSERT INTO product_skus (product_id, sku_code, attributes, price_minor, currency, stock_qty, is_active)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
       RETURNING id, product_id, sku_code, attributes, price_minor::text, currency, stock_qty, is_active`,
      [
        productId,
        input.skuCode,
        JSON.stringify(input.attributes),
        input.priceMinor,
        input.currency,
        input.stockQty,
        input.isActive,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new Error('Failed to create SKU');
    }

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'SKU_CREATED',
        targetType: 'product_sku',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { skuCode: row.sku_code, stockQty: row.stock_qty },
      },
      client
    );

    return {
      id: row.id,
      productId: row.product_id,
      skuCode: row.sku_code,
      attributes: row.attributes,
      priceMinor: Number(row.price_minor),
      currency: row.currency,
      stockQty: row.stock_qty,
      isActive: row.is_active,
    };
  });
}

export async function adjustSkuStock(
  skuId: string,
  input: AdjustStockInput,
  ctx: AdminContext
) {
  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      sku_code: string;
      stock_qty: number;
      reserved_qty: number;
    }>(
      `SELECT id, sku_code, stock_qty, reserved_qty
       FROM product_skus
       WHERE id = $1
       LIMIT 1
       FOR UPDATE`,
      [skuId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotFoundError('SKU not found');
    }

    if (input.stockQty < existing.reserved_qty) {
      throw new ConflictError(
        'STOCK_BELOW_RESERVED',
        `New stock (${input.stockQty}) cannot be less than reserved quantity (${existing.reserved_qty})`
      );
    }

    await client.query(
      `UPDATE product_skus
       SET stock_qty = $2,
           version = version + 1
       WHERE id = $1`,
      [skuId, input.stockQty]
    );

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'SKU_STOCK_ADJUSTED',
        targetType: 'product_sku',
        targetId: skuId,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          skuCode: existing.sku_code,
          oldStockQty: existing.stock_qty,
          newStockQty: input.stockQty,
          reason: input.reason,
        },
      },
      client
    );

    return {
      skuId,
      skuCode: existing.sku_code,
      oldStockQty: existing.stock_qty,
      newStockQty: input.stockQty,
    };
  });
}

export async function createCoupon(input: CreateCouponInput, ctx: AdminContext) {
  if (new Date(input.endsAt).getTime() <= new Date(input.startsAt).getTime()) {
    throw new UnprocessableEntityError('COUPON_DATES_INVALID', 'endsAt must be after startsAt');
  }

  return withTransaction(async (client) => {
    const res = await client.query<{
      id: string;
      code: string;
      discount_type: string;
      discount_value: string;
      is_active: boolean;
    }>(
      `INSERT INTO coupons (
         code, discount_type, discount_value, max_discount_minor,
         min_order_minor, usage_limit, per_user_limit, starts_at, ends_at, is_active
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id, code, discount_type, discount_value::text, is_active`,
      [
        input.code,
        input.discountType,
        input.discountValue,
        input.maxDiscountMinor,
        input.minOrderMinor,
        input.usageLimit,
        input.perUserLimit,
        input.startsAt,
        input.endsAt,
        input.isActive,
      ]
    );
    const row = res.rows[0];
    if (!row) {
      throw new Error('Failed to create coupon');
    }

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'COUPON_CREATED',
        targetType: 'coupon',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: { code: row.code, discountType: row.discount_type },
      },
      client
    );

    return {
      id: row.id,
      code: row.code,
      discountType: row.discount_type,
      discountValue: Number(row.discount_value),
      isActive: row.is_active,
    };
  });
}

export async function updateCoupon(
  couponId: string,
  input: UpdateCouponInput,
  ctx: AdminContext
) {
  return withTransaction(async (client) => {
    const sets: string[] = [];
    const params: unknown[] = [couponId];

    if (input.isActive !== undefined) {
      params.push(input.isActive);
      sets.push(`is_active = $${params.length}`);
    }
    if (input.usageLimit !== undefined) {
      params.push(input.usageLimit);
      sets.push(`usage_limit = $${params.length}`);
    }
    if (input.perUserLimit !== undefined) {
      params.push(input.perUserLimit);
      sets.push(`per_user_limit = $${params.length}`);
    }
    if (input.endsAt !== undefined) {
      params.push(input.endsAt);
      sets.push(`ends_at = $${params.length}`);
    }

    const res = await client.query<{ id: string; code: string; is_active: boolean }>(
      `UPDATE coupons
       SET ${sets.join(', ')}
       WHERE id = $1
       RETURNING id, code, is_active`,
      params
    );
    const row = res.rows[0];
    if (!row) {
      throw new NotFoundError('Coupon not found');
    }

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'COUPON_UPDATED',
        targetType: 'coupon',
        targetId: row.id,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
      },
      client
    );

    return {
      id: row.id,
      code: row.code,
      isActive: row.is_active,
    };
  });
}

export async function listOrdersForAdmin(params: {
  status?: OrderStatus;
  page: number;
  limit: number;
}) {
  const whereClauses: string[] = [];
  const values: unknown[] = [];

  if (params.status) {
    values.push(params.status);
    whereClauses.push(`o.status = $${values.length}`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM orders o ${whereSql}`,
    values
  );

  const dataValues = [...values, params.limit, offset];
  const res = await query<{
    id: string;
    order_number: string;
    user_id: string;
    customer_email: string;
    status: OrderStatus;
    total_minor: string;
    currency: string;
    created_at: Date;
  }>(
    `SELECT o.id, o.order_number, o.user_id, u.email AS customer_email,
            o.status, o.total_minor::text, o.currency, o.created_at
     FROM orders o
     INNER JOIN users u ON u.id = o.user_id
     ${whereSql}
     ORDER BY o.created_at DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    dataValues
  );

  const total = Number(countRes.rows[0]?.total ?? '0');
  return {
    items: res.rows.map((row) => ({
      id: row.id,
      orderNumber: row.order_number,
      userId: row.user_id,
      maskedCustomerEmail: maskEmail(row.customer_email),
      status: row.status,
      totalMinor: Number(row.total_minor),
      currency: row.currency,
      createdAt: row.created_at.toISOString(),
    })),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}

export async function updateOrderStatusByAdmin(
  orderId: string,
  input: UpdateOrderStatusInput,
  ctx: AdminContext
) {
  return withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      order_number: string;
      status: OrderStatus;
      coupon_id: string | null;
    }>(
      `SELECT id, order_number, status, coupon_id
       FROM orders
       WHERE id = $1
       LIMIT 1
       FOR UPDATE`,
      [orderId]
    );

    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError('Order not found');
    }

    assertOrderTransition(order.status, input.status);

    if (input.status === 'cancelled') {
      const items = await ordersRepo.findOrderItems(order.id, client);
      for (const item of items) {
        await ordersRepo.restoreSkuStock(client, item.sku_id, item.quantity);
      }
      if (order.coupon_id) {
        await ordersRepo.decrementCouponUsage(client, order.coupon_id);
      }
    }

    await client.query(
      `UPDATE orders
       SET status = $2,
           paid_at = CASE WHEN $2 = 'paid' THEN COALESCE(paid_at, NOW()) ELSE paid_at END,
           cancelled_at = CASE WHEN $2 = 'cancelled' THEN COALESCE(cancelled_at, NOW()) ELSE cancelled_at END
       WHERE id = $1`,
      [orderId, input.status]
    );

    await recordAuditLog(
      {
        actorUserId: ctx.actor.userId,
        actorRole: ctx.actor.role,
        action: 'ORDER_STATUS_CHANGED',
        targetType: 'order',
        targetId: orderId,
        status: 'success',
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        requestId: ctx.requestId,
        metadata: {
          orderNumber: order.order_number,
          previousStatus: order.status,
          newStatus: input.status,
          reason: input.reason ?? null,
        },
      },
      client
    );

    return {
      orderId,
      previousStatus: order.status,
      newStatus: input.status,
    };
  });
}

export async function listAuditLogsForAdmin(params: {
  action?: string;
  status?: 'success' | 'failure';
  page: number;
  limit: number;
}) {
  const whereClauses: string[] = [];
  const values: unknown[] = [];

  if (params.action) {
    values.push(params.action);
    whereClauses.push(`a.action = $${values.length}`);
  }
  if (params.status) {
    values.push(params.status);
    whereClauses.push(`a.status = $${values.length}`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const offset = (params.page - 1) * params.limit;

  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM audit_logs a ${whereSql}`,
    values
  );

  const res = await query<{
    id: string;
    actor_user_id: string | null;
    actor_role: string | null;
    actor_email: string | null;
    action: string;
    target_type: string | null;
    target_id: string | null;
    status: 'success' | 'failure';
    request_id: string | null;
    metadata: Record<string, unknown>;
    created_at: Date;
  }>(
    `SELECT a.id, a.actor_user_id, a.actor_role, u.email AS actor_email,
            a.action, a.target_type, a.target_id, a.status,
            a.request_id, a.metadata, a.created_at
     FROM audit_logs a
     LEFT JOIN users u ON u.id = a.actor_user_id
     ${whereSql}
     ORDER BY a.created_at DESC
     LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
    [...values, params.limit, offset]
  );

  const total = Number(countRes.rows[0]?.total ?? '0');
  return {
    items: res.rows.map((row) => ({
      id: row.id,
      actorUserId: row.actor_user_id,
      actorRole: row.actor_role,
      maskedActorEmail: row.actor_email ? maskEmail(row.actor_email) : null,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      status: row.status,
      requestId: row.request_id,
      metadata: row.metadata,
      createdAt: row.created_at.toISOString(),
    })),
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / params.limit)),
    },
  };
}
