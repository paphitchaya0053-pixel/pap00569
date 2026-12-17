# Pre-Production Security Checklist & Residual Risks

> **Important Security Principle:** No software system can ever be claimed to be "100% secure." Security is continuous risk reduction through defense-in-depth, automated verification, and ongoing operations.

## 1. OWASP Mobile Top 10 / MASVS Verification

| Control | Implementation | How to Verify |
| :--- | :--- | :--- |
| **MASVS-STORAGE** | Access & Refresh tokens stored in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), never `AsyncStorage` | Inspect `apps/mobile/src/storage/tokenStorage.ts`; search codebase for `AsyncStorage` (0 matches) |
| **MASVS-NETWORK** | `env.ts` blocks `http://` outside `__DEV__` + `dev`; ATS `NSAllowsArbitraryLoads: false` | Build preview/prod with `http://` in `EXPO_PUBLIC_API_BASE_URL` -> fails fast at startup |
| **MASVS-AUTH** | 15m JWT + single-flight refresh rotation + optional `expo-local-authentication` gate | Trigger simultaneous 401 calls -> verify only 1 `/auth/refresh` request fires |
| **MASVS-CODE** | Zero secrets in `EXPO_PUBLIC_*`; Gitleaks CI; no mock auth bypass | Run `gitleaks` or `git grep -E "sk_live|JWT_ACCESS_SECRET"` in `apps/mobile` |

## 2. OWASP API Security Top 10 Verification

| Risk | Control | How to Verify |
| :--- | :--- | :--- |
| **API1: BOLA / IDOR** | `WHERE id = $1 AND user_id = $2` on addresses, orders, payments, reviews | Run `npm --workspace=apps/backend test` (Test #2) |
| **API2: Broken Auth** | Argon2id (`memoryCost=65536`), 15m JWT, Refresh Token Reuse Detection, Account Lockout | Run Test #6; inspect `user_sessions.revoked_reason = 'reuse_detected'` |
| **API3: Mass Assignment** | `.strict()` Zod DTOs + explicit SQL column allowlists | Send `role: "admin"` to `PATCH /users/me` -> `400 VALIDATION_ERROR` (Test #3) |
| **API4: Rate Limiting** | Per-route `express-rate-limit` + `100kb` JSON limit + `5MB` upload limit | Send 11 login requests in 15m -> `429 RATE_LIMIT_EXCEEDED` (Test #6) |
| **API5: BFLA (RBAC)** | `requireRole('admin')` on `/api/v1/admin/*` | Call `/api/v1/admin/audit-logs` as `customer` -> `403 FORBIDDEN` (Test #3) |
| **API6: Business Flow** | Server-side pricing, `Idempotency-Key`, atomic `stock_qty - reserved_qty >= qty` | Fire 10 concurrent checkouts on `stock = 1` -> 1 succeeds, 9 fail `409` (Test #4) |
| **API8: Misconfiguration** | Fail-fast `parseEnv()`, Helmet headers, strict CORS allowlist, masked logs, safe error handler | `curl -i https://api-staging.example.com/health` -> verify `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, no `X-Powered-By` |

## 3. Database, Secrets, CI/CD & PDPA Verification

- **PostgreSQL:** Verify SSL (`DATABASE_SSL=true`), least-privilege DB user (non-superuser), `CHECK` constraints (`stock_qty >= 0`, `price_minor >= 0`).
- **Secrets & Infra:** Inject secrets from AWS/GCP Secret Manager; configure Cloudflare/AWS WAF + Edge Rate Limits; configure Sentry `beforeSend` to strip `authorization`, `cookie`, `email`, `phone`; rotate `JWT_ACCESS_SECRET` (with dual-kid window if needed), `OTP_PEPPER`, and `STRIPE_WEBHOOK_SECRET` on a 90-day cadence.
- **PDPA:** Verify `user_consents` records immutable history, `DELETE /api/v1/users/me` requires password re-auth and anonymizes PII (`deleted-<id>@anonymized.local`).

## 4. Residual Risks & Ongoing Operational Controls

1. **Expo Go Runtime Limitations:** Expo Go cannot enforce custom native SSL Certificate Pinning or ProGuard/R8 obfuscation; mitigate by moving to EAS Production Build before public launch.
2. **In-Memory Rate Limiter Scope:** `express-rate-limit` default memory store resets on restart and does not share counters across multiple API replicas; migrate to Redis-backed store (`rate-limit-redis`) + WAF edge rate limiting when scaling horizontally.
3. **Zero-Day / Supply-Chain Dependencies:** Run weekly Dependabot + `npm audit`, CodeQL SAST, and periodic third-party penetration testing before major releases.
4. **Account Takeover via Compromised Email:** Monitor `audit_logs` alerts for `TOKEN_REFRESH_REUSE_DETECTED`, `ACCOUNT_LOCKED`, and anomalous `ROLE_CHANGED` spikes.
