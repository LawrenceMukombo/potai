# ZamBid — Regional Marketplace & SecureTrade Trust Platform

**Initial operating area:** Solwezi, Manyama, and Kalumbila (North-Western Province, Zambia)  
**Proposed promoter:** Lamton Investments Limited (subject to formal PACRA/trademark confirmation)  
**Current milestone:** M0 (Discovery & Architecture) + M1 (Foundation)

> **Important:** All accounts, listings, and verification fixtures in this repository are clearly labelled **`[SYNTHETIC DEV DATA]`**. Protected Payment checkout, live biometric liveness, and live MNO SIM-ownership APIs are **disabled by default** pending written regulatory, legal, and partner approvals.

---

## Architecture Overview

- `apps/web` — Next.js App Router responsive PWA (**no Vite**), Tailwind CSS, collapsible sidebar navigation, low-data mode, safe public-only service worker.
- `apps/api` — Node.js + Express + TypeScript versioned REST API (`/api/v1`), OpenAPI 3.1, scrypt password hashing, JWT + rotating refresh token sessions, RBAC, and fail-closed SecureTrade verification gate.
- `apps/worker` — Separate background outbox processor with `FOR UPDATE SKIP LOCKED`, retry backoff, and dead-letter handling.
- `packages/shared` — ZMW integer minor-unit (`ngwee`) money math, Zambian E.164 phone normalisation, Zod validation schemas.
- `packages/policy` — RBAC permission matrix, segregation-of-duties rules, fail-closed verification state evaluator, and effective-dated fee engine.
- `database/` — Additive PostgreSQL 16 + PostGIS 3.4 SQL migrations and idempotent synthetic seeds.
- `docs/` — PRD, Requirements Traceability, Architecture, Threat Model & DPIA, Progress Log, and Test Reports.

---

## Local Setup (Windows PowerShell — Step by Step)

1. **Copy the local environment template** (never commit `.env`):
   ```powershell
   Copy-Item .env.example .env
   ```
2. **Install dependencies**:
   ```powershell
   pnpm install
   ```
3. **Start PostgreSQL + PostGIS and Redis via Docker Compose**:
   ```powershell
   docker compose up -d
   ```
   Verify containers are healthy:
   ```powershell
   docker compose ps
   ```
4. **Apply additive database migrations and synthetic development seed**:
   ```powershell
   pnpm run db:migrate
   pnpm run db:seed
   ```
5. **Run typechecks, unit tests, real-DB API integration tests, and production builds**:
   ```powershell
   pnpm run check
   pnpm run test
   pnpm run build
   ```
6. **Start local development servers** (in separate terminals):
   ```powershell
   pnpm run dev:api     # http://localhost:4000/api/v1/health
   pnpm run dev:worker  # Background outbox processor
   pnpm run dev:web     # http://localhost:3000
   ```

---

## Synthetic Local Dev Accounts (Non-Production Only)

Password for all three synthetic accounts: `ZamBidDev2026!`

- `applicant@synthetic.zambid.local` — Unverified applicant (blocked from trading)
- `partial@synthetic.zambid.local` — OTP verified only, SIM ownership pending (blocked from trading — proves fail-closed gate)
- `seller@synthetic.zambid.local` — Sandbox-only verified seller (can submit listings for moderation)

---

## Rollback & Troubleshooting

- **Stop local containers without deleting data:** `docker compose stop`
- **Database port 5444 / Redis port 6380:** Docker Compose maps PostgreSQL+PostGIS to host port `5444` (`POSTGRES_PORT`) and Redis to host port `6380` (`REDIS_PORT`) to avoid conflicting with existing local services.
- **Never run synthetic seeds in production:** `apps/api/src/scripts/seed.ts` refuses to run when `NODE_ENV=production`.
