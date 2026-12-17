import type { PoolClient } from 'pg';
import { withTransaction } from '../../db/pool.js';
import { NotFoundError, UnprocessableEntityError } from '../../utils/errors.js';
import * as cartRepo from './cart.repository.js';
import type { UpsertCartItemInput } from './cart.schema.js';
import { calculateCouponDiscount, calculateOrderTotals } from './pricing.js';

export async function validateAndComputeCoupon(params: {
  userId: string;
  couponCode: string;
  subtotalMinor: number;
  client?: PoolClient;
  forUpdate?: boolean;
}) {
  const coupon = await cartRepo.findCouponByCode(
    params.couponCode,
    params.client,
    params.forUpdate ?? false
  );
  if (!coupon || !coupon.is_active) {
    throw new UnprocessableEntityError('COUPON_INVALID', 'Coupon code is invalid or inactive');
  }

  const now = Date.now();
  if (coupon.starts_at.getTime() > now || coupon.ends_at.getTime() <= now) {
    throw new UnprocessableEntityError('COUPON_EXPIRED', 'Coupon is outside its valid period');
  }

  const minOrderMinor = Number(coupon.min_order_minor);
  if (params.subtotalMinor < minOrderMinor) {
    throw new UnprocessableEntityError(
      'COUPON_MIN_ORDER_NOT_MET',
      `Minimum order amount for this coupon is ${minOrderMinor} minor units`
    );
  }

  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) {
    throw new UnprocessableEntityError('COUPON_QUOTA_EXHAUSTED', 'Coupon usage limit reached');
  }

  const userUsed = await cartRepo.countUserCouponRedemptions(
    params.userId,
    coupon.id,
    params.client
  );
  if (userUsed >= coupon.per_user_limit) {
    throw new UnprocessableEntityError(
      'COUPON_USER_LIMIT_REACHED',
      'You have already reached the usage limit for this coupon'
    );
  }

  const discountMinor = calculateCouponDiscount(params.subtotalMinor, {
    discountType: coupon.discount_type,
    discountValue: Number(coupon.discount_value),
    maxDiscountMinor: coupon.max_discount_minor !== null ? Number(coupon.max_discount_minor) : null,
  });

  return {
    coupon,
    discountMinor,
  };
}

export async function getCartSummary(userId: string, couponCode?: string) {
  const rows = await cartRepo.listCartItemDetails(userId);

  const items = rows.map((row) => {
    const unitPriceMinor = Number(row.price_minor);
    const lineTotalMinor = unitPriceMinor * row.quantity;
    return {
      skuId: row.sku_id,
      productId: row.product_id,
      productName: row.product_name,
      skuCode: row.sku_code,
      attributes: row.attributes,
      unitPriceMinor,
      currency: row.currency,
      quantity: row.quantity,
      lineTotalMinor,
      availableQty: Math.max(0, row.stock_qty - row.reserved_qty),
    };
  });

  const subtotalMinor = items.reduce((acc, item) => acc + item.lineTotalMinor, 0);
  let discountMinor = 0;
  let appliedCoupon: { code: string; discountMinor: number } | null = null;

  if (couponCode && subtotalMinor > 0) {
    const validated = await validateAndComputeCoupon({
      userId,
      couponCode,
      subtotalMinor,
    });
    discountMinor = validated.discountMinor;
    appliedCoupon = {
      code: validated.coupon.code,
      discountMinor,
    };
  }

  const pricing = calculateOrderTotals({
    subtotalMinor,
    discountMinor,
  });

  return {
    currency: 'THB',
    items,
    appliedCoupon,
    pricing,
  };
}

export async function upsertCartItem(userId: string, input: UpsertCartItemInput) {
  await withTransaction(async (client) => {
    const sku = await cartRepo.findActiveSkuForCart(client, input.skuId);
    if (!sku) {
      throw new NotFoundError('SKU not found or inactive');
    }

    const available = Math.max(0, sku.stock_qty - sku.reserved_qty);
    if (available < input.quantity) {
      throw new UnprocessableEntityError(
        'INSUFFICIENT_STOCK',
        `Only ${available} unit(s) currently available`
      );
    }

    const cartId = await cartRepo.ensureCartForUser(client, userId);
    await cartRepo.upsertCartItem(client, cartId, input.skuId, input.quantity);
  });

  return getCartSummary(userId);
}

export async function removeCartItem(userId: string, skuId: string) {
  const removed = await cartRepo.deleteCartItem(userId, skuId);
  if (!removed) {
    throw new NotFoundError('Cart item not found');
  }
  return getCartSummary(userId);
}

export async function emptyCart(userId: string) {
  await cartRepo.clearCart(userId);
  return getCartSummary(userId);
}

export async function previewCoupon(userId: string, couponCode: string) {
  const summary = await getCartSummary(userId, couponCode);
  return {
    valid: true,
    coupon: summary.appliedCoupon,
    pricing: summary.pricing,
  };
}
