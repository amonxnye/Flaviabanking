# Software Requirements Specification (SRS)

## Horizon (Flaviabanking): banking and payments for small businesses

**Version:** 3.0
**Date:** 2026-12-27
**Checked against:** `main` at commit `73a425f`
**Status:** Rewritten so that every requirement states whether the code on `main` meets it.

Related documents:

- [docs/STATUS.md](docs/STATUS.md): what is done and how far the platform is.
- [docs/IMPROVEMENTS.md](docs/IMPROVEMENTS.md): launch gaps, in priority order.
- [README.md](README.md): setup and deployment.

---

## 1. Introduction

### 1.1 Purpose

This document states what Horizon must do, and how well. Each requirement has a status, so a reader can see the gap between the plan and the code.

### 1.2 Scope

Horizon is a web app. A small business uses it to:

- see the balances of its linked bank accounts in one place;
- send ACH transfers to other Horizon users (US only);
- collect MTN and Airtel mobile money payments into a UGX wallet;
- ask an AI assistant about its wallet, collections and accounts;
- manage its profile, plan, data export and account deletion.

Out of scope for version 3.0: card issuing, lending, payouts from the wallet, accounting, payroll, and a mobile app.

### 1.3 Status legend

| Status | Meaning |
|---|---|
| **Met** | The code on `main` does this. The source column shows where. |
| **Partial** | Some of it exists. The note says what is missing. |
| **Not met** | Nothing on `main` does this. |
| **Proposed** | A new requirement from this review. Not built. |

The **Priority** column uses MoSCoW: Must, Should, Could.

### 1.4 Definitions

| Term | Meaning |
|---|---|
| ACH | US bank-to-bank transfer network. Dwolla sends ACH transfers for Horizon. |
| Collection | A request for a mobile money payment. The payer approves it on their phone. |
| Ledger row | One `walletTransactions` document. It records one collection and its status. |
| Funding source | A bank account registered at Dwolla, which can send or receive ACH. |
| Plan tier | `free` (Starter), `pro` (Professional) or `enterprise`. |
| Session cookie | An HTTP-only cookie from Firebase Auth that proves who the user is. |

### 1.5 Open decision that affects this SRS

Two money models are in flight (see [docs/IMPROVEMENTS.md](docs/IMPROVEMENTS.md#0-one-decision-blocks-many-items)):

- **A. Linked banks and real ACH** (Plaid and Dwolla). This is on `main`. This SRS describes it.
- **B. Manual accounts, no money movement.** This is in draft PR 2. If the owner picks B, sections 3.2 and 3.4 must be replaced, and FR-AUTH-01 changes (no SSN).

---

## 2. Overall description

### 2.1 Product perspective

Horizon started in April 2024 as a public banking tutorial. Since June 2026 it has been rebuilt for a real business: security fixes, a mobile money wallet, an AI assistant, a move from Appwrite to Firebase, and a health-check fix pass with the first tests.

### 2.2 Users

| User | Needs |
|---|---|
| Small business owner (primary) | See all balances at once. Collect payments from customers by mobile money. Send money to suppliers. |
| Front desk or cashier | Request a mobile money payment from a customer and see when it is paid. |
| Accountant or bookkeeper | Read history. Export data. |
| Platform operator (Horizon staff) | Keep the service up. Answer support questions. Not served by the app yet. |

### 2.3 Operating environment

- Next.js 14.2.35 (App Router) with React 18 and TypeScript.
- Firebase Auth for sign-in. Firestore for data. Firebase App Hosting for deployment (backend `flaviafintech`, project `silkevents-ug`).
- Modern desktop and mobile browsers. No native app.

### 2.4 Constraints

- Plaid and Dwolla serve the US (Plaid also Canada). Dwolla needs US KYC data at sign-up.
- ioTec Pay collects in UGX only, from Ugandan MTN and Airtel numbers.
- All database access goes through the server. Browsers have no Firestore access.

### 2.5 Assumptions

- The owner holds, or works through partners that hold, the licences needed to collect payments in Uganda. Not verified.
- Provider sandboxes behave like production. Not verified.

---

## 3. Functional requirements

### 3.1 Sign-up, sign-in and sessions

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-AUTH-01 | A user shall sign up with name, email, password and the KYC data that the money provider requires. | Must | Met | `components/AuthForm.tsx`, `lib/actions/user.actions.ts` `signUp`. Asks SSN, date of birth and US address (Dwolla). |
| FR-AUTH-02 | A user shall sign in with email and password. | Must | Met | `signIn` verifies the Firebase ID token on the server. |
| FR-AUTH-03 | A user shall reset a forgotten password by email. The link shall expire and work once. | Must | Not met | No reset flow. Firebase `sendPasswordResetEmail` meets the expiry rule. |
| FR-AUTH-04 | The session shall be an HTTP-only, secure cookie that the server verifies on each request. | Must | Met | `lib/session.ts`, 5-day cookie. |
| FR-AUTH-05 | Logout shall end the session on the server, also for copied cookies. | Must | Met | Refresh tokens revoked. `verifySessionCookie(..., true)`. |
| FR-AUTH-06 | Sign-in, sign-up and reset shall be rate-limited per IP and per account. | Must | Not met | No rate limit code. |
| FR-AUTH-07 | Passwords shall have at least 8 characters, 1 capital letter, 1 number and 1 symbol. | Must | Met | Zod schema in `lib/utils.ts` `authFormSchema`. |
| FR-AUTH-08 | A user shall verify their email address before money actions. | Should | Not met | Proposed. |
| FR-AUTH-09 | A user shall be able to turn on multi-factor sign-in and recover access if they lose the device. | Should | Not met | Proposed. |
| FR-AUTH-10 | A user shall be able to sign out of all devices. | Should | Not met | Proposed. |
| FR-AUTH-11 | If sign-up stops partway, the user shall be able to finish it or start again with the same email. | Must | Met | PR 4 (D23, D24): reuses the Dwolla customer, safe rollback. |

### 3.2 Bank accounts (Plaid)

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-BANK-01 | A user shall link a bank account through Plaid Link. | Must | Met | `components/PlaidLink.tsx`, `exchangePublicToken`. Sandbox keys. |
| FR-BANK-02 | The server shall take the user from the session when it links a bank, never from the browser. | Must | Met | PR 4 (D8). |
| FR-BANK-03 | A user shall see all linked accounts with their balances. | Must | Met | Home and My banks. |
| FR-BANK-04 | A user shall unlink a bank account. | Must | Met | `unlinkBankAccount` in `lib/actions/settings.actions.ts`. |
| FR-BANK-05 | The number of linked banks shall follow the plan limit. | Should | Met | `lib/plans.ts`, enforced since PR 4. |
| FR-BANK-06 | If linking fails, the user shall see the error and a way to retry. No orphan records shall remain. | Must | Met | PR 4 (D9, D10). |
| FR-BANK-07 | A user shall only read their own bank accounts, also if they change the id in the URL. | Must | Met | PR 4 (D2): `getAccount` checks the session user. |
| FR-BANK-08 | Plaid access tokens and Dwolla funding source URLs shall never reach the browser. | Must | Met | `lib/banks.ts` is server-only. |

### 3.3 Transaction history

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-TXN-01 | A user shall see paged transaction history for each account. | Must | Met | `transaction-history/page.tsx`, 10 rows a page. |
| FR-TXN-02 | The Plaid sync shall read every page once and stop. | Must | Met | PR 4 (D7): cursor passed, 10-page cap. |
| FR-TXN-03 | Debit and credit shall be shown by sign or text, not by colour only. | Must | Met | Signed amounts in `TransactionsTable.tsx`. |
| FR-TXN-04 | A user shall search and filter by date, amount, status and category. | Should | Not met | |
| FR-TXN-05 | A user shall download history as CSV. | Should | Not met | Promised in the Pro plan text. |

### 3.4 Transfers (Dwolla ACH)

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-XFR-01 | A user shall send money from a linked bank to another Horizon user, identified by a signed account id. | Must | Met | `lib/actions/transfer.actions.ts` `transferFunds`. The id is checked on the server. |
| FR-XFR-02 | The server shall check the amount, the owner of the source bank, self-transfer and the plan limit **before** any money moves. | Must | Met | PR 4 (D5). |
| FR-XFR-03 | A double click or a retry shall never create a second transfer. | Must | Met | PR 4 (D4): idempotency key on the record and on the Dwolla call. |
| FR-XFR-04 | The transfer shall show its real status: pending, processed, failed or cancelled. | Must | Met | PR 4 (D3): Dwolla webhook and re-check of stale rows. Transfers from before PR 4 use the old date rule. |
| FR-XFR-05 | On failure the user shall see a clear message. | Must | Met | PR 4 (D6). |
| FR-XFR-06 | The amount shall be between $1.00 and the plan maximum ($1,000 Starter, $10,000 Professional, $50,000 Enterprise). Monthly count shall follow the plan. | Must | Met | `lib/plans.ts`. All users are on Starter today. |
| FR-XFR-07 | A scheduled job shall settle transfers that stay pending. | Should | Not met | Re-check happens only when a page loads. |

### 3.5 Mobile money wallet (ioTec Pay)

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-WAL-01 | A user shall request a collection by phone number, amount in UGX and network (MTN or Airtel). | Must | Met | `components/CollectPaymentForm.tsx`, `collectFromUser`. |
| FR-WAL-02 | Phone numbers shall be normalised to `2567XXXXXXXX` and checked as Ugandan mobile numbers. | Must | Met | `lib/iotec/phone.ts`. |
| FR-WAL-03 | The ledger row shall be written before the request. If the write fails, no request is sent. | Must | Met | PR 4 (D12). |
| FR-WAL-04 | Status shall come from ioTec (webhook or poll), never from the raw callback body. | Must | Met | `syncLedgerStatus`. |
| FR-WAL-05 | `Success`, `Failed` and `Cancelled` are final. A row in a final state shall not change. | Must | Met | PR 4 (D14), `tests/ledger-guard.test.ts`. |
| FR-WAL-06 | A timeout or network error shall mark the row `Indeterminate`, not `Failed`. | Must | Met | PR 4 (D13). |
| FR-WAL-07 | The wallet balance shall be the sum of all `Success` rows of the user. | Must | Met | `lib/wallet-ledger.ts`, server-side sum. |
| FR-WAL-08 | If the wallet cannot load, the page shall say "Unavailable", not show UGX 0. | Must | Met | PR 4 (D25). |
| FR-WAL-09 | The form shall show live status and shall not stay stuck after 60 seconds. | Must | Met | PR 4 (D17, D18): "Check again" button, polling stops on leave. |
| FR-WAL-10 | Amounts shall be whole shillings from 500 to 5,000,000 UGX. | Must | Met | `lib/actions/iotec.actions.ts`. |
| FR-WAL-11 | The webhook shall refuse calls when its secret is missing or wrong, and shall return 503 on its own errors so ioTec retries. | Must | Partial | 503 on errors: met (D11). Missing secret: calls are accepted (D16). |
| FR-WAL-12 | The status poll shall only return rows that belong to the signed-in user. | Must | Not met | D15. |
| FR-WAL-13 | A scheduled job shall settle rows that stay in flight. | Should | Not met | Re-check happens only when the wallet loads. |

### 3.6 AI assistant (AgentStudio)

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-AI-01 | A signed-in user shall chat with an assistant about their wallet, collections and linked accounts. | Should | Met | `app/(root)/assistant`, `components/AssistantChat.tsx`. |
| FR-AI-02 | The assistant shall use read-only tools. A state-changing action shall need the user's confirmation and an audit entry. | Must | Met | Three read-only tools. Confirm cards exist. |
| FR-AI-03 | Tool calls shall carry an HMAC signature over the raw body, with a 5-minute replay window. | Must | Met | `lib/agentstudio/security.ts`. |
| FR-AI-04 | The user identity shall come from the session. A conversation shall belong to one user. | Must | Met | `lib/actions/assistant.actions.ts`. |
| FR-AI-05 | Tool answers shall be minimal and masked. SSN and access tokens shall never be sent. | Must | Met | Phone numbers are truncated. |
| FR-AI-06 | The page shall say that the user is talking to an AI. | Must | Met | |
| FR-AI-07 | Text a user types shall not be able to make the assistant reach another user's data. | Must | Met | Tools read the user from the signed request, not from the prompt. |
| FR-AI-08 | Assistant spend shall have a cap per user and in total. | Should | Not met | Proposed. |

### 3.7 Plans and billing

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-BILL-01 | The billing page shall show the plans and the user's usage. | Must | Partial | Plans shown. "Transfers this month" is a fixed 0. |
| FR-BILL-02 | Plan limits shall be enforced on the server. | Must | Met | PR 4 (D20). |
| FR-BILL-03 | A user shall upgrade, downgrade and cancel a plan and pay for it without help. | Must | Not met | Buttons say "Coming soon". No payment provider. |
| FR-BILL-04 | Payment shall work by card and by mobile money. | Should | Not met | Proposed. |
| FR-BILL-05 | A failed renewal shall retry and email the user before the plan drops. | Should | Not met | Proposed. |

### 3.8 Settings and personal data

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-SELF-01 | A user shall edit their name and address. | Must | Met | `updateUserProfile`. |
| FR-SELF-02 | A user shall download all their data as JSON. | Must | Met | `exportUserData`. |
| FR-SELF-03 | A user shall delete their account. The page shall say exactly what is deleted and what is kept. | Must | Met | PR 4 (D21, D22). |
| FR-SELF-04 | A user shall choose which emails and notifications they get. | Should | Not met | No notifications exist yet. |
| FR-SELF-05 | A user shall contact support from inside the app. | Must | Not met | Proposed. |

### 3.9 Teams and enterprise

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-ENT-01 | A business shall have an organisation with members in roles (owner, admin, member, viewer). | Should | Not met | `lib/rbac.ts` defines roles. Nothing uses it. |
| FR-ENT-02 | An admin shall see the audit log of member actions. | Should | Not met | Entries are written. No screen. |
| FR-ENT-03 | Enterprise customers shall sign in with SAML or OIDC, and IT shall remove users through SCIM. | Could | Not met | |
| FR-ENT-04 | Enterprise customers shall get API keys and outgoing webhooks. | Could | Not met | Promised in the Enterprise plan text. |

---

## 4. Non-functional requirements

### 4.1 Security

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-SEC-01 | Every response shall carry CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy and Permissions-Policy. | Met | `middleware.ts`. |
| NFR-SEC-02 | Every server action and API route shall check its input on the server. | Met | Zod schemas in each action. |
| NFR-SEC-03 | Every server action that reads or moves money shall check the session and the owner. | Met | PR 4 (D2). |
| NFR-SEC-04 | Browsers shall have no direct database access. | Met | `firestore.rules` denies all. |
| NFR-SEC-05 | Shareable ids shall be HMAC-signed and checked in constant time. Production shall refuse the default key. | Met | `lib/utils.ts`. |
| NFR-SEC-06 | Secrets shall live only in Secret Manager or local `.env`, never in git. | Partial | Not tracked now. Old keys are still in history and need rotation. |
| NFR-SEC-07 | SSN and date of birth shall not be stored in plain text. | Not met | Stored in the `users` document. |
| NFR-SEC-08 | API routes and server actions shall be rate-limited (target: 100 requests a minute per user, 5 sign-in attempts in 15 minutes). | Not met | |
| NFR-SEC-09 | Production dependencies shall have no known critical or high advisories. | Not met | 3 critical, 8 high on 2026-12-27. Needs Next.js 15+. |
| NFR-SEC-10 | Every webhook shall check a signature or secret and fail closed. | Partial | Dwolla: met. ioTec: open when the secret is unset. |

### 4.2 Reliability

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-REL-01 | A provider outage shall show a clear message, not a crash or a wrong number. | Met | Error boundaries, "Unavailable" wallet state, errors returned from actions. |
| NFR-REL-02 | Calls to providers shall retry with backoff. Jobs that fail every retry shall go to a dead-letter list. | Not met | |
| NFR-REL-03 | Firestore shall have nightly backups and point-in-time recovery. A restore shall be tested once. | Not checked | Console setting. |
| NFR-REL-04 | There shall be separate staging and production environments. | Not met | |
| NFR-REL-05 | A deploy shall be rolled back in one step. | Partial | App Hosting can roll back. No runbook. |

### 4.3 Performance

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-PERF-01 | Each page shall load in under 3 seconds on a mid-range Android phone on a 3G connection. | Not checked | No measurements. |
| NFR-PERF-02 | Plaid sync shall read at most 10 pages per request. | Met | PR 4. |

### 4.4 Accessibility

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-A11Y-01 | The app shall meet WCAG 2.1 AA. | Partial | Skip link, ARIA labels and live regions exist. Accent colour fails contrast on `main`. PR 3 fixes it. No full audit. |
| NFR-A11Y-02 | Every control shall work with a keyboard. | Partial | Not audited. |
| NFR-A11Y-03 | Colour shall not be the only signal. | Met | Signed amounts and status text. |

### 4.5 Money

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-MON-01 | Amounts shall be stored as integers in minor units (cents; whole shillings for UGX). | Partial | Wallet: whole shillings. Transfers: decimal strings. |
| NFR-MON-02 | Every figure shall show its currency. Totals shall not add different currencies. | Met | USD for banks, UGX for the wallet, shown apart. |

### 4.6 Observability

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-OBS-01 | Errors shall go to Sentry, grouped by cause. | Partial | Wired. Not checked whether the production DSN is set. |
| NFR-OBS-02 | Sensitive actions shall write an audit entry with user, action, time and result. | Met | `lib/audit.ts`. |
| NFR-OBS-03 | An outside check shall test uptime and alert a person. | Not met | |
| NFR-OBS-04 | Cloud spend shall have a budget alert. | Not met | |

### 4.7 Compliance

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-COMP-01 | A privacy policy and terms shall be shown at sign-up and in the footer. | Not met | |
| NFR-COMP-02 | Data export and deletion shall be self-serve. | Met | See FR-SELF-02 and 03. |
| NFR-COMP-03 | Retention periods shall be written and enforced by code. | Not met | |
| NFR-COMP-04 | The operator shall meet Uganda's payment and data protection laws (National Payment Systems Act 2020; Data Protection and Privacy Act 2019). | Not checked | Needs legal advice. |

### 4.8 Delivery

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-DEL-01 | CI shall run tests, type check, lint and build on every pull request. | Not met | No workflow. |
| NFR-DEL-02 | Money paths shall have automated tests. | Partial | 50 unit tests. No end-to-end tests. |

---

## 5. Data model (Firestore)

All collections are read and written by the server only.

| Collection | One document is | Key fields |
|---|---|---|
| `users` | A user profile, id = Firebase uid | `firstName`, `lastName`, `email`, address fields, `dateOfBirth`, `ssn` (see NFR-SEC-07), `dwollaCustomerId`, `dwollaCustomerUrl`, `planTier` |
| `banks` | A linked bank account | `userId`, `bankId`, `accountId`, `accessToken`, `fundingSourceUrl`, `shareableId` |
| `transactions` | A transfer between users | `senderId`, `receiverId`, `senderBankId`, `receiverBankId`, `amount`, `status`, `idempotencyKey`, `transferUrl`, `createdAt` |
| `walletTransactions` | A mobile money collection | `userId`, `iotecTransactionId`, `amount`, `currency`, `phone`, `channel`, `status`, `note`, `createdAt` |
| `auditLogs` | One audit event | `userId`, `action`, `metadata`, `createdAt` |

Indexes are in `firestore.indexes.json`.

## 6. State machines

### 6.1 Transfer (`transactions.status`)

```
pending ──► processed
   │
   ├──────► failed
   └──────► cancelled
```

Set by the Dwolla webhook, or by a re-check when the page loads. A record is written as `pending` before money moves.

### 6.2 Collection (`walletTransactions.status`)

```
Pending ─► Sent ─► Processing ─► Success   (final)
   │                    │      ─► Failed    (final)
   │                    │      ─► Cancelled (final)
   └──► Indeterminate (timeout or network error; re-checked later)
```

Final states never change. Only `Success` counts toward the balance.

### 6.3 Plan tier (`users.planTier`)

```
free ─► pro ─► enterprise   (not reachable yet: FR-BILL-03)
```

## 7. External interfaces

| System | Purpose | Direction | Notes |
|---|---|---|---|
| Firebase Auth | Sign-in, session cookies | Both | |
| Firestore | Data | Server only | |
| Plaid | Bank link, balances, transactions | Out | Sandbox, US and Canada |
| Dwolla | ACH transfers | Out, plus webhook in at `/api/dwolla/webhook` | Signed webhook |
| ioTec Pay | Mobile money collections | Out, plus webhook in at `/api/iotec/webhook` | Secret in query string |
| AgentStudio | AI assistant | Out, plus signed tool calls in at `/api/agentstudio/tools/[tool]` | Read-only tools |
| Sentry | Error tracking | Out | Optional |

### Screens

| Route | Screen |
|---|---|
| `/sign-in`, `/sign-up` | Sign in, sign up |
| `/` | Home: total balance, bank cards, recent transactions |
| `/my-banks` | Linked banks |
| `/transaction-history` | History for one bank |
| `/payment-transfer` | Send a transfer |
| `/wallet` | Mobile money wallet and collect form |
| `/assistant` | AI assistant chat |
| `/billing` | Plans and usage |
| `/settings` | Profile, data and privacy, delete account |

## 8. Use cases

### UC-01: Collect a payment at the front desk

**Actor:** Cashier at a small business in Uganda.
**Flow:** The cashier opens Wallet, types the customer's phone number, the amount in UGX and the network. The customer gets a prompt and approves it. The form shows "waiting for approval", then "paid". The wallet balance goes up.
**Exceptions:** The customer does not approve within 60 seconds: the form shows "Check again". The network times out: the row is `Indeterminate` and is checked again later.
**Status:** Supported on `main`.

### UC-02: See all balances in one place

**Actor:** Business owner.
**Flow:** The owner signs in. Home shows the total of all linked banks and each bank's share. The owner opens one bank to read its history.
**Status:** Supported on `main` for US and Canadian banks through Plaid.

### UC-03: Pay a supplier who also uses Horizon

**Actor:** Business owner.
**Flow:** The owner gets the supplier's shareable account id, opens Transfer, picks a source bank, types the amount and a note, and sends. The transfer shows `pending`, then `processed`.
**Status:** Supported on `main` in Dwolla sandbox. US only.

### UC-04: Ask the assistant

**Actor:** Business owner.
**Flow:** The owner asks "How much did we collect this week?" The assistant reads the wallet and answers.
**Status:** Supported on `main` when AgentStudio keys are set.

### UC-05: Leave the platform

**Actor:** Any user.
**Flow:** The user downloads their data as JSON, then deletes the account. The page lists what is deleted and what is kept.
**Status:** Supported on `main`.

### UC-06: Recover a forgotten password

**Actor:** Any user.
**Flow:** The user clicks "Forgot password", gets an email, sets a new password and signs in.
**Status:** Not supported (FR-AUTH-03).

### UC-07: Upgrade to a paid plan

**Actor:** Business owner who hits the free limit.
**Flow:** The owner opens Billing, picks Professional, pays by card or mobile money, and the new limits apply at once.
**Status:** Not supported (FR-BILL-03).

### UC-08: Add a team member

**Actor:** Business owner.
**Flow:** The owner invites a cashier with the "member" role. The cashier can collect payments but cannot send transfers.
**Status:** Not supported (FR-ENT-01).

## 9. Architecture

```
 Browser
   │  HTTPS (CSP, HSTS)
   ▼
 Next.js on Firebase App Hosting
   ├─ middleware.ts ........ session gate, security headers
   ├─ Server components .... pages read data on the server
   ├─ Server actions ....... Zod checks, session + owner checks, audit log
   └─ API routes ........... /api/dwolla/webhook, /api/iotec/webhook,
                             /api/agentstudio/tools/[tool]
   │
   ├──► Firebase Auth   (sign-in, session cookies)
   ├──► Firestore       (users, banks, transactions, walletTransactions, auditLogs)
   ├──► Plaid           (bank data)
   ├──► Dwolla          (ACH)            ◄── signed webhook
   ├──► ioTec Pay       (mobile money)   ◄── webhook
   ├──► AgentStudio     (assistant)      ◄── signed tool calls
   └──► Sentry          (errors)
```

## 10. Revision history

| Version | Date | Changes |
|---|---|---|
| 1.0 | 2024-01-01 | First MVP from the tutorial. |
| 2.0 | 2026-06-26 | Full rewrite after a design review. Added security, self-service, plans, accessibility, i18n, enterprise and compliance goals. |
| 2.1 | 2026-07-10 | Reliability and security fixes. |
| 2.2 | 2026-07-10 | ioTec Pay mobile money wallet. |
| 2.3 | 2026-10-11 | AgentStudio AI assistant. |
| 3.0 | 2026-12-27 | Rewritten against the code. Every requirement now has a status. Removed claims of features that do not exist (password reset, rate limits, upgrade flow, search and CSV, notifications, organisations, i18n, analytics). Updated for Firebase (Appwrite is gone) and for the PR 4 fixes. Added data model, state machines, screens and new requirements for verification, MFA, support, billing, settlement jobs and compliance. |
