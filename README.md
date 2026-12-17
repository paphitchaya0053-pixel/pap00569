# Secure E-Commerce Platform (Monorepo — Phases 1–4)

Production-grade secure Mobile E-Commerce platform built around **OWASP Mobile Top 10 / MASVS** and **OWASP API Security Top 10**.

## Tech Stack (Consistent Across Phases 1–4)

- **Mobile App (`apps/mobile`)**: React Native + TypeScript (Expo / Expo Go & EAS Build ready)
- **Backend API (`apps/backend`)**: Node.js + Express + TypeScript
- **Database**: PostgreSQL 16 (Parameterized queries via `pg`, UUID primary keys, `BIGINT` minor units)
- **Payment Gateway**: Stripe (Hosted Checkout + Raw-Body HMAC Webhook verification)

> **Security Rule:** The mobile app NEVER connects directly to PostgreSQL, Object Storage buckets, or private Payment Gateway secret keys. Never commit `.env`, `.jks`, `.keystore`, `.p12`, or secret keys to Git.

---

## Monorepo Structure

```text
.
├── .github/
│   ├── dependabot.yml                 # Automated dependency updates
│   └── workflows/
│       ├── ci.yml                     # Backend CI & Mobile CI (typecheck + expo-doctor)
│       └── security.yml               # Gitleaks secret scan, npm audit & CodeQL SAST
├── apps/
│   ├── backend/                       # Express + TS REST API, SQL migrations, Docker & Security tests
│   └── mobile/                        # Expo Go + EAS Build React Native app
├── docs/
│   ├── architecture.md                # Full 4-phase architecture & external services
│   ├── deploy-staging.md              # Cloud HTTPS staging & tunnel caveats
│   ├── eas-build-store-checklist.md   # Expo Go -> EAS Build, SSL Pinning, R8 & Store readiness
│   ├── github-security-guide.md       # Private repo setup, git push & secret incident response
│   ├── phase1-contract.md             # Phase 1 Auth/Profile/PDPA contract
│   ├── phase2-contract.md             # Phase 2 Catalog/Cart/Orders/Payment/Admin contract
│   ├── preprod-security-checklist.md  # OWASP MASVS/API verification & residual risks
│   └── security-checklist.md          # Deployment hygiene checklist
├── .gitignore
└── package.json
```

---

## 1. Backend Setup & Run

1. **Copy environment template & generate secrets:**
   ```bash
   cp apps/backend/.env.example apps/backend/.env
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
   Fill `JWT_ACCESS_SECRET` and `OTP_PEPPER` in `apps/backend/.env` (never commit `.env`).

2. **Start PostgreSQL & apply migrations:**
   ```bash
   cd apps/backend
   docker compose up -d postgres
   psql "$DATABASE_URL" -f migrations/001_initial_schema.sql
   psql "$DATABASE_URL" -f migrations/002_phase2_enhancements.sql
   ```

3. **Run Backend API & Security Tests:**
   ```bash
   npm install
   npm run dev:backend
   npm run test:backend
   ```
   Verify health endpoints:
   - `GET http://localhost:4000/health`
   - `GET http://localhost:4000/ready`

---

## 2. Mobile App Setup & Opening in Expo Go (Physical Device)

### Compatible Packages Installation
All dependencies in `apps/mobile` run cleanly in **Expo Go** (no bare-only native modules):
```bash
cd apps/mobile
npx expo install expo-secure-store expo-local-authentication expo-image-picker expo-linking expo-crypto expo-font @expo-google-fonts/ibm-plex-sans-thai @expo/vector-icons expo-haptics expo-status-bar react-native-safe-area-context
```

### Step-by-Step Expo Go Launch
1. **Install Expo Go** on your iPhone (App Store) or Android phone (Google Play).
2. **Configure `apps/mobile/.env`:**
   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   ```
   Set `EXPO_PUBLIC_API_BASE_URL` to your **HTTPS Staging URL** (e.g., `https://api-staging.example.com/api/v1`) or an HTTPS tunnel to your local backend (e.g., `cloudflared tunnel --url http://localhost:4000`, appending `/api/v1`). Do **not** use `localhost` or `127.0.0.1` when testing on a physical phone.
3. **Start Metro Bundler:**
   - Same Wi-Fi network:
     ```bash
     cd apps/mobile
     npx expo start
     ```
   - Different network / restrictive corporate Wi-Fi:
     ```bash
     npx expo start --tunnel
     ```
     > **Important:** `npx expo start --tunnel` ONLY tunnels the Metro JS bundle to Expo Go; it does **NOT** expose your local Backend API (`:4000`). Your phone still needs an HTTPS Staging API URL or separate backend tunnel.
4. **Scan the QR Code** using Camera (iOS) or the Expo Go app (Android).

### Troubleshooting Expo Go
- **SDK Version Mismatch:** Update Expo Go from the App Store / Play Store or align Expo SDK via `npx expo install --check`.
- **Network / Timeout Error in App:** Confirm `EXPO_PUBLIC_API_BASE_URL` is reachable from your phone's browser (`https://<your-api>/health`), check firewall rules, and verify `CORS_ALLOWED_ORIGINS` on the backend.
- **Native Hardening Note:** SSL/Certificate Pinning, ProGuard/R8 obfuscation, and verified App Links/Universal Links apply when building with **EAS Build** (`apps/mobile/eas.json`). See [docs/eas-build-store-checklist.md](docs/eas-build-store-checklist.md).

---

## 3. Pushing Safely to GitHub

Follow [docs/github-security-guide.md](docs/github-security-guide.md) to verify `git status` and staged files before pushing so zero secrets ever enter Git history.
