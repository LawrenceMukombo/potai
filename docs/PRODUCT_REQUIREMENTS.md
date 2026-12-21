# ZamBid — Product Requirements Document (PRD)

**Version:** 1.0 (M0 Baseline)  
**Date:** 20 December 2026  
**Promoter:** Lamton Investments Limited (proposed; subject to PACRA and trademark confirmation)  
**Initial Operating Area:** Solwezi, Manyama, and Kalumbila (North-Western Province, Zambia)  
**Primary Sources:** `ZamBid_Autonomous_Development_Agent_Prompt.md`, `ZamBid_Illustrated_Business_Concept.pdf`, `ZamBid_SecureTrade_Protection_Framework.pdf`

---

## 1. Product Vision & Scope

ZamBid is a multi-vendor digital commerce and trust platform engineered for North-Western Province, Zambia, with national expansion capability. It combines structured local commerce with **SecureTrade**—a server-enforced identity, payment protection, evidence-backed fulfilment, and dispute resolution framework.

### Supported Commerce Models (Phased)
1. **C2C (Pilot):** Verified individuals selling new and pre-owned goods.
2. **B2C (Pilot):** Verified local retail stores and SMEs with branded storefronts.
3. **B2B & Reverse Marketplace / RFQ (Gated M7):** Mining suppliers, contractors, and institutional buyers.
4. **Controlled Timed Auctions (Gated M7):** Server-authoritative bidding with anti-sniping and self-bid prevention; disabled until legal/auctioneer licensing and payment gates clear.
5. **Agriculture & Farm-to-Mine (Gated M7):** Produce, inputs, and institutional supply chains.
6. **Services & Equipment Hire/Rentals (Gated M7):** Vetted services and deposit-backed rentals via authorised financial partners.

### Regional & Localization Defaults
- **Currency:** Zambian Kwacha (`ZMW`), stored and calculated in integer minor units (`ngwee`, 1 ZMW = 100 ngwee). No floating-point financial arithmetic.
- **Timezone:** `UTC` for storage and calculations; `Africa/Lusaka` (`CAT`, UTC+2) for display.
- **Geography:** Admin-managed hierarchy (`Province -> District -> Service Zone -> Approved Pickup Point`). No hard-coded provincial boundaries or exposed residential coordinates.
- **Language:** English default, structured i18n keys for future local-language onboarding assistance.
- **Bandwidth:** Mobile-first PWA with low-data / text-first mode, responsive compressed imagery, and safe offline caching of public non-sensitive shell only.

---

## 2. User Roles & Segregation of Duties

Every person holds one verified personal identity (`users`) with scoped roles (`user_roles`) and optional business memberships (`organisation_memberships`).

| Role Code | Scope | Key Privileges | Hard Restrictions |
|---|---|---|---|
| `visitor` | Public | Browse/search public catalogue, view public storefronts & policies | No buying, selling, bidding, messaging, or payouts |
| `applicant` | Own account | Complete onboarding, view verification status, submit corrections/appeals | No transactional privileges |
| `verified_buyer` | Verified account | Purchase, make offers, bid (when gated module active), message, track orders, open disputes, review completed orders | Cannot publish listings until seller verification passes |
| `verified_individual_seller` | Verified account | Buyer privileges + listings, inventory, fulfilment, settlement statements | Payout destination must match verified identity |
| `business_owner` | Organisation | KYB management, staff invitations, storefront, invoices, reports | Scoped strictly to own organisation |
| `business_staff` | Organisation | Owner-granted granular permissions | Cannot override personal KYC or change payout accounts unilaterally |
| `procurement_buyer` / `approved_supplier` | Organisation (Gated) | RFQs, confidential quotations, award decisions | Restricted tender visibility |
| `collection_agent` / `courier_operator` | Task-scoped | Custody handover, inspection capture, sealed parcel tracking | Cannot view KYC vault or initiate payouts |
| `kyc_reviewer` | Operations | Review verification cases via audited JIT vault access | Cannot review own account or settle funds |
| `moderator` | Operations | Listing, review, and chat abuse moderation | Cannot access KYC vault or release funds |
| `risk_analyst` | Operations | Review risk alerts, place documented holds | Cannot unilaterally approve payouts |
| `dispute_officer` | Operations | Evidence-led dispute resolution | Separated from finance and independent of appeals |
| `appeals_officer` | Operations | Independent second-level dispute/verification appeal review | Cannot review cases they originally decided |
| `finance_reconciler` | Finance | Reconcile provider ledgers, propose settlement/refund actions | Maker-only; cannot self-approve releases |
| `settlement_approver` | Finance | Approve eligible provider release/refund commands (checker) | Cannot initiate the request they approve |
| `support_officer` | Operations | Customer assistance on scoped tickets | No vault access, no manual "mark paid" |
| `compliance_officer` | Governance | Privacy requests, DPIA/retention oversight, regulatory reporting | Read/policy scoped |
| `auditor` | Governance | Read-only scoped audit log and ledger inspection | Strictly read-only |
| `config_admin` | Platform | Effective-dated policy, geography, category, and feature flag management | Cannot disable mandatory verification or financial safety gates |
| `superadmin` | Break-glass | Emergency recovery under dual-control and full audit | No shared accounts; MFA mandatory |

---

## 3. Non-Negotiable SecureTrade Launch Gates

1. **Verified Participation:** Fail-closed server-side enforcement. Partial verification (e.g., OTP-only or ID-only without SIM ownership confirmation) MUST NEVER grant trading privileges.
2. **Lawful Identity Processing:** Zambia Data Protection Act No. 3 of 2021 compliance, DPC registration, and legal basis confirmed before collecting live NRC/passport or biometric data.
3. **Verified Mobile Ownership:** OTP confirms possession; authorised MNO match or independently verified carrier attestation confirms SIM ownership.
4. **Protected Payment Capability:** Bank of Zambia-authorised payment partner with written confirmation of safeguarded conditional settlement. ZamBid never holds customer funds in its own account. Disabled in production until approved.
5. **Evidence-Backed Fulfilment:** Supervised pickup/inspection (candidate pilot: Zachi Computer Centre, Solwezi, subject to agreement/insurance) with order-specific single-use handover codes.
6. **Secure Operations:** Segregation of duties, maker-checker finance controls, append-only operational ledger, tested backups/restore, and independent security review.

---

## 4. Proposed Commercial Fee Hypotheses (Pending Founder Approval)

All rates below are configurable, effective-dated policy hypotheses—not final commercial commitments:
- Basic product listing: **Free**
- Completed retail merchandise commission: **4.0%** (proposed range 3–5%), e.g., K4,500 item + K50 delivery -> K180 platform commission, K4,320 seller proceeds, K50 delivery allocation, K4,550 buyer total (excluding disclosed provider fees/taxes).
- Featured listing: K10–K30; Homepage promotion: K50–K150.
- Business subscriptions: Starter K99/mo, Professional K249/mo, Enterprise K499+/mo.
- High-value categories (vehicles, property, industrial machinery): Capped commissions or fixed listing fees; default to moderated inquiry until compliance clears.

---

## 5. Outstanding Founder Decisions & Partner Approvals

| ID | Decision / Approval Required | Impacted Milestone | Current Default Posture |
|---|---|---|---|
| DEC-01 | Confirm legal operating entity (Lamton Investments Limited) & PACRA/trademark for "ZamBid" | M0 / M6 | Labelled "proposed" in all docs |
| DEC-02 | Engage Zambia-qualified counsel & DPC on Data Protection Act No. 3 of 2021 (biometrics, NRC capture, residency) | M2 / M6 | Live biometric/ID capture disabled in production |
| DEC-03 | Confirm BoZ-authorised payment partner capable of safeguarded conditional release (MTN MoMo, Airtel Money, Zamtel, Card) | M4 / M6 | Sandbox adapter only; Protected Payment disabled in prod |
| DEC-04 | Confirm MNO subscriber-match APIs or carrier attestation process (MTN, Airtel, Zamtel) | M2 / M6 | Sandbox adapter only; trading disabled without verified gate |
| DEC-05 | Select Zambia-resident managed cloud provider (evaluate Paratus Zambia, Infratel) vs conditional AWS sandbox | M6 | Local Docker dev; cloud-portable manifests |
| DEC-06 | Confirm Zachi Computer Centre pickup desk agreement, staffing, and custody insurance | M5 / M6 | Configurable pickup point marked `[PROPOSED PILOT]` |
| DEC-07 | Approve final fee schedule, dispute SLA targets (24h ack / 48h evidence / 5–10d resolution), and acceptance windows (48h / 72h) | M3 / M5 | Effective-dated policy engine with proposed defaults |
