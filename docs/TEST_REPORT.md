# ZamBid — M1 + M2 Automated Test & Verification Report

**Date:** 20 December 2026  
**Environment:** Windows (Node.js v26.1.0, pnpm 11.22.0, Docker 29.9.2, PostgreSQL 16 + PostGIS 3.4 container on `127.0.0.1:5444`)  
**Data Posture:** 100% Synthetic Development Data (`[SYNTHETIC DEV DATA]`); external live gates disabled.

---

## 1. Executed Verification Commands & Actual Results

| Check | Command | Exit Code | Result Summary |
|---|---|---|---|
| Dependency install | `pnpm install` | `0` | All 6 workspace projects linked cleanly (`esbuild` build approved in `pnpm-workspace.yaml`). |
| Database migrations | `pnpm run db:migrate` | `0` | Applied `0001_m1_foundation.sql` and `0002_m2_securetrade_onboarding.sql` cleanly against live PostgreSQL 16 + PostGIS 3.4 container. |
| Synthetic seed | `pnpm run db:seed` | `0` | Idempotently upserted 22 RBAC roles, North-Western Province & 12 districts (Solwezi/Manyama/Kalumbila active), proposed Zachi Computer Centre pilot desk, 12 categories, 7 feature flags, 3 synthetic trading accounts, 3 synthetic staff accounts (`kyc_reviewer`, `appeals_officer`, `risk_analyst`), and 6 synthetic listings. |
| TypeScript check | `pnpm run check` | `0` | Zero TypeScript errors across `@zambid/shared`, `@zambid/policy`, `@zambid/api`, `@zambid/worker`, and `@zambid/web`. |
| Shared unit tests | `pnpm --filter @zambid/shared test` | `0` | **3 / 3 passed** — ZMW integer `ngwee` arithmetic, K4,500 at 4% = K180, Zambian E.164 phone normalisation & masking. |
| Policy unit tests | `pnpm --filter @zambid/policy test` | `0` | **7 / 7 passed** — K4,500 + K50 = K4,550 / K180 / K4,320 reconciliation, fail-closed visitor/applicant/OTP-only/expired-check denial, buyer-vs-seller payout gate, KYC self-review & finance maker-checker segregation, JIT vault access & independent appeal adjudication segregation. |
| API integration & security tests | `pnpm --filter @zambid/api test` | `0` | **8 / 8 passed** against real PostgreSQL+PostGIS: PostGIS health & fail-closed flags, active districts & proposed Zachi desk, public listing search with zero private phone leakage & `protectedPaymentAvailable: false`, fee preview API, 401 visitor block, 403 `VERIFICATION_REQUIRED` for applicant AND OTP-only partial seller, verified sandbox seller submission + session logout revocation (401 after logout), and full M2 SecureTrade flow (register, OTP, fail-closed check, MNO SIM match, AES-256-GCM vault encryption, JIT audited vault decryption, rejection, original-reviewer appeal block `403`, independent appeals officer overturn, and KYC reviewer approval unlocking trading). |
| Live local servers | `http://localhost:4000/api/v1/health`, `http://localhost:3000`, `/account/verification`, `/ops/kyc` | `200 OK` | PostgreSQL+PostGIS, Redis, Express API, Outbox Worker, and Next.js PWA verified live. |

---

## 2. Explicit Scope Boundaries (Implemented vs Sandbox-Only vs Untested/Blocked)

- **Implemented & Verified (M0 + M1 + M2):** Monorepo foundation, PostgreSQL+PostGIS schema (`0001`, `0002`), idempotent synthetic seeds, Auth (register/login/refresh/logout/me), RBAC + segregation helpers, fail-closed SecureTrade verification middleware, public catalogue/geography/category/fee-preview/OpenAPI endpoints, outbox worker, M2 KYC/KYB state machines, AES-256-GCM encrypted Identity Vault with JIT audit logging, sandbox OTP & MNO SIM-match adapters, supervised review/independent appeals/risk alert queues, and Next.js PWA (no Vite) with collapsible sidebar, low-data mode, `/account/verification` onboarding wizard, and `/ops/kyc` operations console.
- **Sandbox-Only (Not Live):** Verification fixtures (`seller@synthetic.zambid.local`, `partial@synthetic.zambid.local`, `applicant@synthetic.zambid.local`, `reviewer@synthetic.zambid.local`, `appeals@synthetic.zambid.local`, `risk@synthetic.zambid.local`), synthetic listings, proposed Zachi Computer Centre pickup desk, sandbox OTP preview, and sandbox MNO carrier match.
- **Blocked / Pending External Approvals:** Live MNO SIM-ownership matching (MTN/Airtel/Zamtel), live NRC/passport & biometric liveness (DPC legal basis & registration), live Protected Payment conditional release (BoZ-authorised partner contract), Zambia-resident cloud provisioning, independent penetration test.
- **Not Yet Implemented (Planned M3–M7):** M3 full cart/offer/stock-reservation checkout; M4 payment provider adapter & double-entry ledger; M5 handover tokens, inspection, disputes & risk engine; M7 gated auctions/RFQ/rentals/AI.
