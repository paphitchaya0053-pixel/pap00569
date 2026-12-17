import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { OrderStatus } from './orderStateMachine.js';

export interface OrderRow {
  id: string;
  order_number: string;
  user_id: string;
  coupon_id: string | null;
  status: OrderStatus;
  currency: string;
  subtotal_minor: string;
  discount_minor: string;
  shipping_minor: string;
  tax_minor: string;
  total_minor: string;
  shipping_address_snapshot: Record<string, unknown>;
  expires_at: Date | null;
  paid_at: Date | null;
  cancelled_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface OrderItemRow {
  id: string;
  order_id: string;
  sku_id: string;
  product_name_snapshot: string;
  sku_code_snapshot: string;
  unit_price_minor: string;
  quantity: number;
  line_total_minor: string;
}

export interface IdempotencyRow {
  id: string;
  request_hash: string;
  response_status: number | null;
  response_body: unknown;
}

export async function acquireIdempotencyKey(
  client: PoolClient,
  input: {
    userId: string;
    scope: string;
    idempotencyKey: string;
    requestHash: string;
  }
): Promise<IdempotencyRow> {
  await client.query(
    `INSERT INTO idempotency_keys (user_id, scope, idempotency_key, request_hash, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '24 hours')
     ON CONFLICT (user_id, scope, idempotency_key) DO NOTHING`,
    [input.userId, input.scope, input.idempotencyKey, input.requestHash]
  );

  const res = await client.query<IdempotencyRow>(
    `SELECT id, request_hash, response_status, response_body
     FROM idempotency_keys
     WHERE user_id = $1
       AND scope = $2
       AND idempotency_key = $3
     LIMIT 1
     FOR UPDATE`,
    [input.userId, input.scope, input.idempotencyKey]
  );

  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to acquire idempotency lock');
  }
  return row;
}

export async function saveIdempotencyResponse(
  client: PoolClient,
  idempotencyId: string,
  status: number,
  body: unknown
): Promise<void> {
  await client.query(
    `UPDATE idempotency_keys
     SET response_status = $2,
         response_body = $3::jsonb
     WHERE id = $1`,
    [idempotencyId, status, JSON.stringify(body)]
  );
}

export async function lockAndDecrementSkuStock(
  client: PoolClient,
  skuId: string,
  quantity: number
): Promise<boolean> {
  // Atomic conditional update prevents race conditions & overselling
  const res = await client.query(
    `UPDATE product_skus
     SET stock_qty = stock_qty - $2,
         version = version + 1
     WHERE id = $1
       AND is_active = TRUE
       AND (stock_qty - reserved_qty) >= $2`,
    [skuId, quantity]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function restoreSkuStock(
  client: PoolClient,
  skuId: string,
  quantity: number
): Promise<void> {
  await client.query(
    `UPDATE product_skus
     SET stock_qty = stock_qty + $2,
         version = version + 1
     WHERE id = $1`,
    [skuId, quantity]
  );
}

export async function incrementCouponUsage(
  client: PoolClient,
  couponId: string
): Promise<boolean> {
  const res = await client.query(
    `UPDATE coupons
     SET used_count = used_count + 1
     WHERE id = $1
       AND is_active = TRUE
       AND (usage_limit IS NULL OR used_count < usage_limit)`,
    [couponId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function decrementCouponUsage(
  client: PoolClient,
  couponId: string
): Promise<void> {
  await client.query(
    `UPDATE coupons
     SET used_count = GREATEST(used_count - 1, 0)
     WHERE id = $1`,
    [couponId]
  );
}

export async function insertOrder(
  client: PoolClient,
  input: {
    orderNumber: string;
    userId: string;
    couponId: string | null;
    subtotalMinor: number;
    discountMinor: number;
    shippingMinor: number;
    taxMinor: number;
    totalMinor: number;
    shippingAddressSnapshot: Record<string, unknown>;
    expiresAt: Date;
  }
): Promise<OrderRow> {
  const res = await client.query<OrderRow>(
    `INSERT INTO orders (
       order_number, user_id, coupon_id, status, currency,
       subtotal_minor, discount_minor, shipping_minor, tax_minor, total_minor,
       shipping_address_snapshot, expires_at
     ) VALUES ($1, $2, $3, 'pending_payment', 'THB', $4, $5, $6, $7, $8, $9::jsonb, $10)
     RETURNING id, order_number, user_id, coupon_id, status, currency,
               subtotal_minor::text, discount_minor::text, shipping_minor::text,
               tax_minor::text, total_minor::text, shipping_address_snapshot,
               expires_at, paid_at, cancelled_at, created_at, updated_at`,
    [
      input.orderNumber,
      input.userId,
      input.couponId,
      input.subtotalMinor,
      input.discountMinor,
      input.shippingMinor,
      input.taxMinor,
      input.totalMinor,
      JSON.stringify(input.shippingAddressSnapshot),
      input.expiresAt,
    ]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to create order');
  }
  return row;
}

export async function insertOrderItems(
  client: PoolClient,
  orderId: string,
  items: Array<{
    skuId: string;
    productName: string;
    skuCode: string;
    unitPriceMinor: number;
    quantity: number;
    lineTotalMinor: number;
  }>
): Promise<OrderItemRow[]> {
  const inserted: OrderItemRow[] = [];
  for (const item of items) {
    const res = await client.query<OrderItemRow>(
      `INSERT INTO order_items (
         order_id, sku_id, product_name_snapshot, sku_code_snapshot,
         unit_price_minor, quantity, line_total_minor
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, order_id, sku_id, product_name_snapshot, sku_code_snapshot,
                 unit_price_minor::text, quantity, line_total_minor::text`,
      [
        orderId,
        item.skuId,
        item.productName,
        item.skuCode,
        item.unitPriceMinor,
        item.quantity,
        item.lineTotalMinor,
      ]
    );
    if (res.rows[0]) {
      inserted.push(res.rows[0]);
    }
  }
  return inserted;
}

export async function listOrdersByUser(
  userId: string,
  page: number,
  limit: number
): Promise<{ items: OrderRow[]; total: number }> {
  const offset = (page - 1) * limit;
  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM orders WHERE user_id = $1`,
    [userId]
  );

  const res = await query<OrderRow>(
    `SELECT id, order_number, user_id, coupon_id, status, currency,
            subtotal_minor::text, discount_minor::text, shipping_minor::text,
            tax_minor::text, total_minor::text, shipping_address_snapshot,
            expires_at, paid_at, cancelled_at, created_at, updated_at
     FROM orders
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );

  return {
    items: res.rows,
    total: Number(countRes.rows[0]?.total ?? '0'),
  };
}

export async function findOrderByIdAndUser(
  orderId: string,
  userId: string,
  client?: PoolClient,
  forUpdate = false
): Promise<OrderRow | null> {
  const sql = `
    SELECT id, order_number, user_id, coupon_id, status, currency,
           subtotal_minor::text, discount_minor::text, shipping_minor::text,
           tax_minor::text, total_minor::text, shipping_address_snapshot,
           expires_at, paid_at, cancelled_at, created_at, updated_at
    FROM orders
    WHERE id = $1
      AND user_id = $2
    LIMIT 1
    ${forUpdate ? 'FOR UPDATE' : ''}
  `;
  const res = client
    ? await client.query<OrderRow>(sql, [orderId, userId])
    : await query<OrderRow>(sql, [orderId, userId]);
  return res.rows[0] ?? null;
}

export async function findOrderItems(
  orderId: string,
  client?: PoolClient
): Promise<OrderItemRow[]> {
  const sql = `
    SELECT id, order_id, sku_id, product_name_snapshot, sku_code_snapshot,
           unit_price_minor::text, quantity, line_total_minor::text
    FROM order_items
    WHERE order_id = $1
    ORDER BY id ASC
  `;
  const res = client
    ? await client.query<OrderItemRow>(sql, [orderId])
    : await query<OrderItemRow>(sql, [orderId]);
  return res.rows;
}

export async function markOrderCancelled(
  client: PoolClient,
  orderId: string
): Promise<OrderRow> {
  const res = await client.query<OrderRow>(
    `UPDATE orders
     SET status = 'cancelled',
         cancelled_at = NOW()
     WHERE id = $1
     RETURNING id, order_number, user_id, coupon_id, status, currency,
               subtotal_minor::text, discount_minor::text, shipping_minor::text,
               tax_minor::text, total_minor::text, shipping_address_snapshot,
               expires_at, paid_at, cancelled_at, created_at, updated_at`,
    [orderId]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to cancel order');
  }
  return row;
}
