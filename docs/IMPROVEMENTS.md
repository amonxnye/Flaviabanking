# Improvements and launch readiness

Checked on 2026-12-28 against `main` at commit `c0b1d29` (after PR 2 merged).
This list compares the code on `main` with a production launch checklist for a money app.
For the current state of each feature, read [STATUS.md](STATUS.md). For requirements, read [../SRS.md](../SRS.md).

## How to read this list

**Status** is for `main` only. Work that exists only in [PR 6](https://github.com/amonxnye/Flaviabanking/pull/6) is named in the "Next step" column as "In PR 6".

- **Done**: the code on `main` does it. The evidence column shows where.
- **Partial**: some of it exists. The next step says what is missing.
- **Missing**: nothing on `main` does it.
- **Not checked**: it depends on settings outside the repo (Firebase console, Google Cloud, provider dashboards, the law). Verify it there.

**Priority**

- **P0**: do this before real customers use the app with real money or real personal data.
- **P1**: do this before a paid, self-serve launch.
- **P2**: do this before you sell to enterprise customers.

## 0. Decisions waiting on the owner

The money model is decided: PR 2 removed Plaid and Dwolla. Accounts and transfers are records that the user types in. Only the mobile money wallet takes real payments. These choices are still open:

| Decision | Why it matters |
|---|---|
| Plan prices and currency | Plans are priced in USD ($14.99, $49.99). Most target users pay in UGX. Needed before P1 (payments). |
| Delete SSN and date of birth from profiles made before PR 2 | They are still stored in plain text (S3). Deleting data cannot be undone, so it needs a go-ahead. |
| One shared ioTec wallet, or one wallet per business | Today every user's collections settle into the one ioTec wallet of the platform. Horizon then holds money for other businesses, and has no payout (M6, L4). |
| Close PR 3 | PR 6 carries all of its changes. |

## 1. Security and secrets

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| S1 | Rotate every key that was ever committed | Missing | Plaid, Dwolla and Appwrite keys are in git history (`44179d0`, `c72fb78`, `a43ef9c`, `142f086`). The app no longer uses them, but they may still be live. | Revoke or rotate them at each provider. | P0 |
| S2 | No secrets in code or in the repo | Done | `.env` is untracked. `apphosting.yaml` reads secrets from Secret Manager. | Add a secret scanner to CI (see R1). | P0 |
| S3 | No SSN or date of birth stored in plain text | Partial | Sign-up no longer asks for them (PR 2). Profiles made before PR 2 still hold `ssn` and `dateOfBirth` in Firestore `users`. | Remove the two fields from every old profile (see section 0). | P0 |
| S4 | Session and owner check on every account, transfer and wallet action | Done | `lib/actions/account.actions.ts`, `lib/actions/transfer.actions.ts` and `lib/accounts.ts` take the user from the session and check `userId` | Keep the tests in `tests/` green. | P0 |
| S5 | Database rules let users see only their own data | Done | `firestore.rules` denies all browser access. Only the server reads and writes. | Not checked that the rules are deployed. | P0 |
| S6 | Security headers and CSP on every response | Done | `middleware.ts` sets CSP (with Google sign-in hosts), HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy | None. | P0 |
| S7 | Rate limits on sign-in, sign-up, password reset, transfers, collections and the assistant | Missing | No rate limit code. Firebase Auth has its own limits on password sign-in only. | Add a per-user and per-IP limit to the server actions and API routes. | P0 |
| S8 | No known critical advisories in dependencies | Missing | `npm audit --omit=dev`: 18 advisories (3 critical, 8 high, 7 moderate). Next.js 14.2.35 is the last 14.x release. | Upgrade to Next.js 15 or later, then run the tests. | P0 |
| S9 | Webhook secrets required, and owner check on the wallet status poll | Missing | D16: the ioTec webhook accepts calls when `IOTEC_WEBHOOK_SECRET` is unset. D15: `checkCollectionStatus` has no owner check. | Fail closed when the secret is unset. Check `userId` on the ledger row. | P1 |
| S10 | Password reset | Missing | No reset flow on `main` | In PR 6 (Firebase `sendPasswordResetEmail`; links expire and work once). | P0 |
| S11 | Email verification | Missing | No `sendEmailVerification` call | Send a verification email at sign-up. Block wallet collections until verified. | P1 |
| S12 | Multi-factor sign-in, with a recovery path | Missing | No MFA code | Turn on Firebase Identity Platform MFA (TOTP). Add recovery codes or a support path. | P1 |
| S13 | Session timeout and "sign out everywhere" | Partial | Session cookie lasts 5 days (`lib/session.ts`). Logout revokes refresh tokens. No idle timeout. No button for all devices. | Add an idle timeout and a "Sign out of all devices" button. | P1 |
| S14 | Audit trail of sensitive actions | Partial | `lib/audit.ts` writes sign-up, sign-in, account and transfer events. No screen shows them. Reads are not logged. | Add an audit log view. Log who viewed sensitive records. | P2 |
| S15 | Vulnerability disclosure process | Missing | No `SECURITY.md` | Add `SECURITY.md` with a contact address and response time. | P1 |
| S16 | Penetration test and security questionnaire answers | Missing | None | Do this before the first enterprise sale. | P2 |

## 2. Money correctness

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| M1 | A retried or double-clicked transfer is recorded once | Done | The ledger entry id is the idempotency key, inside one Firestore transaction (`lib/actions/transfer.actions.ts`) | None. | P0 |
| M2 | Both balances and the ledger entry change together or not at all | Done | `db.runTransaction` in `transferFunds` | None. | P0 |
| M3 | Wallet rows never move out of a final state | Done | `lib/actions/iotec.actions.ts`, `tests/ledger-guard.test.ts` | None. | P0 |
| M4 | A scheduled job settles collections that stay in flight | Partial | Stale rows are checked again only when a user opens the wallet | Add a scheduled job (Cloud Scheduler) that re-checks them. Send repeated failures to a dead-letter list. | P1 |
| M5 | Store money as whole minor units, not decimals | Missing | Account balances are decimal numbers rounded to 2 places. Transfer amounts are decimal strings, for example `"25.50"`. | Store integers in each currency's minor unit (cents for USD, whole shillings for UGX). Convert only for display. | P1 |
| M6 | Each business's collections are kept apart and can be paid out | Missing | All collections settle into one platform ioTec wallet. The per-user balance is a ledger view. No payout. | Decide in section 0. Then add per-business wallets or a payout flow. | P0 |
| M7 | Currency shown right everywhere, and totals never mix currencies | Partial | Totals use only accounts in the first account's currency, with no note about the rest. History rows show `$` for UGX accounts. | Show a total per currency. The `$` bug is fixed in PR 6. | P1 |

## 3. Reliability and operations

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| R1 | CI runs tests, type check, lint and build on every pull request | Missing | No `.github/` folder | Add a GitHub Actions workflow: `npm ci`, `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. | P0 |
| R2 | Automated tests | Partial | 44 unit tests on server logic, all pass. No UI tests. No end-to-end tests. | Add Playwright tests for sign-up, add account, transfer, collect, reset password, delete account. | P1 |
| R3 | The production site is live | Done | On 2026-12-28 `/sign-in` returned 200 and `/` redirected to sign-in | Set the ioTec and AgentStudio secrets in `apphosting.yaml` (now commented out) so the wallet and assistant work live. | P0 |
| R4 | Error tracking | Partial | Sentry is wired from `NEXT_PUBLIC_SENTRY_DSN`. Not checked whether it is set in production. | Set the DSN. Add an alert rule. | P1 |
| R5 | Nightly backups, a tested restore, and point-in-time recovery | Not checked | Nothing in the repo configures Firestore backups or PITR | Turn on Firestore PITR and scheduled backups. Restore to a test project once and write down the steps. | P0 |
| R6 | Separate staging and production | Missing | One App Hosting backend and one Firebase project | Make a second Firebase project for staging. | P1 |
| R7 | Rollback plan | Partial | App Hosting can roll back to an earlier rollout. No written steps. | Write a one-page runbook: how to roll back, who decides, how to tell users. | P1 |
| R8 | Uptime checks, alerts and a status page | Missing | None | Add an outside uptime check on `/sign-in` and the ioTec webhook. Add a simple status page. | P1 |
| R9 | Cost alerts and spend caps | Missing | None in the repo | Set a Google Cloud budget alert. Set spend caps on AgentStudio. | P1 |
| R10 | Error pages that do not look broken | Done | `app/not-found.tsx`, `app/error.tsx`, `app/global-error.jsx`, `components/ErrorBoundary.tsx` | Restyled in PR 6. | P1 |
| R11 | Errors do not leak stack traces to users | Done | Server actions return short messages. `error.tsx` shows a generic message. | None. | P0 |

## 4. Product and self-serve

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| P1 | A user can pay to upgrade | Missing | Upgrade buttons say "Coming soon" (`components/PricingCards.tsx`). No payment provider. No code writes `planTier`. | Add checkout (card and mobile money) and a webhook that sets `planTier`. Prices are an owner decision (section 0). | P1 |
| P2 | Plan limits are enforced and shown truthfully | Partial | Starter limits of 2 accounts and 5 transfers a month are enforced. The plan card shows a $1,000 per-transfer cap that is not enforced. Billing shows 0 transfers this month. | In PR 6 (real count, unenforced caps removed). | P1 |
| P3 | First-run journey: sign up, add accounts, first transfer, first collection | Partial | Each page works on its own. Nothing guides a new user. | In PR 6 ("Get started" checklist and empty states). | P1 |
| P4 | Transaction search, filters and CSV export | Missing | History has pages only. The Pro plan text promises "search" and "CSV". | Add filters by date, amount and account, and a CSV download. Or remove the promise. | P1 |
| P5 | Faster account setup: import a statement or a bank feed | Missing | Balances are typed by hand | Start with a CSV statement import. Look at a local bank or mobile money statement feed later. | P1 |
| P6 | Transactional email: receipts, payment received, security alerts | Missing | No email provider (Firebase sends only auth emails) | Pick a provider. Set SPF, DKIM and DMARC. Handle bounces. Let users turn off non-security email. | P1 |
| P7 | A way for users to contact support | Missing | No contact link or form | Add a support email or form in the sidebar and in Settings. | P1 |
| P8 | Product analytics to see where people drop off | Missing | None | Add privacy-friendly analytics with events for each step of the first-run journey. | P1 |
| P9 | Link previews (Open Graph image and tags) | Partial | `app/layout.tsx` sets title and description. No Open Graph image. | Add `openGraph` and `twitter` metadata and an image. | P1 |
| P10 | Teams: organisations, roles, invites | Missing | `lib/rbac.ts` defines roles, but nothing calls it | Add an organisation model, invites and role checks in each action. | P2 |
| P11 | SSO, SAML and SCIM | Missing | None | Firebase Identity Platform supports SAML and OIDC. SCIM needs its own endpoint. | P2 |
| P12 | Admin and support panel, with "view as user" and an audit trail | Missing | None | Build after P10. | P2 |
| P13 | Public API keys and outgoing webhooks for customers | Missing | Enterprise plan text promises them | Build or remove the promise. | P2 |
| P14 | Translations and right-to-left layout | Missing | `lib/i18n.ts` exists but nothing imports it | Start with English only. Add Luganda or Swahili if customers ask. | P2 |

## 5. Design, accessibility and speed

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| U1 | Approved redesign on every screen | Missing | `main` still has the old tutorial look | In PR 6 (replaces PR 3). | P1 |
| U2 | WCAG 2.1 AA | Partial | Skip link, ARIA labels and live regions exist. The old accent colour fails contrast. No full audit. | PR 6 fixes the colour. Run an axe and screen reader audit after it merges. | P1 |
| U3 | Fast on a cheap Android phone and a slow network | Not checked | No measurements | Run Lighthouse with mobile throttling on each page. Fix anything over 3 seconds. | P1 |
| U4 | Empty, loading and error states on every screen | Partial | Loading skeletons on every route. History and Transfer have no empty state for a user with no accounts. | In PR 6. | P1 |

## 6. Legal and compliance

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| L1 | Privacy policy and terms of service | Missing | No pages, no links | Write both. Make them match what the code does. Link them from sign-up and the footer. | P0 |
| L2 | Data export and account deletion | Done | `exportUserData` and `deleteUserAccount` in `lib/actions/settings.actions.ts`. Deletes profile, accounts, transfers, wallet history, then the login. Keeps audit logs. | Make sure deletion also reaches backups. | P0 |
| L3 | Written retention rules, and code that enforces them | Missing | None | Decide how long each collection is kept. Add a scheduled job that deletes old data. | P1 |
| L4 | Uganda payments licence | Not checked | The app collects mobile money for other businesses into one platform wallet (M6) | The [National Payment Systems Act, 2020](https://ulii.org/en/akn/ug/act/2020/15/eng@2020-09-04) requires a Bank of Uganda licence for payment service providers. Ask a lawyer whether collecting through ioTec is enough. | P0 |
| L5 | Uganda data protection registration | Not checked | The app stores names, emails, phone numbers and payments of Ugandan users | The [Data Protection and Privacy Act, 2019](https://ulii.org/akn/ug/act/2019/9) has a registration duty with the Personal Data Protection Office. Confirm with a lawyer and register. | P0 |
| L6 | Contracts with vendors that touch personal data | Not checked | Firebase, Sentry, ioTec, AgentStudio | Sign each data processing agreement. | P1 |

## 7. Documentation and code health

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| D1 | A README that gets a new engineer running | Done | `README.md` (updated in PR 2) | Keep it current. | P1 |
| D2 | Requirements that match the code | Done | `SRS.md` v3.0 (this PR) | Update it with each feature PR. | P1 |
| D3 | Runbooks for on-call (webhook failures, stuck payments, rollback) | Missing | None | Write after R7 and R8. | P1 |
| D4 | Architecture decisions written down | Missing | None | Start with the move from Plaid and Dwolla to manual accounts. | P1 |
| D5 | Changelog that customers can read | Missing | None | Start at the first public release. | P2 |
| D6 | Dead and test code removed | Partial | `lib/rbac.ts` and `lib/i18n.ts` are unused. `app/api/sentry-example-api` is a public route that throws on purpose. `package.json` is named `jsm_banking`. | Remove or use them. Ask the owner first. | P1 |
| D7 | Repo and accounts owned by the company | Not checked | Repo is under a personal GitHub account. Firebase project id is `silkevents-ug`. | Move to a company organisation when one exists. | P2 |

## Suggested order

1. Merge PR 6. It closes S10, P2, P3, U1 and U4, and fixes the `$` on UGX rows.
2. Decide section 0.
3. The remaining P0 items: S1, S3, S7, S8, M6, R1, R5, L1, L4, L5.
4. P1 items, starting with P1 (payments), S11 (email verification), P6 (email), R2 (end-to-end tests) and M5 (whole minor units).
5. P2 items when the first business customer with a team asks for them.
