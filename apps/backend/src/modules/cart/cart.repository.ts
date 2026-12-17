import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';

export interface CartItemDetailRow {
  sku_id: string;
  product_id: string;
  product_name: string;
  sku_code: string;
  attributes: Record<string, unknown>;
  price_minor: string;
  currency: string;
  stock_qty: number;
  reserved_qty: number;
  quantity: number;
}

export interface CouponRow {
  id: string;
  code: string;
  discount_type: 'fixed_minor' | 'percentage_bps';
  discount_value: string;
  max_discount_minor: string | null;
  min_order_minor: string;
  usage_limit: number | null;
  used_count: number;
  per_user_limit: number;
  starts_at: Date;
  ends_at: Date;
  is_active: boolean;
}

export async function ensureCartForUser(client: PoolClient, userId: string): Promise<string> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM carts WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const inserted = await client.query<{ id: string }>(
    `INSERT INTO carts (user_id, currency)
     VALUES ($1, 'THB')
     ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
     RETURNING id`,
    [userId]
  );
  const id = inserted.rows[0]?.id;
  if (!id) {
    throw new Error('Failed to create cart');
  }
  return id;
}

export async function findActiveSkuForCart(
  client: PoolClient,
  skuId: string
): Promise<{ id: string; stock_qty: number; reserved_qty: number } | null> {
  const res = await client.query<{ id: string; stock_qty: number; reserved_qty: number }>(
    `SELECT s.id, s.stock_qty, s.reserved_qty
     FROM product_skus s
     INNER JOIN products p ON p.id = s.product_id
     WHERE s.id = $1
       AND s.is_active = TRUE
       AND p.deleted_at IS NULL
       AND p.status = 'active'
     LIMIT 1`,
    [skuId]
  );
  return res.rows[0] ?? null;
}

export async function upsertCartItem(
  client: PoolClient,
  cartId: string,
  skuId: string,
  quantity: number
): Promise<void> {
  await client.query(
    `INSERT INTO cart_items (cart_id, sku_id, quantity)
     VALUES ($1, $2, $3)
     ON CONFLICT (cart_id, sku_id)
     DO UPDATE SET quantity = EXCLUDED.quantity, updated_at = NOW()`,
    [cartId, skuId, quantity]
  );
}

export async function deleteCartItem(userId: string, skuId: string): Promise<boolean> {
  const res = await query(
    `DELETE FROM cart_items ci
     USING carts c
     WHERE ci.cart_id = c.id
       AND c.user_id = $1
       AND ci.sku_id = $2`,
    [userId, skuId]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function clearCart(userId: string, client?: PoolClient): Promise<void> {
  const sql = `
    DELETE FROM cart_items ci
    USING carts c
    WHERE ci.cart_id = c.id
      AND c.user_id = $1
  `;
  if (client) {
    await client.query(sql, [userId]);
  } else {
    await query(sql, [userId]);
  }
}

export async function listCartItemDetails(
  userId: string,
  client?: PoolClient
): Promise<CartItemDetailRow[]> {
  const sql = `
    SELECT
      ci.sku_id,
      p.id AS product_id,
      p.name AS product_name,
      s.sku_code,
      s.attributes,
      s.price_minor::text,
      s.currency,
      s.stock_qty,
      s.reserved_qty,
      ci.quantity
    FROM carts c
    INNER JOIN cart_items ci ON ci.cart_id = c.id
    INNER JOIN product_skus s ON s.id = ci.sku_id
    INNER JOIN products p ON p.id = s.product_id
    WHERE c.user_id = $1
      AND s.is_active = TRUE
      AND p.deleted_at IS NULL
      AND p.status = 'active'
    ORDER BY ci.sku_id ASC
  `;
  const res = client
    ? await client.query<CartItemDetailRow>(sql, [userId])
    : await query<CartItemDetailRow>(sql, [userId]);
  return res.rows;
}

export async function findCouponByCode(
  code: string,
  client?: PoolClient,
  forUpdate = false
): Promise<CouponRow | null> {
  const sql = `
    SELECT id, code, discount_type, discount_value::text, max_discount_minor::text,
           min_order_minor::text, usage_limit, used_count, per_user_limit,
           starts_at, ends_at, is_active
    FROM coupons
    WHERE UPPER(code) = UPPER($1)
    LIMIT 1
    ${forUpdate ? 'FOR UPDATE' : ''}
  `;
  const res = client
    ? await client.query<CouponRow>(sql, [code])
    : await query<CouponRow>(sql, [code]);
  return res.rows[0] ?? null;
}

export async function countUserCouponRedemptions(
  userId: string,
  couponId: string,
  client?: PoolClient
): Promise<number> {
  const sql = `
    SELECT COUNT(*)::text AS total
    FROM orders
    WHERE user_id = $1
      AND coupon_id = $2
      AND status <> 'cancelled'
  `;
  const res = client
    ? await client.query<{ total: string }>(sql, [userId, couponId])
    : await query<{ total: string }>(sql, [userId, couponId]);
  return Number(res.rows[0]?.total ?? '0');
}
