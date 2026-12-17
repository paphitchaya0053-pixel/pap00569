# Production Deployment & Security Checklist

## Pre-Commit / Repository Hygiene
- [ ] `.env` and `*.keystore` / `*.p12` / `*.jks` are ignored by `.gitignore` and never committed.
- [ ] `gitleaks` CI check passes on every PR.
- [ ] Zero hardcoded API keys, DB passwords, or JWT secrets in source code.

## Backend Deployment (HTTPS Staging & Production)
- [ ] `NODE_ENV=production` enabled.
- [ ] Secrets injected via Secret Manager (`DATABASE_URL`, `JWT_ACCESS_SECRET` >= 32 chars, `OTP_PEPPER`).
- [ ] `CORS_ALLOWED_ORIGINS` set to explicit allowlist (no `*`).
- [ ] `TRUST_PROXY=1` configured behind reverse proxy / ALB / Cloudflare so rate limiting uses real client IP.
- [ ] PostgreSQL SSL (`DATABASE_SSL=true`) enabled in staging/production.
- [ ] `GET /health` and `GET /ready` wired to container orchestrator / load balancer probes.

## Mobile (Expo / MASVS)
- [ ] `EXPO_PUBLIC_API_BASE_URL` points to `https://` endpoint in staging and production.
- [ ] Sensitive tokens stored exclusively in `expo-secure-store` (never `AsyncStorage`).
- [ ] Only publishable keys / public API URLs placed in `EXPO_PUBLIC_*`.
