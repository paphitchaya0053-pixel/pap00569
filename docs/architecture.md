# Architecture Overview (Phases 1–4)

## 1. End-to-End Request & Security Flow

```text
[Mobile App (Expo / React Native)]
   │  - TLS 1.3 (HTTPS only in staging/prod)
   │  - Short-lived Access Token (15m) in memory / SecureStore
   │  - Refresh Token in Expo SecureStore (iOS Keychain / Android Keystore)
   │  - Zero DB credentials, zero Payment secret keys in bundle
   ▼
[Edge / WAF / Reverse Proxy (Cloudflare / AWS WAF + ALB)]
   │  - DDoS mitigation, OWASP Core Rule Set, Geo/IP rate limiting
   │  - TLS termination & HSTS enforcement
   │  - Request size limits
   ▼
[Backend API (Node.js + Express + TypeScript)]
   │  - Request ID correlation (UUID)
   │  - Helmet security headers & strict CORS Allowlist
   │  - Rate Limiting + Account Lockout / Exponential Backoff
   │  - Strict Schema Validation (Zod .strict() -> anti-Mass Assignment)
   │  - JWT Verification + RBAC + Object-Level Auth (anti-IDOR)
   │  - Parameterized SQL Queries only (anti-SQLi)
   │  - Global Error Handler (sanitized messages + requestId, zero stack trace leaks)
   │  - Structured Redacting Logger (Pino -> masks passwords, tokens, OTP, email, phone)
   ├──────────────────────────┬──────────────────────────┐
   ▼                          ▼                          ▼
[PostgreSQL 16]      [Object Storage (S3/R2)]   [Payment Gateway (Stripe)]
- Private VPC subnet  - Private bucket (no pub)  - Backend-only Secret Key
- TLS connections     - Short-lived Presigned    - Webhook HMAC signature check
- UUID PKs & BIGINT     URLs issued by API       - Idempotency keys & replay guard
- Check constraints                              - Server-side price calculation
- Audit logs table
```

## 2. Layer-by-Layer Security Controls

| Layer | Standards Mapped | Controls Implemented |
| :--- | :--- | :--- |
| **Mobile App** | OWASP MASVS-STORAGE, MASVS-NETWORK, MASVS-AUTH | Tokens stored in hardware-backed `expo-secure-store` (never `AsyncStorage`); HTTPS enforced outside explicit local dev; no secrets in `EXPO_PUBLIC_*` except public base URL & publishable key; automatic token refresh on `401` with single-flight lock; logout wipes SecureStore. |
| **Edge / WAF** | OWASP API4 (Unrestricted Resource Consumption) | WAF rules against SQLi/XSS/path traversal; TLS 1.2+/1.3; strict request body cap (100 KB default on JSON); reverse proxy `trust proxy` configured accurately so rate limits track real client IPs. |
| **Backend API** | OWASP API1–API10 | **API1 (BOLA/IDOR):** Ownership `WHERE user_id = $2` in every resource query. **API2 (Broken Auth):** Argon2id password hashing, 15m JWT access token, rotating refresh token with reuse detection & family revocation. **API3 (BOPLA/Mass Assignment):** `.strict()` Zod DTOs + explicit column allowlists. **API4:** Per-route rate limiters + login/OTP lockout. **API5 (BFLA):** Explicit `requireRole()` RBAC middleware. **API8 (Misconfiguration):** Fail-fast env validation, Helmet, CORS allowlist, masked logs, safe error handler. |
| **Database** | Defense in Depth | Private network only; least-privilege app role; parameterized queries via `pg`; `BIGINT` minor units for money; DB `CHECK` constraints (`stock_qty >= 0`, `price_minor >= 0`, `rating 1..5`); append-only `audit_logs`. |

## 3. External Services & Infrastructure

| Service | Purpose | Security Requirement |
| :--- | :--- | :--- |
| **Secret Manager** (AWS Secrets Manager / GCP Secret Manager / Doppler) | Stores `DATABASE_URL`, `JWT_ACCESS_SECRET`, Stripe Secret Key, Webhook Secret, SMTP creds | Injected at runtime; never committed to Git or baked into Docker images. |
| **WAF / CDN** (Cloudflare / AWS WAF) | Edge DDoS, bot filtering, TLS termination | Enforce HTTPS, block known exploit payloads, rate-limit `/api/v1/auth/*`. |
| **Sentry** | Production exception tracking & latency monitoring | Scrub PII (`email`, `phone`, `authorization`, cookies, tokens) via `beforeSend` before leaving backend. |
| **Object Storage** (AWS S3 / Cloudflare R2) | Product images & user avatars (Phase 2) | Private bucket; backend checks MIME/magic bytes & size, issues short-lived Presigned PUT/GET URLs. |
| **Payment Gateway** (Stripe) | PaymentIntents & webhooks (Phase 3) | Secret key only on backend; verify `Stripe-Signature` on raw body; deduplicate via `webhook_events`. |

## 4. Full Monorepo Folder Structure (Phases 1–4)

```text
.
├── .github/workflows/ci.yml
├── .gitignore
├── package.json
├── README.md
├── docs/
│   ├── architecture.md
│   ├── phase1-contract.md
│   └── security-checklist.md
├── apps/
│   ├── backend/
│   │   ├── .dockerignore
│   │   ├── .env.example
│   │   ├── Dockerfile
│   │   ├── docker-compose.yml
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── migrations/
│   │   │   └── 001_initial_schema.sql      # Full 18-table schema for Phases 1–4
│   │   ├── src/
│   │   │   ├── app.ts                      # Express app wiring & middleware pipeline
│   │   │   ├── server.ts                   # HTTP server bootstrap & graceful shutdown
│   │   │   ├── config/
│   │   │   │   └── env.ts                  # Fail-fast Zod environment validation
│   │   │   ├── db/
│   │   │   │   └── pool.ts                 # Parameterized pg pool & transaction helper
│   │   │   ├── middleware/
│   │   │   │   ├── authenticate.ts         # Bearer JWT verification
│   │   │   │   ├── authorize.ts            # RBAC & Object-level ownership helper
│   │   │   │   ├── errorHandler.ts         # AppError + sanitized global error handler
│   │   │   │   ├── rateLimit.ts            # Per-route rate limiters
│   │   │   │   ├── requestId.ts            # Correlation UUID middleware
│   │   │   │   ├── security.ts             # Helmet & strict CORS allowlist
│   │   │   │   └── validate.ts             # Strict Zod request validation
│   │   │   ├── utils/
│   │   │   │   ├── asyncHandler.ts         # Express async error wrapper
│   │   │   │   ├── crypto.ts               # Argon2id, SHA-256, timingSafeEqual, CSPRNG
│   │   │   │   ├── jwt.ts                  # 15m Access Token sign/verify
│   │   │   │   ├── logger.ts               # Pino logger with PII/secret redaction
│   │   │   │   └── mailer.ts               # OTP & security notification sender
│   │   │   └── modules/
│   │   │       ├── health/                 # Phase 1: /health & /ready
│   │   │       ├── audit/                  # Phase 1: Security audit_logs writer
│   │   │       ├── auth/                   # Phase 1: Register, OTP, Login, Refresh, Reset
│   │   │       ├── users/                  # Phase 1: Profile, Re-auth Delete (PDPA), Admin RBAC
│   │   │       ├── addresses/              # Phase 1: Addresses CRUD (anti-IDOR)
│   │   │       ├── consents/               # Phase 1: PDPA Consent management
│   │   │       ├── catalog/                # [Phase 2] Categories, Products, SKUs, Presigned upload
│   │   │       ├── reviews/                # [Phase 2] Verified purchase reviews
│   │   │       ├── cart/                   # [Phase 3] Server-side Cart & Coupon validation
│   │   │       ├── orders/                 # [Phase 3] Atomic stock lock & Order state machine
│   │   │       ├── payments/               # [Phase 3] Stripe PaymentIntents & Webhook verifier
│   │   │       └── admin/                  # [Phase 4] Backoffice & Audit log viewer
│   │   └── tests/
│   │       └── phase1.test.ts              # Unit tests for security primitives & validation
│   └── mobile/
│       ├── .env.example
│       ├── App.tsx
│       ├── app.config.ts
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── config/
│           │   └── env.ts                  # Fail-fast mobile API URL validation (HTTPS guard)
│           ├── storage/
│           │   └── tokenStorage.ts         # Expo SecureStore token persistence
│           ├── services/
│           │   ├── apiClient.ts            # Fetch client with auto-refresh & single-flight lock
│           │   └── authApi.ts              # Typed Phase 1 Auth, Profile, Addresses, PDPA calls
│           ├── types/
│           │   └── api.ts                  # Shared API response & DTO types
│           └── screens/
│               ├── AuthScreen.tsx          # Phase 1 Login / Register / OTP flow
│               └── ProfileScreen.tsx       # Phase 1 Profile, Consents & Logout
│               # [Phase 2]: CatalogScreen, ProductDetailScreen
│               # [Phase 3]: CartScreen, CheckoutScreen, OrdersScreen
│               # [Phase 4]: SecuritySettingsScreen, AccountDeletionScreen
```
