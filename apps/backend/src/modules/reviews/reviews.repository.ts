import type { PoolClient } from 'pg';
import { query } from '../../db/pool.js';
import type { CreateReviewInput, UpdateReviewInput } from './reviews.schema.js';

export interface ReviewRow {
  id: string;
  product_id: string;
  user_id: string;
  author_name: string;
  order_item_id: string | null;
  rating: number;
  title: string;
  body: string;
  image_key: string | null;
  created_at: Date;
  updated_at: Date;
}

export async function listPublishedByProduct(
  productId: string,
  page: number,
  limit: number
): Promise<{ items: ReviewRow[]; total: number }> {
  const offset = (page - 1) * limit;

  const countRes = await query<{ total: string }>(
    `SELECT COUNT(*)::text AS total
     FROM reviews
     WHERE product_id = $1 AND is_published = TRUE`,
    [productId]
  );

  const res = await query<ReviewRow>(
    `SELECT r.id, r.product_id, r.user_id, u.full_name AS author_name,
            r.order_item_id, r.rating, r.title, r.body, r.image_key,
            r.created_at, r.updated_at
     FROM reviews r
     INNER JOIN users u ON u.id = r.user_id
     WHERE r.product_id = $1
       AND r.is_published = TRUE
     ORDER BY r.created_at DESC
     LIMIT $2 OFFSET $3`,
    [productId, limit, offset]
  );

  return {
    items: res.rows,
    total: Number(countRes.rows[0]?.total ?? '0'),
  };
}

export async function findDeliveredOrderItemForUserProduct(
  client: PoolClient,
  userId: string,
  productId: string
): Promise<string | null> {
  const res = await client.query<{ order_item_id: string }>(
    `SELECT oi.id AS order_item_id
     FROM orders o
     INNER JOIN order_items oi ON oi.order_id = o.id
     INNER JOIN product_skus s ON s.id = oi.sku_id
     WHERE o.user_id = $1
       AND s.product_id = $2
       AND o.status = 'delivered'
     ORDER BY o.created_at DESC
     LIMIT 1`,
    [userId, productId]
  );
  return res.rows[0]?.order_item_id ?? null;
}

export async function findExistingReviewByUserProduct(
  client: PoolClient,
  userId: string,
  productId: string
): Promise<string | null> {
  const res = await client.query<{ id: string }>(
    `SELECT id FROM reviews WHERE user_id = $1 AND product_id = $2 LIMIT 1`,
    [userId, productId]
  );
  return res.rows[0]?.id ?? null;
}

export async function insertReview(
  client: PoolClient,
  input: {
    productId: string;
    userId: string;
    orderItemId: string;
    data: CreateReviewInput;
  }
): Promise<ReviewRow> {
  const res = await client.query<ReviewRow>(
    `INSERT INTO reviews (product_id, user_id, order_item_id, rating, title, body, image_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, product_id, user_id, ''::text AS author_name, order_item_id,
               rating, title, body, image_key, created_at, updated_at`,
    [
      input.productId,
      input.userId,
      input.orderItemId,
      input.data.rating,
      input.data.title,
      input.data.body,
      input.data.imageKey ?? null,
    ]
  );
  const row = res.rows[0];
  if (!row) {
    throw new Error('Failed to create review');
  }
  return row;
}

export async function updateReviewByOwner(
  reviewId: string,
  userId: string,
  input: UpdateReviewInput
): Promise<ReviewRow | null> {
  const sets: string[] = [];
  const params: unknown[] = [reviewId, userId];

  if (input.rating !== undefined) {
    params.push(input.rating);
    sets.push(`rating = $${params.length}`);
  }
  if (input.title !== undefined) {
    params.push(input.title);
    sets.push(`title = $${params.length}`);
  }
  if (input.body !== undefined) {
    params.push(input.body);
    sets.push(`body = $${params.length}`);
  }
  if (input.imageKey !== undefined) {
    params.push(input.imageKey);
    sets.push(`image_key = $${params.length}`);
  }

  const res = await query<ReviewRow>(
    `UPDATE reviews
     SET ${sets.join(', ')}
     WHERE id = $1
       AND user_id = $2
     RETURNING id, product_id, user_id, ''::text AS author_name, order_item_id,
               rating, title, body, image_key, created_at, updated_at`,
    params
  );
  return res.rows[0] ?? null;
}

export async function deleteReviewByOwnerOrAdmin(
  reviewId: string,
  actorUserId: string,
  isAdmin: boolean
): Promise<boolean> {
  const res = isAdmin
    ? await query(`DELETE FROM reviews WHERE id = $1`, [reviewId])
    : await query(`DELETE FROM reviews WHERE id = $1 AND user_id = $2`, [reviewId, actorUserId]);
  return (res.rowCount ?? 0) > 0;
}
