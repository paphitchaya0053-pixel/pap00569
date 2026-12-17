import { getEnv } from '../../config/env.js';
import { NotFoundError } from '../../utils/errors.js';
import * as catalogRepo from './catalog.repository.js';
import type { ListProductsQuery } from './catalog.schema.js';

function buildMediaUrl(imageKey: string | null): string | null {
  if (!imageKey) return null;
  const base = getEnv().STORAGE_PUBLIC_BASE_URL.replace(/\/+$/, '');
  return `${base}/${imageKey.replace(/^\/+/, '')}`;
}

export async function getCategories() {
  const rows = await catalogRepo.listActiveCategories();
  return rows.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    slug: row.slug,
    name: row.name,
    sortOrder: row.sort_order,
  }));
}

export async function listProducts(filters: ListProductsQuery) {
  const { items, total } = await catalogRepo.searchProducts(filters);
  return {
    items: items.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      imageKey: row.image_key,
      imageUrl: buildMediaUrl(row.image_key),
      category: {
        id: row.category_id,
        slug: row.category_slug,
        name: row.category_name,
      },
      minPriceMinor: Number(row.min_price_minor),
      maxPriceMinor: Number(row.max_price_minor),
      availableQty: Number(row.total_available_qty),
      avgRating: row.avg_rating !== null ? Number(row.avg_rating) : null,
      reviewCount: Number(row.review_count),
      createdAt: row.created_at.toISOString(),
    })),
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };
}

export async function getProductDetail(productId: string) {
  const data = await catalogRepo.findActiveProductById(productId);
  if (!data) {
    throw new NotFoundError('Product not found');
  }

  return {
    id: data.product.id,
    slug: data.product.slug,
    name: data.product.name,
    description: data.product.description,
    imageKey: data.product.image_key,
    imageUrl: buildMediaUrl(data.product.image_key),
    category: {
      id: data.product.category_id,
      slug: data.product.category_slug,
      name: data.product.category_name,
    },
    avgRating: data.product.avg_rating !== null ? Number(data.product.avg_rating) : null,
    reviewCount: Number(data.product.review_count),
    createdAt: data.product.created_at.toISOString(),
    skus: data.skus.map((sku) => ({
      id: sku.id,
      skuCode: sku.sku_code,
      attributes: sku.attributes,
      priceMinor: Number(sku.price_minor),
      currency: sku.currency,
      availableQty: Math.max(0, sku.stock_qty - sku.reserved_qty),
    })),
  };
}
