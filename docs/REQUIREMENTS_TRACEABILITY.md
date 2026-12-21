# ZamBid — Requirements Traceability Matrix

**Version:** 1.0  
**Last Updated:** 20 December 2026  

| Req ID | Requirement Summary | Source | Target Milestone | Module / Artifact | Verification / Test | Status |
|---|---|---|---|---|---|---|
| REQ-001 | Modular monolith architecture (Next.js no-Vite PWA, Express API, PostgreSQL+PostGIS, Worker) | Master §5 | M1 | `apps/web`, `apps/api`, `apps/worker`, `database/` | Typecheck, build, integration tests | Verified (M1) |
| REQ-002 | ZMW minor-unit integer arithmetic (`ngwee`), UTC storage, `Africa/Lusaka` display | Master §2, §5, §8 | M1 | `packages/shared/src/money.ts`, `packages/policy/src/fees.ts` | Unit tests incl. K4,500+K50 example | Verified (M1) |
| REQ-003 | Configurable geography (`Province -> District -> Zone -> Pickup Point`) with PostGIS, no residential coords | Master §2, §5, §11 | M1 | `database/migrations/0001_m1_foundation.sql`, `apps/api/src/routes/geography.ts` | Integration tests | Verified (M1) |
| REQ-004 | Single user identity with scoped RBAC roles and segregation of duties | Master §3 | M1 | `packages/policy/src/rbac.ts`, `apps/api/src/middleware/auth.ts` | Unit & API authz tests | Verified (M1) |
| REQ-005 | Fail-closed SecureTrade verification gate blocking unverified/partial accounts from trading | Master §6, §16 | M1/M2 | `packages/policy/src/verification.ts`, `apps/api/src/middleware/auth.ts` | Negative API & unit tests | Verified (M1) |
| REQ-006 | Secure authentication (scrypt hashing, JWT + rotating refresh tokens, session revocation, no PII/secret logging) | Master §5, §6.3 | M1 | `apps/api/src/routes/auth.ts`, `apps/api/src/security/` | Integration tests | Verified (M1) |
| REQ-007 | Public catalogue browse/search (keyword, category, district, price, condition, sort) with no private contacts | Master §4, §7 | M1 | `apps/api/src/routes/listings.ts`, `apps/web/src/app/browse/` | Integration & UI build | Verified (M1) |
| REQ-008 | Responsive accessible PWA design system (Navy/Emerald/Warm Neutral, collapsible sidebar, low-data mode, safe offline cache) | Master §4, Rules §27/30 | M1 | `apps/web/src/components/`, `apps/web/public/manifest.webmanifest` | Production build & typecheck | Verified (M1) |
| REQ-009 | Independent KYC/KYB verification state machines, encrypted identity vault, sandbox OTP/MNO adapters, review/appeal | Master §6 | M2 | `apps/api` (M2), `database/migrations/0002_*` | Planned M2 | Planned |
| REQ-010 | Full listing lifecycle, stock reservations, Make an Offer, multi-vendor cart, order snapshots | Master §7 | M3 | `apps/api` (M3), `apps/web` (M3) | Planned M3 | Planned |
| REQ-011 | Payment provider interface, sandbox adapter, append-only double-entry ledger, webhook verification, reconciliation, maker-checker | Master §8 | M4 | `apps/api` (M4), `apps/worker` (M4) | Planned M4 | Planned |
| REQ-012 | Fulfilment, inspection desk, single-use handover codes, returns, disputes & independent appeals | Master §9 | M5 | `apps/api` (M5), `apps/web` (M5) | Planned M5 | Planned |
| REQ-013 | Rules-first fraud risk engine, moderation queue, operational dashboards, audit exports | Master §10, §15 | M5 | `apps/api` (M5), `apps/web` (M5) | Planned M5 | Planned |
| REQ-014 | Pilot readiness: DPC/BoZ legal sign-off, pen test, DR restore rehearsal, Zambia-resident cloud | Master §13, §14, §17 | M6 | `docs/RELEASE_CHECKLIST.md` | External gates | Blocked on Approvals |
| REQ-015 | Gated modules: Auctions, RFQ, Agriculture, Services, Rentals, AI listing assistant | Master §11 | M7 | Feature-flagged modules | Gated | Backlog (Disabled) |
