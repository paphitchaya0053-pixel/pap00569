import { getEnv } from '../../config/env.js';

export interface CouponRule {
  discountType: 'fixed_minor' | 'percentage_bps';
  discountValue: number;
  maxDiscountMinor: number | null;
}

export interface OrderPricingBreakdown {
  subtotalMinor: number;
  discountMinor: number;
  shippingMinor: number;
  taxMinor: number;
  totalMinor: number;
}

export function calculateCouponDiscount(subtotalMinor: number, coupon: CouponRule): number {
  if (subtotalMinor <= 0) {
    return 0;
  }

  let discount = 0;
  if (coupon.discountType === 'fixed_minor') {
    discount = coupon.discountValue;
  } else {
    // percentage_bps: 1000 bps = 10.00%
    discount = Math.floor((subtotalMinor * coupon.discountValue) / 10_000);
    if (coupon.maxDiscountMinor !== null) {
      discount = Math.min(discount, coupon.maxDiscountMinor);
    }
  }

  return Math.max(0, Math.min(discount, subtotalMinor));
}

export function calculateOrderTotals(params: {
  subtotalMinor: number;
  discountMinor: number;
  vatBps?: number;
  flatShippingMinor?: number;
  freeShippingThresholdMinor?: number;
}): OrderPricingBreakdown {
  const env = getEnv();
  const vatBps = params.vatBps ?? env.VAT_BPS;
  const flatShipping = params.flatShippingMinor ?? env.FLAT_SHIPPING_MINOR;
  const freeThreshold = params.freeShippingThresholdMinor ?? env.FREE_SHIPPING_THRESHOLD_MINOR;

  const subtotalMinor = Math.max(0, Math.trunc(params.subtotalMinor));
  const discountMinor = Math.max(0, Math.min(Math.trunc(params.discountMinor), subtotalMinor));
  const discountedSubtotal = subtotalMinor - discountMinor;

  const shippingMinor =
    discountedSubtotal === 0 || discountedSubtotal >= freeThreshold ? 0 : flatShipping;

  const taxMinor = Math.floor((discountedSubtotal * vatBps) / 10_000);
  const totalMinor = discountedSubtotal + shippingMinor + taxMinor;

  return {
    subtotalMinor,
    discountMinor,
    shippingMinor,
    taxMinor,
    totalMinor,
  };
}
