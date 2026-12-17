# Phase 1 API & Database Contract (Reference for Phases 2–4)

## 1. Base URL & Versioning

- **API Prefix:** `/api/v1`
- **Health Endpoints (unversioned):**
  - `GET /health` — Liveness probe (process alive)
  - `GET /ready` — Readiness probe (`SELECT 1` on PostgreSQL)
- **Staging / Mobile Connection:** HTTPS reverse proxy (`https://api-staging.example.com/api/v1`)

## 2. Standard JSON Envelope

### Success Response
```json
{
  "success": true,
  "data": {},
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Error Response (Sanitized — zero internal stack traces or SQL messages)
```json
{
  "success": false,
  "error": {
    "code": "AUTH_INVALID_CREDENTIALS",
    "message": "Invalid email or password",
    "details": []
  },
  "requestId": "550e8400-e29b-41d4-a716-446655440000"
}
```

### Standard Error Codes (Phase 1)
- `VALIDATION_ERROR` (`400`)
- `AUTH_INVALID_CREDENTIALS` (`401`)
- `AUTH_TOKEN_EXPIRED` (`401`)
- `AUTH_TOKEN_INVALID` (`401`)
- `AUTH_TOKEN_REUSE_DETECTED` (`401`)
- `AUTH_ACCOUNT_LOCKED` (`423`)
- `AUTH_EMAIL_NOT_VERIFIED` (`403`)
- `FORBIDDEN` (`403`)
- `NOT_FOUND` (`404`)
- `CONFLICT` (`409`)
- `RATE_LIMIT_EXCEEDED` (`429`)
- `INTERNAL_SERVER_ERROR` (`500`)

## 3. Core Database Tables & Key Columns

All PKs are `UUID` (`gen_random_uuid()`). All monetary columns are `BIGINT` in minor units (satang/cents).

| Table | Key Columns | Purpose |
| :--- | :--- | :--- |
| `users` | `id`, `email` (unique lower), `password_hash`, `full_name`, `phone`, `role` (`customer`\|`admin`), `is_verified`, `failed_login_attempts`, `locked_until`, `deleted_at` | Core user identity & lockout state |
| `user_sessions` | `id`, `user_id`, `token_family_id`, `refresh_token_hash`, `replaced_by_session_id`, `revoked_at`, `revoked_reason`, `expires_at` | Rotating refresh tokens + reuse detection |
| `otp_verifications` | `id`, `user_id`, `purpose`, `code_hash`, `attempts`, `max_attempts`, `expires_at`, `consumed_at` | Email verification & password reset OTPs |
| `user_consents` | `id`, `user_id`, `consent_type`, `policy_version`, `granted`, `ip_address`, `user_agent`, `created_at` | Immutable PDPA consent audit trail |
| `addresses` | `id`, `user_id`, `label`, `recipient_name`, `phone`, `line1`, `province`, `postal_code`, `is_default` | Customer shipping addresses |
| `categories` | `id`, `parent_id`, `slug`, `name`, `is_active` | Phase 2 category tree |
| `products` | `id`, `category_id`, `slug`, `name`, `status`, `deleted_at` | Phase 2 product catalog |
| `product_skus` | `id`, `product_id`, `sku_code`, `price_minor` (`>=0`), `stock_qty` (`>=0`), `reserved_qty` (`>=0`), `version` | Phase 2/3 SKU inventory & pricing |
| `reviews` | `id`, `product_id`, `user_id`, `order_item_id`, `rating` (`1..5`) | Phase 2 verified reviews |
| `carts` / `cart_items` | `carts.user_id`, `cart_items(cart_id, sku_id, quantity > 0)` | Phase 3 server-side cart |
| `coupons` | `id`, `code`, `discount_type`, `discount_value`, `min_order_minor`, `usage_limit`, `used_count` | Phase 3 promotions |
| `orders` / `order_items` | `orders.order_number`, `subtotal_minor`, `discount_minor`, `shipping_minor`, `total_minor`, `status`, `shipping_address_snapshot` | Phase 3 immutable orders |
| `payments` | `id`, `order_id`, `provider`, `provider_payment_intent_id`, `amount_minor`, `status` | Phase 3 payment tracking |
| `webhook_events` | `id`, `provider`, `event_id`, `signature_verified`, `status` | Phase 3 webhook idempotency |
| `idempotency_keys` | `id`, `user_id`, `scope`, `idempotency_key`, `request_hash`, `response_status`, `response_body` | Phase 3 API idempotency |
| `audit_logs` | `id`, `actor_user_id`, `actor_role`, `action`, `target_type`, `target_id`, `status`, `request_id`, `metadata` | Security & compliance audit log |

## 4. Phase 1 Endpoints Summary

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `POST /api/v1/auth/register` | Public (rate-limited) | Register customer account + issue email OTP |
| `POST /api/v1/auth/verify-otp` | Public (rate-limited) | Verify email OTP |
| `POST /api/v1/auth/resend-otp` | Public (rate-limited) | Resend verification OTP |
| `POST /api/v1/auth/login` | Public (rate-limited + lockout) | Login -> 15m Access Token + Refresh Token |
| `POST /api/v1/auth/refresh` | Public (Refresh Token) | Rotate Refresh Token + Reuse Detection |
| `POST /api/v1/auth/logout` | Bearer JWT | Revoke current session |
| `POST /api/v1/auth/logout-all` | Bearer JWT | Revoke all active sessions for user |
| `POST /api/v1/auth/forgot-password` | Public (rate-limited) | Send password reset OTP |
| `POST /api/v1/auth/reset-password` | Public (rate-limited) | Reset password + revoke all sessions |
| `GET /api/v1/users/me` | Bearer JWT | Get own profile |
| `PATCH /api/v1/users/me` | Bearer JWT | Update allowed profile fields (`fullName`, `phone`) |
| `POST /api/v1/users/me/change-password` | Bearer JWT | Change password (requires current password) |
| `DELETE /api/v1/users/me` | Bearer JWT | PDPA account deletion/anonymization (requires password re-auth) |
| `PATCH /api/v1/admin/users/:userId/role` | Bearer JWT (`admin`) | Admin role update + audit log |
| `GET /api/v1/addresses` | Bearer JWT | List own addresses |
| `POST /api/v1/addresses` | Bearer JWT | Create address |
| `GET /api/v1/addresses/:addressId` | Bearer JWT | Get own address (anti-IDOR) |
| `PATCH /api/v1/addresses/:addressId` | Bearer JWT | Update own address (anti-IDOR) |
| `DELETE /api/v1/addresses/:addressId` | Bearer JWT | Delete own address (anti-IDOR) |
| `GET /api/v1/consents` | Bearer JWT | View latest PDPA consent status per type |
| `PUT /api/v1/consents` | Bearer JWT | Record PDPA consent decision |
