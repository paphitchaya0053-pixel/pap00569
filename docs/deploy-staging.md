# Cloud Staging Deployment & HTTPS Tunnel Guide

## 1. Environment Separation (`dev` / `staging` / `prod`)

| Variable | `dev` (Local) | `staging` (Cloud HTTPS) | `prod` (Cloud HTTPS) |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | `development` | `production` | `production` |
| `APP_ENV` | `dev` | `staging` | `prod` |
| `TRUST_PROXY` | `0` | `1` (behind Cloud LB/WAF) | `1` |
| `DATABASE_SSL` | `false` | `true` | `true` |
| `PAYMENT_PROVIDER` | `stripe_sandbox` | `stripe_sandbox` | `stripe_live` |
| `STORAGE_PROVIDER` | `local_sandbox` | `s3_presigned` | `s3_presigned` |

## 2. Deploying Backend to Cloud Staging over HTTPS (Render / Fly.io / Railway / AWS ECS)

1. Build & verify Docker image locally:
   ```bash
   docker build -t ecommerce-backend:staging apps/backend
   ```
2. Provision Managed PostgreSQL (with TLS required) and run migrations in order:
   ```bash
   psql "$STAGING_DATABASE_URL" -f apps/backend/migrations/001_initial_schema.sql
   psql "$STAGING_DATABASE_URL" -f apps/backend/migrations/002_phase2_enhancements.sql
   ```
3. Inject secrets exclusively via the cloud provider's Secret Manager (never commit `.env`):
   - `NODE_ENV=production`, `APP_ENV=staging`, `TRUST_PROXY=1`, `DATABASE_SSL=true`
   - `JWT_ACCESS_SECRET` (>= 64 hex chars), `OTP_PEPPER` (>= 64 hex chars)
   - `STRIPE_SECRET_KEY=sk_test_...`, `STRIPE_WEBHOOK_SECRET=whsec_...`
   - `CORS_ALLOWED_ORIGINS=https://admin-staging.example.com`
4. Configure Load Balancer Health Checks:
   - **Liveness:** `GET /health` -> `200 OK`
   - **Readiness:** `GET /ready` -> `200 OK` (checks DB `SELECT 1`)
5. Point Mobile `apps/mobile/.env` -> `EXPO_PUBLIC_API_BASE_URL=https://api-staging.example.com/api/v1`.

## 3. Local Testing with HTTPS Tunnels (Cloudflare Tunnel / ngrok) — Security Caveats

When testing Expo Go on a physical device against a local backend:
- `npx expo start --tunnel` **ONLY** tunnels the Metro JS bundle. It does **NOT** expose your local API (`localhost:4000`)!
- To expose your local API safely for short-term device testing, use **Cloudflare Tunnel**:
  ```bash
  cloudflared tunnel --url http://localhost:4000
  ```
- **Caveats & Risks:**
  1. **Never keep an ad-hoc tunnel running unattended** — anyone who guesses/discovers the temporary URL can reach your local dev API.
  2. **Webhook testing:** If testing Stripe webhooks via tunnel, verify `STRIPE_WEBHOOK_SECRET` matches the tunnel endpoint and keep `TRUST_PROXY=1` so `express-rate-limit` tracks the caller's real IP rather than the tunnel loopback.
  3. **Production vs Local:** Never point production mobile builds at a tunnel URL; use Cloud Staging/Production with WAF + TLS certificates.
