# Changelog

## [0.2.0] - 2026-12-20 (M2 SecureTrade Onboarding)

### Added
- **Additive M2 Schema (`database/migrations/0002_m2_securetrade_onboarding.sql`):** `organisations`, `organisation_memberships`, `verification_challenges`, `identity_vault_records` (AES-256-GCM encrypted at rest), `vault_access_logs`, `verification_appeals` (DB-enforced independence constraint), and `risk_alerts`.
- **Synthetic Operational Staff Seeds (`apps/api/src/scripts/seed.ts`):** Idempotent synthetic `kyc_reviewer`, `appeals_officer`, and `risk_analyst` accounts for local RBAC and segregation-of-duties verification.
- **Policy & Shared Schemas:** `canAccessVaultRecord` and `canAdjudicateAppeal` segregation-of-duties helpers + Zod validation schemas for M2 onboarding, KYB, vault, appeals, and risk workflows.
- **SecureTrade M2 API (`apps/api/src/routes/verification.ts`, `security/vaultCrypto.ts`, `services/verificationAdapters.ts`):** Case start, hashed sandbox OTP challenge/verify (still fail-closed), sandbox MNO SIM-ownership match, AES-256-GCM encrypted vault with duplicate SHA-256 detection, business KYB submission, JIT audited vault inspection, supervised KYC review decisions, independent appeals adjudication, and risk alert holds.
- **Next.js M2 UI:** Interactive SecureTrade onboarding wizard at `/account/verification` and role-scoped Operations KYC/Appeals/Risk console at `/ops/kyc` linked from the collapsible sidebar.

### Fixed
- Fixed PostgreSQL parameter type inference cast (`$1::uuid` / `$1::text`) in `POST /api/v1/auth/register` audit event insertion.

## [0.1.0] - 2026-12-20 (M0 Discovery + M1 Foundation)

### Added
- **M0 Documentation:** `docs/PRODUCT_REQUIREMENTS.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/ARCHITECTURE.md`, `docs/SECURITY_THREAT_MODEL.md`, `docs/PROJECT_PROGRESS.md`.
- **Monorepo Foundation:** pnpm workspace (`apps/web`, `apps/api`, `apps/worker`, `packages/shared`, `packages/policy`), `docker-compose.yml` (PostgreSQL 16 + PostGIS 3.4, Redis 7), `.env.example`, GitHub Actions CI.
- **Database Schema & Synthetic Seed:** Additive migration `database/migrations/0001_m1_foundation.sql` and idempotent synthetic seed `database/seeds/synthetic_seed.sql` + TypeScript runner.
- **Shared & Policy Packages:** ZMW integer `ngwee` arithmetic, E.164 Zambia phone validation, 22 RBAC roles, segregation-of-duties checks, fail-closed SecureTrade verification engine, and deterministic fee calculator.
- **REST API & Worker:** Express `/api/v1` endpoints for health, geography, categories, public catalogue, auth (register/login/refresh/logout/me), verification status, fee preview, feature flags, OpenAPI 3.1, and outbox worker.
- **Next.js PWA (No Vite):** ZamBid design system (Deep Navy, Emerald Trust, Warm Neutral), collapsible categorized sidebar, low-data mode toggle, safe public-only service worker, and public/applicant flows.
