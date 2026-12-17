-- ============================================================================
-- Phase 2-3 Additive Schema Enhancements
-- Preserves 100% compatibility with 001_initial_schema.sql
-- ============================================================================

BEGIN;

-- 1. Optional avatar & review image keys (stored in Object Storage, never local FS)
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS avatar_key VARCHAR(512);

ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS image_key VARCHAR(512);

-- 2. Per-user coupon redemption limit
ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS per_user_limit INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_coupons_per_user_limit'
  ) THEN
    ALTER TABLE coupons
      ADD CONSTRAINT chk_coupons_per_user_limit CHECK (per_user_limit > 0);
  END IF;
END $$;

-- 3. Tax minor units on orders (maintaining exact server-side total invariant)
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS tax_minor BIGINT NOT NULL DEFAULT 0;

ALTER TABLE orders DROP CONSTRAINT IF EXISTS chk_orders_amounts;
ALTER TABLE orders
  ADD CONSTRAINT chk_orders_amounts CHECK (
    subtotal_minor >= 0 AND
    discount_minor >= 0 AND
    shipping_minor >= 0 AND
    tax_minor >= 0 AND
    total_minor >= 0 AND
    total_minor = subtotal_minor - discount_minor + shipping_minor + tax_minor
  );

-- 4. Store payment client_secret / checkout_url metadata cleanly without card data
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS checkout_url TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_user_coupon
  ON orders (user_id, coupon_id)
  WHERE coupon_id IS NOT NULL AND status <> 'cancelled';

COMMIT;
