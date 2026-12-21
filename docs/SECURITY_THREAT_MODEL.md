# ZamBid — Security Threat Model, DPIA Summary & Compliance Controls

**Version:** 1.0 (M0 Baseline)  
**Date:** 20 December 2026  
**Disclaimer:** This document is an engineering risk assessment and privacy-by-design baseline, NOT legal advice or regulatory approval. Zambia-qualified legal counsel, the Data Protection Commission (DPC), and the Bank of Zambia (BoZ) must validate obligations prior to production.

---

## 1. Threat Model (STRIDE + Marketplace-Specific Abuse)

| Threat | Attack Vector | Impact | Implemented / Planned Mitigations |
|---|---|---|---|
| **Unverified Trading Bypass** | Calling write APIs (`POST /listings`, orders, messages) with `applicant` or partially verified account | Fraudulent listings, scams | Fail-closed server-side middleware (`requireVerifiedTrader`) evaluating `packages/policy` on every write route and worker job. |
| **Account Enumeration & Brute Force** | Probing `/auth/register`, `/auth/login`, or OTP endpoints | Credential stuffing, user privacy leak | Non-enumerating auth responses, strict rate limiting, Argon2id/scrypt hashing, short-lived hashed OTPs (M2). |
| **SIM Swap / Account Takeover** | Attacker hijacks SIM to reset password or change payout account | Theft of seller proceeds | No SMS-only recovery or payout changes; step-up MFA, cooling-off window, old/new contact alerts, MNO SIM-swap risk signals (M2/M4). |
| **Forged Payment Confirmation** | Fake webhooks, replayed callbacks, screenshot proofs, amount/currency tampering | Unfunded dispatch, financial loss | Signed webhook verification + authoritative provider API lookup, idempotency keys, integer `ngwee` amount/currency match, no manual "mark paid" (M4). |
| **Identity Vault Compromise** | SQL injection, IDOR, over-privileged staff accessing NRC/passport/selfie | Severe identity theft & DPA breach | Separate encrypted vault boundary, parameterised SQL, JIT audited access, no raw IDs in app tables/logs, keyed HMAC duplicate-ID tokens (M2). |
| **Insider Abuse** | Staff approving own KYC, altering payout and approving settlement | Collusive fraud | Strict role separation, self-review prohibition, maker-checker dual approval for payouts/refunds, tamper-evident audit logs. |
| **Physical Safety / Stalking** | Extracting seller home address or EXIF GPS from product photos | Physical harm | EXIF stripping on upload, district/pickup-point granularity only on public listings, residential addresses scoped strictly to active fulfilment. |
| **Offline Cache Leakage** | Sensitive API data cached by PWA service worker on shared devices | Unauthorized data exposure | Service worker caches static public assets only; `/api/v1/auth`, `/api/v1/verification`, and authenticated responses send `Cache-Control: no-store`. |

---

## 2. Data Protection Impact Assessment (DPIA) & Data Classification Map

Relevant baseline statute: **Zambia Data Protection Act No. 3 of 2021** (especially ss. 14–15 sensitive data and ss. 70–71 cross-border transfer/storage) and **Electronic Communications and Transactions Act No. 4 of 2021**.

| Data Class | Examples | Storage Location | Retention Target (Pending Legal Approval) | Publicly Visible? |
|---|---|---|---|---|
| **Public Catalogue** | Listing title, price, condition, district, pickup point, EXIF-stripped product photos | Core PostgreSQL + Public Object Store | Active + archive policy | Yes |
| **Account & Contact** | Legal name, E.164 phone, email, DOB, district | Core PostgreSQL (encrypted at rest) | Account lifetime + statutory period | Display name & district only; NEVER phone/DOB/address |
| **Sensitive Identity (M2)** | NRC front/back, passport page, live liveness capture | Separate Zambia-resident encrypted Identity Vault | Raw capture deleted shortly after completion (planning target: 30 days if lawful); legal holds preserved | NEVER |
| **Identity Uniqueness Token (M2)** | HMAC-SHA256 keyed token of normalised ID type + issuer + number | Core DB / Vault index (key in KMS/Secrets Manager) | Account lifetime + anti-fraud retention | NEVER |
| **Financial / Operational Ledger (M4)** | Order snapshots, fee allocations, provider refs, settlement states | Append-only PostgreSQL tables | Statutory tax/financial retention (e.g., 6–7 years, confirm with ZRA/counsel) | Scoped to order parties & finance/audit |
| **Audit Logs** | Actor ID, role, action, resource ID, correlation ID, redacted metadata | Append-only PostgreSQL / tamper-evident store | Per compliance policy | NEVER (auditor/compliance only) |

---

## 3. Mandatory Pre-Production Legal & Partner Checklists

- [ ] **DPC Registration & Sensitive Data Approval:** Confirm lawful basis for NRC/passport capture, biometrics (if used), and retention schedule. Keep automated biometric capture disabled until approved.
- [ ] **Data Residency Audit:** Confirm Zambia-resident location of compute, database, backups, logs, monitoring, and support access.
- [ ] **Payment Partner Contract Checklist (BoZ):** Verify BoZ licence, legal title/segregation of safeguarded funds, conditional release API, refund/chargeback powers, insolvency treatment, reconciliation reports, and signed webhook spec.
- [ ] **MNO Verification Agreement:** Confirm lawful subscriber-match API or authenticated carrier attestation process with MTN, Airtel, and Zamtel.
- [ ] **Independent Penetration Test & DR Restore Rehearsal:** Zero unresolved Critical/High findings; measured RPO/RTO validation.
