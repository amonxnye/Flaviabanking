# Improvements and launch readiness

Checked on 2026-12-27 against `main` at commit `73a425f`.
This list compares the code on `main` with a production launch checklist for a money app.
For the current state of each feature, read [STATUS.md](STATUS.md). For requirements, read [../SRS.md](../SRS.md).

## How to read this list

**Status**

- **Done**: the code on `main` does it. The evidence column shows where.
- **Partial**: some of it exists. The next step says what is missing.
- **Missing**: nothing on `main` does it.

**Priority**

- **P0**: do this before any real customer uses real money or real personal data.
- **P1**: do this before a paid, self-serve launch.
- **P2**: do this before you sell to enterprise customers.

Items marked "Not checked" depend on settings outside the repo (Firebase console, Google Cloud, provider dashboards). Verify them there.

## 0. One decision blocks many items

**Pick the money model before more build work.** Two designs are in flight:

| Option | Where it is | What it means |
|---|---|---|
| A. Linked banks and real ACH | `main` | Plaid reads bank data. Dwolla moves money in the US. Needs SSN and US KYC at sign-up. US-only. |
| B. Manual accounts, no money movement | Draft [PR 2](https://github.com/amonxnye/Flaviabanking/pull/2) | Users type in their accounts and record transfers. Plaid and Dwolla are removed. No SSN. Works in any country. |

The mobile money wallet (MTN and Airtel through ioTec) stays in both options.
PR 2 is 6 commits ahead of `main` but does not include the PR 4 fixes, so it needs `main` merged in.
The target customer in the project brief is a small business that collects MTN and Airtel payments in UGX. US-only ACH does not reach that customer. Option B, or a later Ugandan bank or mobile money provider, fits that customer better. This is a product decision for the owner.

## 1. Security and secrets

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| S1 | Rotate every key that was ever committed | Missing | Plaid, Dwolla and Appwrite keys are in git history (`44179d0`, `c72fb78`, `a43ef9c`, `142f086`) | Rotate the keys at each provider. Store the new ones in Secret Manager only. | P0 |
| S2 | No secrets in code or in the repo | Done | `.env` is untracked since `0e89219`. `apphosting.yaml` reads secrets from Secret Manager. | Keep it so. Add a secret scanner to CI (see R1). | P0 |
| S3 | Do not store SSN or date of birth in plain text | Missing | `signUp` spreads all sign-up fields, including `ssn` and `dateOfBirth`, into the Firestore `users` document (`lib/actions/user.actions.ts:88-99`) | Send the SSN to Dwolla only. Store nothing, or the last 4 digits. Delete existing values. Option B removes SSN. | P0 |
| S4 | Session and ownership check on every bank, transfer and wallet action | Done | PR 4: `lib/banks.ts`, `lib/actions/transfer.actions.ts`, `getAccount` checks the session user | Keep the tests in `tests/` green. | P0 |
| S5 | Database rules let users see only their own data | Done | `firestore.rules` denies all browser access. Only the server reads and writes. | Deploy the rules: `firebase deploy --only firestore:rules`. Not checked in the console. | P0 |
| S6 | Security headers and CSP on every response | Done | `middleware.ts:13-45` sets CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy | None. | P0 |
| S7 | Rate limits on sign-in, sign-up, transfers, collections and the assistant | Missing | No rate limit code in `app`, `lib` or `middleware.ts`. Firebase Auth has its own limits on password sign-in only. | Add a per-user and per-IP limit (for example a Firestore or Redis counter) to the server actions and API routes. | P0 |
| S8 | No known critical advisories in dependencies | Missing | `npm audit --omit=dev`: 19 advisories (3 critical, 8 high, 8 moderate). Next.js is on 14.2.35, the last 14.x release. | Upgrade to Next.js 15 or later, then run the full test suite. | P0 |
| S9 | Make webhook secrets required, and check the owner on the wallet status poll | Missing | D16: `app/api/iotec/webhook/route.ts` accepts calls when `IOTEC_WEBHOOK_SECRET` is unset. D15: `checkCollectionStatus` has no owner check. | Fail closed when the secret is unset. Check `userId` on the ledger row. | P1 |
| S10 | Password reset | Missing | No `sendPasswordResetEmail` call anywhere | Add a "Forgot password" link that calls Firebase `sendPasswordResetEmail`. Firebase links expire and work once. | P0 |
| S11 | Email verification | Missing | No `sendEmailVerification` call | Send a verification email at sign-up. Block money actions until verified. | P1 |
| S12 | Multi-factor sign-in, with a recovery path | Missing | No MFA code | Turn on Firebase Identity Platform MFA (TOTP). Add recovery codes or a support path. | P1 |
| S13 | Session timeout and "sign out everywhere" | Partial | Session cookie lasts 5 days (`lib/session.ts`). Logout revokes refresh tokens, and `verifySessionCookie` checks revocation. No idle timeout. No button for all devices. | Add a shorter idle timeout and a "Sign out of all devices" button. | P1 |
| S14 | Audit trail of sensitive actions | Partial | `lib/audit.ts` writes sign-up, sign-in, transfer, bank link, deletion events. No screen shows them. Reads are not logged. | Add an audit log view. Log who viewed sensitive records. | P2 |
| S15 | Vulnerability disclosure process | Missing | No `SECURITY.md` | Add `SECURITY.md` with a contact address and response time. | P1 |
| S16 | Penetration test and security questionnaire answers | Missing | None | Do this before the first enterprise sale. | P2 |

## 2. Money correctness

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| M1 | A retried or double-clicked transfer charges once | Done | PR 4: idempotency key on the transfer record and on the Dwolla call (`lib/transfers.ts`) | None. | P0 |
| M2 | Real transfer status, not a guess | Done | PR 4: `/api/dwolla/webhook` and `lib/transfer-status.ts` | Set `DWOLLA_WEBHOOK_SECRET` and create the Dwolla subscription. Not checked. | P0 |
| M3 | Wallet rows never move out of a final state | Done | PR 4: `lib/actions/iotec.actions.ts` ledger guard, `tests/ledger-guard.test.ts` | None. | P0 |
| M4 | A background job settles stuck transfers and collections | Partial | Stale rows are checked again only when a user opens the page | Add a scheduled job (Cloud Scheduler) that re-checks pending rows. Send failures to a dead-letter list. | P1 |
| M5 | Store money as whole minor units, not decimals | Missing | Transfer amounts are decimal strings, for example `"25.50"` (`lib/actions/transfer.actions.ts:20`) | Store cents (and whole shillings for UGX) as integers. Convert only for display. | P1 |
| M6 | Currency handling | Partial | Banks show USD. The wallet shows UGX. Nothing converts between them. `lib/i18n.ts` has locale helpers that nothing imports. | Keep each total in one currency. Label the currency on every figure. | P1 |

## 3. Reliability and operations

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| R1 | CI runs tests, type check, lint and build on every pull request | Missing | No `.github/` folder | Add a GitHub Actions workflow: `npm ci`, `npm test`, `npx tsc --noEmit`, `npm run lint`, `npm run build`. | P0 |
| R2 | Automated tests | Partial | 50 unit tests on server logic (`npm test`, all pass). No UI tests. No end-to-end tests. | Add Playwright tests for sign-up, sign-in, link a bank, transfer, collect a payment, delete the account. | P1 |
| R3 | The production site is live and reachable | Not checked | The App Hosting URL in `apphosting.yaml` returned HTTP 404 for `/`, `/sign-in` and `/sign-up` on 2026-12-27 | Check the backend and the last rollout in the Firebase console. | P0 |
| R4 | Error tracking | Partial | Sentry is wired (`sentry.*.config.ts`). The DSN comes from `NEXT_PUBLIC_SENTRY_DSN`. Not checked whether it is set in production. | Set the DSN and `SENTRY_ORG` in App Hosting. Add an alert rule. | P1 |
| R5 | Nightly backups, a tested restore, and point-in-time recovery | Not checked | Nothing in the repo configures Firestore backups or PITR | Turn on Firestore PITR and scheduled backups. Restore to a test project once and write down the steps. | P0 |
| R6 | Separate staging and production | Missing | One App Hosting backend. Plaid and Dwolla are set to `sandbox` in `apphosting.yaml`. | Make a second Firebase project for staging. | P1 |
| R7 | Rollback plan | Partial | App Hosting can roll back to an earlier rollout. No written steps. | Write a one-page runbook: how to roll back, who decides, how to tell users. | P1 |
| R8 | Uptime checks, alerts and a status page | Missing | None | Add an outside uptime check on `/sign-in` and the webhooks. Add a simple status page. | P1 |
| R9 | Cost alerts and spend caps | Missing | None in the repo | Set a Google Cloud budget alert. Set spend caps on AgentStudio and any model provider. | P1 |
| R10 | Error pages that do not look broken | Done | `app/not-found.tsx`, `app/error.tsx`, `app/global-error.jsx`, `components/ErrorBoundary.tsx` | Restyled in PR 3. | P1 |
| R11 | Errors do not leak stack traces to users | Done | Server actions return short messages. `error.tsx` shows a generic message. | None. | P0 |

## 4. Product and self-serve

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| P1 | A user can pay to upgrade | Missing | Upgrade buttons say "Coming soon" (`components/PricingCards.tsx`). No payment provider. No code writes `planTier`. | Add checkout (for example Stripe for cards, ioTec or Flutterwave for mobile money) and a webhook that sets `planTier`. | P1 |
| P2 | Plan limits are enforced | Done | PR 4: free plan allows 2 banks, 5 transfers a month, $1,000 a transfer (`lib/plans.ts`) | Limits change when P1 ships. | P1 |
| P3 | First-run journey: sign up, link or add an account, first transfer or collection | Partial | Pages exist one by one. Nothing guides a new user through them. | Being built in the polish thread on top of PR 3. | P1 |
| P4 | Transaction search, filters and CSV export | Missing | History has pages only. Pro plan text promises "search" and "CSV". | Add filters by date, amount, status. Add CSV download. Or remove the promise from the plan text. | P1 |
| P5 | Transactional email: receipts, payment received, security alerts | Missing | No email provider | Pick a provider. Set SPF, DKIM and DMARC. Handle bounces. Let users turn off non-security email. | P1 |
| P6 | A way for users to contact support | Missing | No contact link or form | Add a support email or form in the sidebar and in Settings. | P1 |
| P7 | Product analytics to see where people drop off | Missing | None | Add privacy-friendly analytics with events for each step of the first-run journey. | P1 |
| P8 | Link previews (Open Graph image and tags) | Partial | `app/layout.tsx` sets title and description. No Open Graph image. | Add `openGraph` and `twitter` metadata and an image. | P1 |
| P9 | Teams: organisations, roles, invites | Missing | `lib/rbac.ts` defines roles, but nothing calls it (D30) | Add an organisation model, invites and role checks in each action. | P2 |
| P10 | SSO, SAML and SCIM | Missing | None | Firebase Identity Platform supports SAML and OIDC. SCIM needs its own endpoint. | P2 |
| P11 | Admin and support panel, with "view as user" and an audit trail | Missing | None | Build after P9. | P2 |
| P12 | Public API keys and outgoing webhooks for customers | Missing | Enterprise plan text promises them | Build or remove the promise. | P2 |
| P13 | Translations and right-to-left layout | Missing | `lib/i18n.ts` exists but nothing imports it | Start with English only. Add Luganda or Swahili if customers ask. | P2 |

## 5. Design, accessibility and speed

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| U1 | Redesign merged | Partial | Draft [PR 3](https://github.com/amonxnye/Flaviabanking/pull/3). It already has `main` merged in. | Merge after review. The polish thread builds on it. | P1 |
| U2 | Three open design questions from PR 3 | Missing | Is the transfer note optional? "Transfers this month" on Billing is a fixed `0`. The "Add bank" link in the right rail goes to `/`. | Owner to decide. | P1 |
| U3 | WCAG 2.1 AA | Partial | Skip link, ARIA labels and live regions exist. The old accent colour fails contrast. PR 3 fixes the colour. No full audit. | Run an audit with axe and a screen reader after PR 3 merges. | P1 |
| U4 | Fast on a cheap Android phone and a slow network | Not checked | No measurements | Run Lighthouse with mobile throttling on each page. Fix anything over 3 seconds. | P1 |
| U5 | Empty, loading and error states on every screen | Partial | Loading skeletons on every route. Some empty states. | Review each screen in the polish thread. | P1 |

## 6. Legal and compliance

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| L1 | Privacy policy and terms of service | Missing | No pages, no links | Write both. Make them match what the code does (see L3). Link them from sign-up and the footer. | P0 |
| L2 | Data export and account deletion | Done | `exportUserData` and `deleteUserAccount` in `lib/actions/settings.actions.ts`. The page says what is deleted and what is kept. | Make sure deletion also reaches backups and logs. | P0 |
| L3 | Written retention rules, and code that enforces them | Missing | None | Decide how long each collection is kept. Add a scheduled job that deletes old data. | P1 |
| L4 | Uganda payments licence | Not checked | The app collects mobile money for merchants through ioTec | The [National Payment Systems Act, 2020](https://ulii.org/en/akn/ug/act/2020/15/eng@2020-09-04) requires a Bank of Uganda licence for payment service providers. Ask a lawyer whether working through a licensed provider (ioTec) is enough, or whether Horizon needs its own licence. | P0 |
| L5 | Uganda data protection registration | Not checked | The app stores names, emails, phone numbers and payments of Ugandan users | The [Data Protection and Privacy Act, 2019](https://ulii.org/akn/ug/act/2019/9) has a registration duty with the Personal Data Protection Office. Confirm with a lawyer and register. | P0 |
| L6 | US rules if Option A stays | Not checked | Dwolla and Plaid | Dwolla's terms decide what KYC and disclosures Horizon must show. Confirm with Dwolla. | P0 for Option A |
| L7 | Contracts with vendors that touch personal data | Not checked | Firebase, Sentry, ioTec, AgentStudio, Plaid, Dwolla | Sign each data processing agreement. | P1 |

## 7. Documentation and code health

| # | Item | Status | Evidence on `main` | Next step | Priority |
|---|---|---|---|---|---|
| D1 | A README that gets a new engineer running | Done | `README.md`: stack, setup, Firebase, ioTec, assistant | Update it when the money model changes. | P1 |
| D2 | Requirements that match the code | Done | This PR rewrites `SRS.md` (v3.0) | Update it with each feature PR. | P1 |
| D3 | Runbooks for on-call (webhook failures, stuck payments, rollback) | Missing | None | Write after R7 and R8. | P1 |
| D4 | Architecture decisions written down | Missing | None | Start with the money model decision (section 0). | P1 |
| D5 | Changelog that customers can read | Missing | None | Start at the first public release. | P2 |
| D6 | Dead code removed | Partial | `lib/rbac.ts` and `lib/i18n.ts` are unused. `package.json` is still named `jsm_banking`. | Remove or use them. Ask the owner first. | P2 |
| D7 | Repo and accounts owned by the company | Not checked | Repo is under a personal GitHub account. Firebase project id is `silkevents-ug`. | Move to a company organisation when one exists. | P2 |

## Suggested order

1. Decide section 0 (money model).
2. All P0 items: S1, S3, S7, S8, S10, R1, R3, R5, L1, L4, L5. These are the minimum before real money.
3. Merge PR 3 and the polish work, then P1 items, starting with P1 (payments), P5 (email), R2 (end-to-end tests) and M4 (settlement job).
4. P2 items when the first business customer with a team asks for them.
