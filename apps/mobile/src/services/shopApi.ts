import { generateIdempotencyKey } from '../security/idempotency';
import type {
  CartSummary,
  Category,
  Order,
  ProductDetail,
  ProductListItem,
  ReviewItem,
} from '../types/api';
import { apiRequest } from './apiClient';

export function formatThbFromMinor(amountMinor: number): string {
  return `฿${(amountMinor / 100).toFixed(2)}`;
}

export async function fetchCategories(): Promise<Category[]> {
  const res = await apiRequest<{ categories: Category[] }>('/categories');
  return res.categories;
}

export async function fetchProducts(params: {
  q?: string;
  categorySlug?: string;
  sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'name_asc';
  page?: number;
  limit?: number;
}): Promise<{
  items: ProductListItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.categorySlug) search.set('categorySlug', params.categorySlug);
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return apiRequest(`/products${qs ? `?${qs}` : ''}`);
}

export async function fetchProductDetail(productId: string): Promise<ProductDetail> {
  const res = await apiRequest<{ product: ProductDetail }>(`/products/${productId}`);
  return res.product;
}

export async function fetchProductReviews(
  productId: string,
  page = 1
): Promise<{
  items: ReviewItem[];
  pagination: { page: number; totalPages: number };
}> {
  return apiRequest(`/products/${productId}/reviews?page=${page}&limit=10`);
}

export async function uploadImageFile(
  purpose: 'avatar' | 'review',
  asset: { uri: string; mimeType?: string | null; fileName?: string | null }
): Promise<{ imageKey: string; imageUrl: string }> {
  const mime =
    asset.mimeType === 'image/png' || asset.mimeType === 'image/webp'
      ? asset.mimeType
      : 'image/jpeg';

  const formData = new FormData();
  formData.append('purpose', purpose);
  formData.append('file', {
    uri: asset.uri,
    type: mime,
    name: asset.fileName ?? 'upload.jpg',
  } as unknown as Blob);

  return apiRequest('/uploads/images', {
    method: 'POST',
    formData,
    authenticated: true,
  });
}

export async function submitProductReview(
  productId: string,
  input: { rating: number; title: string; body: string; imageKey?: string | null }
): Promise<ReviewItem> {
  const res = await apiRequest<{ review: ReviewItem }>(`/products/${productId}/reviews`, {
    method: 'POST',
    body: input,
    authenticated: true,
  });
  return res.review;
}

export async function fetchCart(couponCode?: string): Promise<CartSummary> {
  const qs = couponCode ? `?couponCode=${encodeURIComponent(couponCode)}` : '';
  const res = await apiRequest<{ cart: CartSummary }>(`/cart${qs}`, {
    authenticated: true,
  });
  return res.cart;
}

export async function upsertCartItem(skuId: string, quantity: number): Promise<CartSummary> {
  // Strictly send ONLY skuId & quantity; server computes all pricing
  const res = await apiRequest<{ cart: CartSummary }>('/cart/items', {
    method: 'PUT',
    body: { skuId, quantity },
    authenticated: true,
  });
  return res.cart;
}

export async function removeCartItem(skuId: string): Promise<CartSummary> {
  const res = await apiRequest<{ cart: CartSummary }>(`/cart/items/${skuId}`, {
    method: 'DELETE',
    authenticated: true,
  });
  return res.cart;
}

export async function validateCoupon(couponCode: string): Promise<{
  valid: boolean;
  coupon: { code: string; discountMinor: number } | null;
}> {
  return apiRequest('/cart/validate-coupon', {
    method: 'POST',
    body: { couponCode },
    authenticated: true,
  });
}

export async function checkoutOrder(input: {
  addressId: string;
  couponCode?: string;
  idempotencyKey?: string;
}): Promise<Order> {
  const idemKey = input.idempotencyKey ?? generateIdempotencyKey();
  const body: { addressId: string; couponCode?: string } = {
    addressId: input.addressId,
  };
  if (input.couponCode) {
    body.couponCode = input.couponCode;
  }

  const res = await apiRequest<{ order: Order }>('/orders/checkout', {
    method: 'POST',
    body,
    headers: {
      'Idempotency-Key': idemKey,
    },
    authenticated: true,
  });
  return res.order;
}

export async function fetchOrders(page = 1): Promise<{
  items: Order[];
  pagination: { page: number; totalPages: number };
}> {
  return apiRequest(`/orders?page=${page}&limit=20`, {
    authenticated: true,
  });
}

export async function fetchOrderDetail(orderId: string): Promise<Order> {
  const res = await apiRequest<{ order: Order }>(`/orders/${orderId}`, {
    authenticated: true,
  });
  return res.order;
}

export async function cancelOrder(orderId: string, reason?: string): Promise<Order> {
  const res = await apiRequest<{ order: Order }>(`/orders/${orderId}/cancel`, {
    method: 'POST',
    body: reason ? { reason } : {},
    authenticated: true,
  });
  return res.order;
}
