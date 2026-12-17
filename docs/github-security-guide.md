# GitHub Repository Security & Safe Push Guide

## 1. Repository & Branch Protection Setup

1. Create a **Private Repository** on GitHub (do NOT initialize with README/gitignore if pushing an existing local repo).
2. Enable **GitHub Advanced Security / Code Security** (or free public/private repo controls):
   - **Settings → Code security → Secret scanning:** Enable **Secret scanning** and **Push protection**.
   - **Settings → Code security → Dependabot:** Enable **Dependabot alerts** and **Dependabot security updates**.
3. Configure **Branch Protection** on `main` (**Settings → Branches → Add branch protection rule**):
   - Branch name pattern: `main`
   - Require a pull request before merging (at least 1 approval)
   - Require status checks to pass before merging:
     - `Backend Typecheck, Build & Security Tests`
     - `Mobile Typecheck & Expo Doctor`
     - `Secret Scanning (Gitleaks)`
     - `Dependency Vulnerability Audit`
     - `CodeQL SAST (JavaScript / TypeScript)`
   - Do not allow bypassing the above settings / block force pushes & branch deletions.
4. Store CI/Deploy secrets exclusively in **GitHub Actions Secrets** or **EAS Secrets** — never echo secrets in workflow logs.

## 2. Step-by-Step Safe Git Push Commands

```bash
# 1. Initialize repository & default main branch
git init -b main

# 2. Verify .gitignore is active BEFORE staging any files
git status

# 3. Stage files and inspect EVERY staged path to confirm NO .env, .jks, .keystore, .p12, or keys exist
git add .
git status --short
git diff --cached --name-only

# Double-check for accidental secrets in staged diff
git diff --cached | grep -iE "(sk_live|sk_test|whsec_|BEGIN PRIVATE KEY|JWT_ACCESS_SECRET=)" || echo "Clean"

# 4. Commit and push
git commit -m "feat: secure ecommerce monorepo (phases 1-4)"
git remote add origin https://github.com/<your-org>/<your-repo>.git
git push -u origin main
```

## 3. Emergency Incident Response (If a Secret Was Accidentally Pushed)

**WARNING:** Deleting a commit or pushing a new commit removing the file is **NOT** sufficient — the secret remains in Git history, reflogs, caches, and potential forks/clones.

1. **Revoke & Rotate Immediately (First 5 Minutes):**
   - Rotate `JWT_ACCESS_SECRET` & `OTP_PEPPER` (forces invalidation of compromised tokens).
   - Rotate PostgreSQL password & `DATABASE_URL`.
   - Roll Stripe `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in Stripe Dashboard.
   - Revoke exposed AWS/S3/R2 IAM keys or Android Upload Keystore (contact Google Play Support for upload key reset if compromised).
2. **Purge Git History:**
   - Use `git filter-repo --invert-paths --path <leaked-file>` (or BFG Repo-Cleaner), then `git push --force --all` and `git push --force --tags`.
3. **Audit Access Logs:**
   - Inspect `audit_logs`, Cloud/DB logs, and Stripe API logs for unauthorized activity during the exposure window.
