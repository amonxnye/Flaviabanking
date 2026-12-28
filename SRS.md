# Software Requirements Specification (SRS)

## Horizon (Flaviabanking): accounts and mobile money payments for small businesses

**Version:** 3.0
**Date:** 2026-12-28
**Checked against:** `main` at commit `c0b1d29` (after PR 2 merged)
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

Horizon is a web app. An individual or a small business uses it to:

- record the accounts they hold at any bank or institution, also accounts they manage for clients;
- see the totals in one place;
- record transfers between their own accounts;
- collect MTN and Airtel mobile money payments into a UGX wallet;
- ask an AI assistant about the wallet, collections and accounts;
- manage their profile, plan, data export and account deletion.

Horizon does **not** move bank money. Accounts and transfers are records that the user keeps. Only the mobile money wallet takes real payments.

Out of scope for version 3.0: bank feeds, ACH or other bank transfers, card issuing, lending, wallet payouts, accounting, payroll, and a mobile app.

### 1.3 Status legend

| Status | Meaning |
|---|---|
| **Met** | The code on `main` does this. The source column shows where. |
| **Partial** | Some of it exists. The note says what is missing. |
| **Not met** | Nothing on `main` does this. "In PR 6" means the open [PR 6](https://github.com/amonxnye/Flaviabanking/pull/6) adds it. |
| **Not checked** | It depends on settings or law outside the repo. |

The **Priority** column uses MoSCoW: Must, Should, Could.

### 1.4 Definitions

| Term | Meaning |
|---|---|
| Account | A record of an account that the user holds at a bank or other institution. The user types in its balance. |
| Holder | The person or client that an account belongs to, if it is not the user. |
| Transfer | A record that moves a balance from one of the user's accounts to another. |
| Collection | A request for a mobile money payment. The payer approves it on their phone. |
| Ledger row | One `walletTransactions` document. It records one collection and its status. |
| Plan tier | `free` (Starter), `pro` (Professional) or `enterprise`. |
| Session cookie | An HTTP-only cookie from Firebase Auth that proves who the user is. |

### 1.5 History of the money model

Until 2026-12-27, `main` used Plaid to read bank data and Dwolla to send US ACH transfers. PR 2 removed both, because the target users are in Uganda and Plaid and Dwolla serve the US. Section 3.2 and 3.4 describe the manual model that replaced them.

---

## 2. Overall description

### 2.1 Product perspective

Horizon started in April 2024 as a public banking tutorial. Since June 2026 it has been rebuilt for a real business: security fixes, a mobile money wallet, an AI assistant, a move from Appwrite to Firebase, a health-check fix pass with tests, and the move to manual accounts.

### 2.2 Users

| User | Needs |
|---|---|
| Small business owner (primary) | See all balances at once. Collect payments from customers by mobile money. Keep a record of money moved between accounts. |
| Front desk or cashier | Request a mobile money payment from a customer and see when it is paid. |
| Bookkeeper or agent who manages clients' accounts | Record accounts with a client as holder. Export data. |
| Platform operator (Horizon staff) | Keep the service up. Answer support questions. Not served by the app yet. |

### 2.3 Operating environment

- Next.js 14.2.35 (App Router) with React 18 and TypeScript.
- Firebase Auth (email and password, Google) for sign-in. Firestore for data. Firebase App Hosting for deployment (backend `flaviafintech`, project `silkevents-ug`).
- Modern desktop and mobile browsers. No native app.

### 2.4 Constraints

- ioTec Pay collects in UGX only, from Ugandan MTN and Airtel numbers.
- All collections settle into one ioTec wallet that belongs to the platform.
- All database access goes through the server. Browsers have no Firestore access.

### 2.5 Assumptions

- The owner holds, or works through partners that hold, the licences needed to collect payments for other businesses in Uganda. Not verified.
- The ioTec sandbox behaves like production. Not verified.

---

## 3. Functional requirements

### 3.1 Sign-up, sign-in and sessions

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-AUTH-01 | A user shall sign up with first name, last name, an optional business name, email and password. No SSN, date of birth or address. | Must | Met | `components/AuthForm.tsx`, `lib/actions/user.actions.ts` `signUp` (PR 2). |
| FR-AUTH-02 | A user shall sign in with email and password. | Must | Met | `signIn` verifies the Firebase ID token on the server. |
| FR-AUTH-03 | A user shall sign up and sign in with Google. A first Google sign-in creates the profile. | Should | Met | `signInWithProvider`. Needs the live domain in Firebase "Authorized domains". |
| FR-AUTH-04 | A user shall reset a forgotten password by email. The link shall expire and work once. The reply shall not reveal whether the email has an account. | Must | Not met | In PR 6 (Firebase `sendPasswordResetEmail`). |
| FR-AUTH-05 | The session shall be an HTTP-only, secure cookie that the server verifies on each request. | Must | Met | `lib/session.ts`, 5-day cookie. |
| FR-AUTH-06 | Logout shall end the session on the server, also for copied cookies. | Must | Met | Refresh tokens revoked. `verifySessionCookie(..., true)`. |
| FR-AUTH-07 | Sign-in, sign-up and reset shall be rate-limited per IP and per account. | Must | Not met | No rate limit code. |
| FR-AUTH-08 | Passwords shall have at least 8 characters, 1 capital letter, 1 number and 1 symbol. | Must | Met | Zod schema `authFormSchema` in `lib/utils.ts`. |
| FR-AUTH-09 | A user shall verify their email address before collecting payments. | Should | Not met | |
| FR-AUTH-10 | A user shall be able to turn on multi-factor sign-in and recover access if they lose the device. | Should | Not met | |
| FR-AUTH-11 | A user shall be able to sign out of all devices. | Should | Not met | |
| FR-AUTH-12 | If sign-up stops partway, the user shall be able to finish it or start again with the same email. | Must | Met | Safe rollback in `signUp` (PR 4). |

### 3.2 Accounts

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-ACC-01 | A user shall add an account with name, institution, type, optional subtype, optional last 4 digits, currency (3-letter code) and balance. | Must | Met | `lib/actions/account.actions.ts` `createAccount`, `components/ManageAccounts.tsx`. |
| FR-ACC-02 | A user shall mark an account as held by a client by entering a holder name. | Should | Met | `holder` field. |
| FR-ACC-03 | A user shall edit and remove their accounts. | Must | Met | `updateAccount`, `deleteAccount`. |
| FR-ACC-04 | A user shall only read and change their own accounts, also if they change the id in the URL. | Must | Met | Session user and `userId` checked in every action and loader (`lib/accounts.ts`). |
| FR-ACC-05 | The number of accounts shall follow the plan limit (Starter: 2). | Should | Met | `lib/plans.ts`. |
| FR-ACC-06 | A user shall import balances or transactions from a statement file. | Should | Not met | |

### 3.3 Home and history

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-HOME-01 | Home shall show the total balance, each account and recent transfers. | Must | Met | `app/(root)/page.tsx`. |
| FR-HOME-02 | Totals shall never add different currencies. Each currency shall have its own total, or the screen shall say which accounts are left out. | Must | Partial | Only accounts in the first account's currency are added. The rest are left out with no note. |
| FR-HOME-03 | A new user shall see a short checklist that leads to the first account, the first collection and the first transfer. | Should | Not met | In PR 6 ("Get started"). |
| FR-TXN-01 | A user shall see paged history for each account. | Must | Met | `transaction-history/page.tsx`, 10 rows a page. |
| FR-TXN-02 | Every amount shall show the account's own currency and its minor units. | Must | Partial | History rows show `$` for UGX accounts. In PR 6. |
| FR-TXN-03 | Debit and credit shall be shown by sign or text, not by colour only. | Must | Met | Signed amounts. |
| FR-TXN-04 | A user shall search and filter by date, amount and account. | Should | Not met | |
| FR-TXN-05 | A user shall download history as CSV. | Should | Not met | Promised in the Pro plan text. |
| FR-TXN-06 | A user with no accounts shall see an empty state that points to Accounts, not a blank page. | Should | Not met | In PR 6. |

### 3.4 Transfers between own accounts

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-XFR-01 | A user shall record a transfer from one of their accounts to another, with an amount and a note. | Must | Met | `lib/actions/transfer.actions.ts` `transferFunds`. |
| FR-XFR-02 | Both accounts shall belong to the user and use the same currency. The source shall have enough balance. | Must | Met | Checked inside the transaction. |
| FR-XFR-03 | Both balances and the ledger entry shall change together or not at all. | Must | Met | `db.runTransaction`. |
| FR-XFR-04 | A double click or a retry shall never record a second transfer. | Must | Met | Ledger id = idempotency key. |
| FR-XFR-05 | The monthly number of transfers shall follow the plan (Starter: 5). | Should | Met | `checkMonthlyLimit`. |
| FR-XFR-06 | On failure the user shall see a clear message, and no balance shall change. | Must | Met | Errors returned, not thrown. |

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
| FR-WAL-09 | The form shall show live status and shall not stay stuck after 60 seconds. | Must | Met | PR 4 (D17, D18). |
| FR-WAL-10 | Amounts shall be whole shillings from 500 to 5,000,000 UGX. | Must | Met | `lib/actions/iotec.actions.ts`. |
| FR-WAL-11 | The webhook shall refuse calls when its secret is missing or wrong, and shall return 503 on its own errors so ioTec retries. | Must | Partial | 503 on errors: met. Missing secret: calls are accepted (D16). |
| FR-WAL-12 | The status poll shall only return rows that belong to the signed-in user. | Must | Not met | D15. |
| FR-WAL-13 | A scheduled job shall settle rows that stay in flight. | Should | Not met | Re-check happens only when the wallet loads. |
| FR-WAL-14 | Each business's collected money shall be kept apart and paid out to the business. | Must | Not met | All collections settle into one platform wallet. No payout. Owner decision. |

### 3.6 AI assistant (AgentStudio)

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-AI-01 | A signed-in user shall chat with an assistant about their wallet, collections and accounts. | Should | Met | `app/(root)/assistant`, `components/AssistantChat.tsx`. |
| FR-AI-02 | The assistant shall use read-only tools. A state-changing action shall need the user's confirmation and an audit entry. | Must | Met | Three read-only tools. |
| FR-AI-03 | Tool calls shall carry an HMAC signature over the raw body, with a 5-minute replay window. | Must | Met | `lib/agentstudio/security.ts`. |
| FR-AI-04 | The user identity shall come from the session. A conversation shall belong to one user. | Must | Met | `lib/actions/assistant.actions.ts`. |
| FR-AI-05 | Tool answers shall be minimal and masked. | Must | Met | Payer phone numbers are truncated. |
| FR-AI-06 | The page shall say that the user is talking to an AI. | Must | Met | `AssistantChat.tsx`. |
| FR-AI-07 | Text a user types shall not be able to make the assistant reach another user's data. | Must | Met | Tools read the user from the signed request, not from the prompt. |
| FR-AI-08 | Assistant spend shall have a cap per user and in total. | Should | Not met | |

### 3.7 Plans and billing

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-BILL-01 | The billing page shall show the plans and the user's real usage. | Must | Partial | "Transfers this month" shows 0. The card shows a $1,000 per-transfer cap that is not enforced. Both fixed in PR 6. |
| FR-BILL-02 | Plan limits shall be enforced on the server. | Must | Met | Accounts and monthly transfers. |
| FR-BILL-03 | A user shall upgrade, downgrade and cancel a plan and pay for it without help. | Must | Not met | Buttons say "Coming soon". No payment provider. |
| FR-BILL-04 | Payment shall work by card and by mobile money. | Should | Not met | |
| FR-BILL-05 | A failed renewal shall retry and email the user before the plan drops. | Should | Not met | |

### 3.8 Settings and personal data

| ID | Requirement | Priority | Status | Source or note |
|---|---|---|---|---|
| FR-SELF-01 | A user shall edit their name, business name and optional address. | Must | Met | `updateUserProfile`. |
| FR-SELF-02 | A user shall download all their data as JSON. | Must | Met | `exportUserData`. |
| FR-SELF-03 | A user shall delete their account. The page shall say exactly what is deleted and what is kept. | Must | Met | Deletes profile, accounts, transfers, wallet history, then the login. Keeps audit logs. |
| FR-SELF-04 | A user shall choose which emails and notifications they get. | Should | Not met | No notifications exist yet. |
| FR-SELF-05 | A user shall contact support from inside the app. | Must | Not met | |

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
| NFR-SEC-03 | Every server action shall check the session and the owner of what it reads or changes. | Met | |
| NFR-SEC-04 | Browsers shall have no direct database access. | Met | `firestore.rules` denies all. |
| NFR-SEC-05 | Secrets shall live only in Secret Manager or local `.env`, never in git. | Partial | Not tracked now. Old Plaid, Dwolla and Appwrite keys are in history and need rotation. |
| NFR-SEC-06 | SSN and date of birth shall not be stored. | Partial | No longer collected. Profiles made before PR 2 still hold them. |
| NFR-SEC-07 | API routes and server actions shall be rate-limited (target: 100 requests a minute per user, 5 sign-in attempts in 15 minutes). | Not met | |
| NFR-SEC-08 | Production dependencies shall have no known critical or high advisories. | Not met | 3 critical, 8 high on 2026-12-28. Needs Next.js 15+. |
| NFR-SEC-09 | Every webhook shall check a secret or signature and fail closed. | Partial | ioTec webhook is open when the secret is unset. |
| NFR-SEC-10 | No public route shall exist only for testing. | Not met | `/api/sentry-example-api` throws on purpose. |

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

### 4.4 Accessibility

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-A11Y-01 | The app shall meet WCAG 2.1 AA. | Partial | Skip link, ARIA labels and live regions exist. Accent colour fails contrast on `main` (fixed in PR 6). No full audit. |
| NFR-A11Y-02 | Every control shall work with a keyboard. | Partial | Not audited. |
| NFR-A11Y-03 | Colour shall not be the only signal. | Met | Signed amounts and status text. |

### 4.5 Money

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-MON-01 | Amounts shall be stored as integers in the currency's minor unit (cents for USD, whole shillings for UGX). | Partial | Wallet: whole shillings. Accounts and transfers: decimals rounded to 2 places. |
| NFR-MON-02 | Every figure shall show its own currency. | Partial | History shows `$` for UGX accounts (fixed in PR 6). |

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
| NFR-COMP-02 | Data export and deletion shall be self-serve. | Met | FR-SELF-02 and 03. |
| NFR-COMP-03 | Retention periods shall be written and enforced by code. | Not met | |
| NFR-COMP-04 | The operator shall meet Uganda's payment and data protection laws (National Payment Systems Act 2020; Data Protection and Privacy Act 2019). | Not checked | Needs legal advice. |

### 4.8 Delivery

| ID | Requirement | Status | Note |
|---|---|---|---|
| NFR-DEL-01 | CI shall run tests, type check, lint and build on every pull request. | Not met | No workflow. |
| NFR-DEL-02 | Money paths shall have automated tests. | Partial | 44 unit tests. No end-to-end tests. |

---

## 5. Data model (Firestore)

All collections are read and written by the server only.

| Collection | One document is | Key fields |
|---|---|---|
| `users` | A user profile, id = Firebase uid | `firstName`, `lastName`, `email`, `organization`, optional address fields, `planTier`. Profiles made before PR 2 may also hold `ssn`, `dateOfBirth`, `dwollaCustomerId`. |
| `accounts` | An account the user records | `userId`, `name`, `holder`, `institution`, `type`, `subtype`, `mask`, `currency`, `balance` |
| `transactions` | A transfer between two of the user's accounts, id = idempotency key | `senderId`, `receiverId`, `senderBankId`, `receiverBankId`, `amount`, `name`, `category`, `channel`, `createdAt` |
| `walletTransactions` | A mobile money collection | `userId`, `iotecTransactionId`, `amount`, `currency`, `phone`, `channel`, `status`, `note`, `createdAt` |
| `auditLogs` | One audit event | `userId`, `action`, `resourceType`, `resourceId`, `metadata`, `createdAt` |

Indexes are in `firestore.indexes.json`. Older `banks` documents from the Plaid model are no longer read.

## 6. State machines

### 6.1 Transfer

A transfer has no status. It is written once, inside the same transaction that changes both balances. If the transaction fails, nothing is written.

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
| Firebase Auth | Sign-in (email and password, Google), session cookies | Both | |
| Firestore | Data | Server only | |
| ioTec Pay | Mobile money collections | Out, plus webhook in at `/api/iotec/webhook` | Secret in the query string. Secrets not yet set in `apphosting.yaml`. |
| AgentStudio | AI assistant | Out, plus signed tool calls in at `/api/agentstudio/tools/[tool]` | Read-only tools. Secrets not yet set in `apphosting.yaml`. |
| Sentry | Error tracking | Out | Optional |

### Screens

| Route | Screen |
|---|---|
| `/sign-in`, `/sign-up` | Sign in, sign up (email or Google) |
| `/` | Home: total balance, account cards, recent transfers |
| `/my-banks` | Accounts: add, edit, remove |
| `/transaction-history` | History for one account |
| `/payment-transfer` | Record a transfer |
| `/wallet` | Mobile money wallet and collect form |
| `/assistant` | AI assistant chat |
| `/billing` | Plans and usage |
| `/settings` | Profile, data and privacy, delete account |

## 8. Use cases

### UC-01: Collect a payment at the front desk

**Actor:** Cashier at a small business in Uganda.
**Flow:** The cashier opens Wallet, types the customer's phone number, the amount in UGX and the network. The customer gets a prompt and approves it. The form shows "waiting for approval", then "paid". The wallet balance goes up.
**Exceptions:** The customer does not approve within 60 seconds: the form shows "Check again". The network times out: the row is `Indeterminate` and is checked again later.
**Status:** Supported on `main` when the ioTec secrets are set.

### UC-02: See all balances in one place

**Actor:** Business owner.
**Flow:** The owner adds the business's bank and mobile money accounts with their balances. Home shows the total and each account.
**Status:** Supported on `main`. Totals only add accounts in one currency.

### UC-03: Keep records for clients

**Actor:** Bookkeeper or agent.
**Flow:** The user adds accounts with each client's name as holder and keeps their balances up to date. The assistant can list accounts by holder.
**Status:** Supported on `main`.

### UC-04: Record moving money between accounts

**Actor:** Business owner.
**Flow:** The owner moved UGX 150,000 from the bank to the mobile money account. They open Record transfer, pick both accounts, type the amount and a note, and save. Both balances change and the transfer shows in history.
**Status:** Supported on `main`.

### UC-05: Ask the assistant

**Actor:** Business owner.
**Flow:** The owner asks "How much did we collect this week?" The assistant reads the wallet and answers.
**Status:** Supported on `main` when the AgentStudio secrets are set.

### UC-06: Leave the platform

**Actor:** Any user.
**Flow:** The user downloads their data as JSON, then deletes the account. The page lists what is deleted and what is kept.
**Status:** Supported on `main`.

### UC-07: First visit

**Actor:** A new user.
**Flow:** The user signs up with Google. Home shows "Get started": add an account, try a UGX 500 payment from their own phone, record a first transfer. Each step ticks when done.
**Status:** In PR 6.

### UC-08: Recover a forgotten password

**Actor:** Any user.
**Flow:** The user clicks "Forgot password", gets an email, sets a new password and signs in.
**Status:** In PR 6.

### UC-09: Upgrade to a paid plan

**Actor:** Business owner who hits the free limit.
**Flow:** The owner opens Billing, picks Professional, pays by card or mobile money, and the new limits apply at once.
**Status:** Not supported (FR-BILL-03).

### UC-10: Add a team member

**Actor:** Business owner.
**Flow:** The owner invites a cashier with the "member" role. The cashier can collect payments but cannot change accounts.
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
   └─ API routes ........... /api/iotec/webhook, /api/agentstudio/tools/[tool]
   │
   ├──► Firebase Auth   (email and password, Google; session cookies)
   ├──► Firestore       (users, accounts, transactions, walletTransactions, auditLogs)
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
| 3.0 | 2026-12-28 | Rewritten against the code. Every requirement now has a status. Removed claims of features that do not exist (password reset, rate limits, upgrade flow, search and CSV, notifications, organisations, i18n, analytics). Updated for Firebase, the PR 4 fixes, and the move from Plaid and Dwolla to manual accounts (PR 2). Added data model, state machines, screens, and requirements for verification, MFA, support, billing, payouts, settlement jobs and compliance. |
