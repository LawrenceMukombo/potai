# ZamBid — System Architecture & Engineering Design

**Version:** 1.0 (M0/M1 Baseline)  
**Date:** 20 December 2026  

---

## 1. Architectural Style

ZamBid is designed as a **cloud-portable modular monolith** with strict domain boundaries, typed contracts, and a separate background worker process. This avoids premature microservices overhead while preserving clean seams for future extraction (e.g., isolated Identity Vault service).

### Repository Structure
```text
zambid/
├── apps/
│   ├── web/          # Next.js (App Router, NO Vite) responsive PWA + Design System
│   ├── api/          # Node.js + Express + TypeScript versioned REST API (/api/v1)
│   └── worker/       # Separate outbox/job processor (retries, expiry, reconciliation)
├── packages/
│   ├── shared/       # Shared TypeScript types, Zod schemas, ZMW ngwee money math, E.164 Zambia utils
│   └── policy/       # RBAC matrix, fail-closed SecureTrade verification engine, effective-dated fee engine
├── database/
│   ├── migrations/   # Additive, versioned SQL migrations (PostgreSQL + PostGIS)
│   └── seeds/        # Clearly labelled synthetic development seeds
├── docs/             # PRD, Architecture, Threat Model, DPIA, Policies, Progress, Test Reports
├── docker-compose.yml
└── .env.example
```

---

## 2. Container & Security Boundary Diagram

```mermaid
flowchart TB
    subgraph Client["User Devices (Mobile & Desktop)"]
        PWA["ZamBid Web PWA (Next.js, No Vite)\nPublic shell cache only; no sensitive offline storage"]
    end

    subgraph AppBoundary["Application Boundary (Zambia-Resident Cloud Candidate)"]
        API["ZamBid REST API (Node.js / Express / TS)\nRate Limits, Helmet, RBAC, Fail-Closed SecureTrade Gate"]
        Worker["Background Worker (Node.js / TS)\nTransactional Outbox, Expiry, Reconciliation"]
    end

    subgraph DataLayer["Private Data Layer (No Public Access)"]
        PG[("PostgreSQL 16 + PostGIS\nCore Domain, Double-Entry Ledger, Audit, Outbox")]
        Redis[("Redis\nRate Limit Counters & Queues")]
        PublicMedia[("Public Object Store\nEXIF-stripped Listing Media")]
        Vault[("Isolated Identity Vault (M2)\nEncrypted KYC/KYB Docs, JIT Audited Access")]
    end

    subgraph External["External Partners (Contract-Gated, Sandbox Only in Dev)"]
        MNO["MNO / Carrier Verification\n(MTN, Airtel, Zamtel)"]
        Pay["BoZ-Authorised Payment Partner\n(Safeguarded Conditional Release)"]
        Maps["OSM / MapLibre / CARTO Tiles\n(District & Pickup Point Granularity Only)"]
    end

    PWA -->|"HTTPS / JSON + HttpOnly Cookies"| API
    PWA -.->|"Public Tile Requests (Opt-out in Low-Data Mode)"| Maps
    API --> PG
    API --> Redis
    API --> PublicMedia
    API -.->|"JIT Scoped Vault Token (M2)"| Vault
    Worker --> PG
    Worker --> Redis
    API -.->|"Sandbox Adapter"| MNO
    API -.->|"Signed Webhooks & Idempotent API"| Pay
```

---

## 3. Core Entity Relationship Diagram (M1 Foundation + Planned Extensions)

```mermaid
erDiagram
    USERS ||--|| USER_PROFILES : has
    USERS ||--o{ AUTH_SESSIONS : maintains
    USERS ||--o{ USER_ROLES : holds
    USERS ||--o{ VERIFICATION_CASES : submits
    VERIFICATION_CASES ||--o{ VERIFICATION_CHECKS : contains
    USERS ||--o{ CONSENT_RECORDS : signs

    PROVINCES ||--o{ DISTRICTS : contains
    DISTRICTS ||--o{ SERVICE_ZONES : defines
    DISTRICTS ||--o{ PICKUP_POINTS : hosts

    CATEGORIES ||--o{ CATEGORIES : parent_of
    CATEGORIES ||--o{ LISTINGS : classifies
    USERS ||--o{ LISTINGS : sells
    DISTRICTS ||--o{ LISTINGS : located_in
    PICKUP_POINTS ||--o{ LISTINGS : optional_pickup
    LISTINGS ||--o{ LISTING_MEDIA : displays

    POLICY_VERSIONS ||--o{ AUDIT_EVENTS : logged_in
    USERS ||--o{ AUDIT_EVENTS : actor
```

---

## 4. Key Architecture Decision Records (ADRs)

### ADR-001: Next.js (No Vite) for Mobile-First PWA
- **Decision:** Use Next.js App Router with TypeScript and Tailwind CSS; zero Vite dependencies.
- **Rationale:** Satisfies explicit no-Vite specification, supports SSR for public SEO/catalogue fast first paint on low-bandwidth Zambian mobile connections, and enables controlled PWA caching.

### ADR-002: Integer Minor-Unit Currency (`ngwee`)
- **Decision:** Store and compute all ZMW monetary amounts as `BIGINT` minor units (`1 ZMW = 100 ngwee`).
- **Rationale:** Eliminates IEEE-754 floating-point rounding drift in commissions, split orders, and double-entry ledger reconciliation.

### ADR-003: Fail-Closed Verification Policy Engine (`packages/policy`)
- **Decision:** Centralise RBAC and SecureTrade verification eligibility checks in a pure, unit-tested TypeScript package shared across API middleware and worker jobs.
- **Rationale:** Ensures every write endpoint and background job evaluates identical fail-closed rules (e.g., OTP-only or partial verification never passes).

### ADR-004: Hosting Strategy — Zambia-Resident Managed Cloud vs Conditional AWS
| Option | Data Residency (DPA 2021) | Operational Maturity | Decision |
|---|---|---|---|
| **Zambia-Resident Managed Cloud** (evaluate Paratus Zambia, Infratel) | In-country core DB, vault, logs, backups (subject to written vendor verification) | Managed compute/DB/network; requires vendor SLA due diligence | **Recommended Production Candidate** |
| **AWS Africa (Cape Town)** | Located in South Africa (cross-border transfer under DPA ss. 70–71); Rekognition Face Liveness not available in Cape Town at review | High automation & IaC | **Synthetic Sandbox Only** unless written DPC/counsel authorisation covers entire data flow |
| **Single Self-Managed VPS** | Varies | Single point of failure, manual patching/DR | **Not Recommended** as sole production host |

### ADR-005: Privacy-Safe Spatial Representation
- **Decision:** Store PostGIS `GEOMETRY(Point, 4326)` only for district centroids and approved public pickup points (e.g., Zachi Computer Centre pilot desk). Public listings reference `district_id` and optional `pickup_point_id`—never residential coordinates.
- **Rationale:** Protects buyer and seller physical safety and prevents stalking or residential address leaks.
