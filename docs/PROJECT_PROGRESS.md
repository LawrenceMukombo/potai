# ZamBid — Project Progress & Decision Log

**Last Updated:** 20 December 2026

## Milestone Status

| Milestone | Scope | Status | Notes |
|---|---|---|---|
| **M0 — Discovery** | Repo inspection, reference PDF review, PRD, Traceability Matrix, Architecture, Threat Model & DPIA | **Completed** | All baseline docs recorded in `docs/` before scaffolding code. |
| **M1 — Foundation** | Monorepo scaffold, Docker Compose (Postgres+PostGIS, Redis), SQL migrations, synthetic seed, Auth & RBAC, Fail-closed SecureTrade guard, Public catalogue API, Next.js PWA (no Vite) | **Completed (Verified)** | Typecheck, 16/16 unit & real-DB API integration tests, and builds verified; see `docs/TEST_REPORT.md`. |
| **M2 — SecureTrade Onboarding** | KYC/KYB state machines, encrypted vault, sandbox OTP/MNO adapters, review/appeal queues, risk alerts | **Completed (Verified)** | Additive migration `0002_m2_securetrade_onboarding.sql`, AES-256-GCM vault + JIT audit log, sandbox OTP & MNO adapters, segregation-of-duties review/appeals/risk queues, and web UI verified against live Postgres+PostGIS. Production live gates remain disabled pending DPC & MNO approvals. |
| **M3 — Commerce** | Full listing lifecycle, stock reservations, Make an Offer, multi-vendor cart, order snapshots | Pending | — |
| **M4 — Financial Safety** | Payment provider interface, sandbox adapter, double-entry ledger, webhooks, reconciliation, maker-checker | Pending | Production disabled pending BoZ-authorised partner contract. |
| **M5 — Operations** | Pickup desk, handover codes, inspection, returns, disputes/appeals, risk engine, dashboards | Pending | — |
| **M6 — Pilot Readiness** | Regulatory/legal review, pen test, DR rehearsal, Solwezi pilot launch | Blocked on external approvals | — |
| **M7 — Expansion** | Auctions, RFQ, Agriculture, Services, Rentals, AI listing assistant | Backlog (Feature-flagged off) | — |

## Decision Log

- **2026-12-20 — D001:** Confirmed workspace contains both reference PDFs (`ZamBid_Illustrated_Business_Concept.pdf` and `ZamBid_SecureTrade_Protection_Framework.pdf`) and no pre-existing codebase.
- **2026-12-20 — D002:** Selected pnpm monorepo with `apps/web` (Next.js App Router, no Vite), `apps/api` (Express + TypeScript), `apps/worker` (Node.js + TypeScript), `packages/shared`, and `packages/policy`.
- **2026-12-20 — D003:** Selected PostgreSQL 16 + PostGIS 3.4 via Docker Compose for local development and real-DB integration tests; integer `ngwee` minor units for all ZMW amounts.
- **2026-12-20 — D004:** Confirmed all development data is explicitly marked `[SYNTHETIC DEV DATA]` and all unapproved external capabilities (Protected Payment, Biometric Liveness, Live MNO Match) default to `disabled` in feature flags.
