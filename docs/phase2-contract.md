# Phase 2 API Contract & Security Endpoints Summary (For Mobile Part B)

## 1. Endpoints Matrix

| Method & Path | Auth / Role | Input Validation & Security Controls |
| :--- | :--- | :--- |
| `GET /api/v1/categories` | Public | Active categories only |
| `GET /api/v1/products` | Public | Strict query schema (`q`, `categorySlug`, `minPriceMinor`, `maxPriceMinor`, `inStockOnly`, `sortBy` allowlist, `page`, `limit <= 50`) |
| `GET /api/v1/products/:productId` | Public | UUID param check; returns active SKUs + `availableQty` |
| `GET /api/v1/products/:productId/reviews` | Public | UUID param + pagination |
| `POST /api/v1/products/:productId/reviews` | `customer`/`admin` | Verifies `delivered` order item for user+product; 1 review per user+product |
| `PATCH /api/v1/reviews/:reviewId` | Owner only | `WHERE id = $1 AND user_id = $2` (anti-IDOR) |
| `DELETE /api/v1/reviews/:reviewId` | Owner or `admin` | Ownership or admin RBAC |
| `POST /api/v1/uploads/images` | `customer`/`admin` (`product` = `admin`) | Multipart `file` <= 5MB; Magic Bytes + MIME allowlist (`jpeg`/`png`/`webp`); UUID key |
| `GET /api/v1/cart` | `customer`/`admin` | Optional `?couponCode=` validated server-side; returns server totals |
| `PUT /api/v1/cart/items` | `customer`/`admin` | `.strict()` accepts ONLY `{ skuId, quantity }` (1..100) |
| `DELETE /api/v1/cart/items/:skuId` | `customer`/`admin` | Scoped to `req.auth.userId` |
| `DELETE /api/v1/cart` | `customer`/`admin` | Clears user's cart |
| `POST /api/v1/cart/validate-coupon` | `customer`/`admin` | Checks active, date window, min order, global & per-user limit |
| `POST /api/v1/orders/checkout` | `customer`/`admin` | Requires `Idempotency-Key` header; `.strict()` `{ addressId, couponCode? }`; atomic stock lock |
| `GET /api/v1/orders` | `customer`/`admin` | Scoped to `req.auth.userId` |
| `GET /api/v1/orders/:orderId` | `customer`/`admin` | Scoped `WHERE id = $1 AND user_id = $2` (anti-IDOR) |
| `POST /api/v1/orders/:orderId/cancel` | `customer`/`admin` | Only `pending_payment`; restores stock & coupon usage atomically |
| `POST /api/v1/payments/orders/:orderId/checkout-session` | `customer`/`admin` | Ownership check; returns `checkoutUrl` (Hosted Checkout, zero card data on server) |
| `GET /api/v1/payments/orders/:orderId/status` | `customer`/`admin` | Authoritative status polled by Mobile after deep-link return |
| `POST /api/v1/webhooks/stripe` | Stripe HMAC | Raw Buffer HMAC `timingSafeEqual`; `webhook_events` replay guard |
| `POST/PATCH /api/v1/admin/products*` | `admin` | RBAC `requireRole('admin')` + Audit Log |
| `PATCH /api/v1/admin/skus/:skuId/stock` | `admin` | Records `reason`, `oldStockQty`, `newStockQty` in `audit_logs` |
| `POST/PATCH /api/v1/admin/coupons*` | `admin` | RBAC + Audit Log |
| `GET/PATCH /api/v1/admin/orders*` | `admin` | Enforces `ALLOWED_ORDER_TRANSITIONS` state machine |
| `GET /api/v1/admin/audit-logs` | `admin` | Paginated + masks actor email PII |

## 2. Mobile Payment Flow (Expo Go Hosted Checkout)

1. Mobile sends `POST /api/v1/orders/checkout` with `Idempotency-Key: <uuid>`, `{ addressId, couponCode? }`.
2. Backend creates order (`status: "pending_payment"`) and returns `{ order }`.
3. Mobile calls `POST /api/v1/payments/orders/:orderId/checkout-session` -> receives `{ checkoutUrl }`.
4. Mobile opens `checkoutUrl` via `expo-linking` / external browser (`Hosted Checkout`).
5. Stripe sends `POST /api/v1/webhooks/stripe` with HMAC signature -> Backend transitions order `pending_payment` -> `paid`.
6. Browser redirects to `secureshop://checkout/result?orderId=<uuid>`.
7. **Mobile NEVER trusts URL params alone** — Mobile calls `GET /api/v1/payments/orders/:orderId/status` to verify `orderStatus === 'paid'`.

## 3. Additional Phase 2 Error Codes

- `INSUFFICIENT_STOCK` (`409`)
- `IDEMPOTENCY_KEY_CONFLICT` (`409`)
- `CART_EMPTY` (`422`)
- `COUPON_INVALID` / `COUPON_EXPIRED` / `COUPON_MIN_ORDER_NOT_MET` / `COUPON_QUOTA_EXHAUSTED` / `COUPON_USER_LIMIT_REACHED` (`422`)
- `ORDER_NOT_PAYABLE` / `ORDER_CANNOT_BE_CANCELLED` / `ORDER_INVALID_STATE_TRANSITION` (`422`)
- `REVIEW_NOT_ELIGIBLE` (`403`) / `REVIEW_ALREADY_EXISTS` (`409`)
- `PAYLOAD_TOO_LARGE` (`413`)
- `AUTH_WEBHOOK_SIGNATURE_INVALID` (`401`)
