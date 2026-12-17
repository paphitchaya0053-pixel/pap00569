import { query } from '../../db/pool.js';
import type { ListProductsQuery, ProductSortKey } from './catalog.schema.js';

export interface CategoryRow {
  id: string;
  parent_id: string | null;
  slug: string;
  name: string;
  sort_order: number;
}

export interface ProductListRow {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  slug: string;
  name: string;
  description: string;
  image_key: string | null;
  min_price_minor: string;
  max_price_minor: string;
  total_available_qty: string;
  avg_rating: string | null;
  review_count: string;
  created_at: Date;
}

export interface ProductDetailRow {
  id: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  slug: string;
  name: string;
  description: string;
  image_key: string | null;
  status: string;
  avg_rating: string | null;
  review_count: string;
  created_at: Date;
}

export interface ProductSkuRow {
  id: string;
  product_id: string;
  sku_code: string;
  attributes: Record<string, unknown>;
  price_minor: string;
  currency: string;
  stock_qty: number;
  reserved_qty: number;
  is_active: boolean;
}

// Strict static allowlist mapping for ORDER BY (prevents SQL Injection)
const SORT_SQL_MAP: Record<ProductSortKey, string> = {
  newest: 'p.created_at DESC, p.id ASC',
  price_asc: 'MIN(s.price_minor) ASC, p.id ASC',
  price_desc: 'MIN(s.price_minor) DESC, p.id ASC',
  name_asc: 'p.name ASC, p.id ASC',
};

export async function listActiveCategories(): Promise<CategoryRow[]> {
  const res = await query<CategoryRow>(
    `SELECT id, parent_id, slug, name, sort_order
     FROM categories
     WHERE is_active = TRUE
     ORDER BY sort_order ASC, name ASC`
  );
  return res.rows;
}

export async function searchProducts(filters: ListProductsQuery): Promise<{
  items: ProductListRow[];
  total: number;
}> {
  const whereClauses: string[] = [
    `p.deleted_at IS NULL`,
    `p.status = 'active'`,
    `c.is_active = TRUE`,
    `s.is_active = TRUE`,
  ];
  const params: unknown[] = [];

  if (filters.q) {
    params.push(`%${filters.q}%`);
    whereClauses.push(`(p.name ILIKE $${params.length} OR p.description ILIKE $${params.length})`);
  }

  if (filters.categorySlug) {
    params.push(filters.categorySlug);
    whereClauses.push(`c.slug = $${params.length}`);
  }

  if (filters.minPriceMinor !== undefined) {
    params.push(filters.minPriceMinor);
    whereClauses.push(`s.price_minor >= $${params.length}`);
  }

  if (filters.maxPriceMinor !== undefined) {
    params.push(filters.maxPriceMinor);
    whereClauses.push(`s.price_minor <= $${params.length}`);
  }

  if (filters.inStockOnly) {
    whereClauses.push(`(s.stock_qty - s.reserved_qty) > 0`);
  }

  const whereSql = whereClauses.join(' AND ');
  const orderBySql = SORT_SQL_MAP[filters.sortBy];
  const offset = (filters.page - 1) * filters.limit;

  const countRes = await query<{ total: string }>(
    `SELECT COUNT(DISTINCT p.id)::text AS total
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     INNER JOIN product_skus s ON s.product_id = p.id
     WHERE ${whereSql}`,
    params
  );
  const total = Number(countRes.rows[0]?.total ?? '0');

  const dataParams = [...params, filters.limit, offset];
  const limitParam = `$${params.length + 1}`;
  const offsetParam = `$${params.length + 2}`;

  const dataRes = await query<ProductListRow>(
    `SELECT
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       p.slug,
       p.name,
       p.description,
       p.image_key,
       MIN(s.price_minor)::text AS min_price_minor,
       MAX(s.price_minor)::text AS max_price_minor,
       SUM(GREATEST(s.stock_qty - s.reserved_qty, 0))::text AS total_available_qty,
       (
         SELECT ROUND(AVG(r.rating)::numeric, 2)::text
         FROM reviews r
         WHERE r.product_id = p.id AND r.is_published = TRUE
       ) AS avg_rating,
       (
         SELECT COUNT(*)::text
         FROM reviews r
         WHERE r.product_id = p.id AND r.is_published = TRUE
       ) AS review_count,
       p.created_at
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     INNER JOIN product_skus s ON s.product_id = p.id
     WHERE ${whereSql}
     GROUP BY p.id, c.id
     ORDER BY ${orderBySql}
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    dataParams
  );

  return { items: dataRes.rows, total };
}

export async function findActiveProductById(productId: string): Promise<{
  product: ProductDetailRow;
  skus: ProductSkuRow[];
} | null> {
  const prodRes = await query<ProductDetailRow>(
    `SELECT
       p.id,
       p.category_id,
       c.name AS category_name,
       c.slug AS category_slug,
       p.slug,
       p.name,
       p.description,
       p.image_key,
       p.status,
       (
         SELECT ROUND(AVG(r.rating)::numeric, 2)::text
         FROM reviews r
         WHERE r.product_id = p.id AND r.is_published = TRUE
       ) AS avg_rating,
       (
         SELECT COUNT(*)::text
         FROM reviews r
         WHERE r.product_id = p.id AND r.is_published = TRUE
       ) AS review_count,
       p.created_at
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1
       AND p.deleted_at IS NULL
       AND p.status = 'active'
       AND c.is_active = TRUE
     LIMIT 1`,
    [productId]
  );

  const product = prodRes.rows[0];
  if (!product) {
    return null;
  }

  const skuRes = await query<ProductSkuRow>(
    `SELECT id, product_id, sku_code, attributes, price_minor::text, currency,
            stock_qty, reserved_qty, is_active
     FROM product_skus
     WHERE product_id = $1
       AND is_active = TRUE
     ORDER BY price_minor ASC, sku_code ASC`,
    [productId]
  );

  return { product, skus: skuRes.rows };
}
