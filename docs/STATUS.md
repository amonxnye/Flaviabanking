# Platform status

Checked on 2026-12-28 against `main` at commit `c0b1d29` (after PR 2 merged).
Related documents: [SRS](../SRS.md) (requirements) and [IMPROVEMENTS.md](IMPROVEMENTS.md) (what to fix next, in order).

## Summary

- **What it is.** Horizon is a web app for individuals and small businesses. A user records the accounts they hold at any bank or institution (also for clients), sees the totals in one place, records transfers between their own accounts, collects MTN and Airtel mobile money into a UGX wallet, and asks an AI assistant about it. **The app does not move bank money.** Only the mobile money wallet takes real payments.
- **How far.** The features work in code, and the server logic has tests. The live site is up. It is a working early product, **not ready for real customers' money or personal data yet.**
- **Launch readiness on `main`.** 10 of 21 "before real money" (P0) items are done. Across all 65 launch items: 13 done, 14 partial, 32 missing, 6 need a check outside the repo. PR 6 would close 5 more, including one P0 (password reset). See [IMPROVEMENTS.md](IMPROVEMENTS.md).
- **Biggest risks today.** Old provider keys are still in git history and need rotation. Profiles made before PR 2 still hold SSN and date of birth in plain text. There is no rate limiting, no CI, no privacy policy, and no way to pay for a plan.

## Health checks on `main`

| Check | Command | Result on 2026-12-28 |
|---|---|---|
| Unit tests | `npm test` | 44 of 44 pass (8 files) |
| Type check | `npx tsc --noEmit` | 0 errors |
| Lint | `npm run lint` | 0 warnings, 0 errors |
| Dependencies | `npm audit --omit=dev` | 18 advisories: 3 critical, 8 high, 7 moderate. The fix needs Next.js 15 or later. |
| Build | `npm run build` | Not run here. It needs the Firebase environment. PR 6 reports that it passes. |
| CI | none | No CI workflow exists. Checks run by hand only. |
| Live site | App Hosting URL in `apphosting.yaml` | `/sign-in` returns 200. `/` redirects to sign-in. The live page has the Google button and the old design, so it runs `main` without PR 6. |

## What is on `main`

| Area | State | What works | What does not work yet |
|---|---|---|---|
| Sign-up and sign-in | Works | Email and password, or Google. Sign-up asks for first and last name, an optional business name, email and password. Server session cookie (5 days). Logout ends the session, also for copied cookies. | No password reset (in PR 6). No email verification. No MFA. Google needs the live domain in Firebase "Authorized domains". |
| Accounts | Works | Add, edit and remove accounts at any institution: name, optional holder (for a client's account), institution, type, last 4 digits, currency, balance. Every action checks the session and the owner. Starter plan allows 2 accounts. | Balances are typed in by hand. No bank feed. Balances are stored as decimal numbers, not whole minor units. |
| Home | Works | Total of the accounts that share the first account's currency, account cards, recent transfers. | Other currencies are left out of the total, with no note. Old design until PR 6 merges. |
| Record a transfer | Works | Moves a balance between two of the user's own accounts in one database transaction. Checks owner, same currency and enough balance. Idempotency key stops double records. Monthly count follows the plan. | It is a record only. No money moves at a bank. |
| Transaction history | Works | Transfer ledger per account, 10 rows a page. | Rows show `$` even for UGX accounts (fixed in PR 6). No search, filters or CSV. |
| Mobile money wallet (ioTec) | Works, not checked live | Collect from an MTN or Airtel number in UGX. Ledger row first. Final states never change. Webhook returns 503 on errors so ioTec retries. A load error shows "Unavailable". | ioTec secrets are commented out in `apphosting.yaml`, so the live wallet is likely off. All users share one ioTec wallet. No payouts. Webhook accepts calls when its secret is unset (D16). Status poll has no owner check (D15). |
| AI assistant (AgentStudio) | Works, not checked live | Chat page. Three read-only tools (wallet balance, recent collections, accounts with holder). Signed tool calls with a 5-minute replay window. | Its API key and tool secrets are commented out in `apphosting.yaml`. |
| Billing and plans | Partial | Starter, Professional and Enterprise shown. Starter allows 2 accounts and 5 transfers a month. | Nobody can pay or upgrade ("Coming soon"). "Transfers this month" shows 0 (real count in PR 6). The card shows a $1,000 per-transfer cap that is not enforced (removed in PR 6). |
| Settings | Works | Edit name, business name and optional address. Download all data as JSON. Delete the account: profile, accounts, transfers, wallet history, then the login. Audit logs are kept. | No notification settings. No "sign out of all devices". |
| Security | Mostly done | CSP (with Google sign-in hosts), HSTS and other headers. Browsers cannot read Firestore. Server checks session and owner everywhere. `.env` is not tracked. | Keys in git history not rotated. Old profiles still hold SSN. No rate limits. Next.js advisories. A public test route, `/api/sentry-example-api`, throws on purpose. |
| Observability | Partial | Sentry is wired from the environment. Audit log entries for sensitive actions. | Not checked whether Sentry is on in production. No uptime checks or alerts. |
| Teams and roles | Not started | `lib/rbac.ts` defines roles. | Nothing uses it. |
| Languages | Not started | `lib/i18n.ts` has locale helpers. | Nothing uses it. English only. |

## Work in open pull requests (not on `main`)

| PR | State | What it adds | What it needs |
|---|---|---|---|
| [PR 6](https://github.com/amonxnye/Flaviabanking/pull/6) Redesign and self-serve journey | Draft, based on `main`, no conflicts | The redesign from PR 3, moved to manual accounts. A "Get started" checklist on Home (add an account, try a UGX 500 mobile money payment, record a first transfer). Forgot password. Empty states that point to Accounts. Billing in the menu with the real transfer count. Amounts in each account's own currency (`UGX 2,500,000`, `$12.00`). Removes the unenforced USD caps from the plan cards. 48 tests. | Review and merge. Owner decisions on plan prices, on deleting old SSN data, and on the shared ioTec wallet. |
| [PR 3](https://github.com/amonxnye/Flaviabanking/pull/3) Redesign for Plaid and Dwolla | Draft, has conflicts | Replaced by PR 6. | Close it once PR 6 merges. |

## How we got here

| When | What happened |
|---|---|
| April 2024 | Built from a public "Horizon" banking tutorial: Next.js, Appwrite, Plaid, Dwolla. |
| June to July 2026 | Software review and the first SRS. Bug fixes, security headers, settings, billing page. ioTec mobile money wallet added. |
| October 2026 | Type and lint errors fixed. AgentStudio assistant added. Moved from Appwrite to Firebase Auth and Firestore. App Hosting config added. Merged as PR 1. |
| 31 October 2026 | Redesign direction approved (PR 3). |
| 15 to 16 November 2026 | Health check found 30 defects in 12 state machines. PR 4 fixed every defect that scored 5 or more and added the first tests. |
| 27 to 28 December 2026 | PR 2 merged: Plaid and Dwolla removed, manual accounts and Google sign-in added, SSN no longer asked. PR 6 opened with the redesign and the self-serve journey. This status report, SRS v3.0 and the improvements list. |

## Known gaps from the old SRS

The previous SRS (v2.3) marked features as done that the code does not have. Version 3.0 corrects this. Marked done but missing on `main`:

- Password reset (in PR 6)
- Rate limiting on sign-in and on the API
- Upgrade and downgrade flow
- Transaction search, filters and CSV export
- Notification preferences
- Organisations and role checks (the role table exists, but nothing uses it)
- Translations and right-to-left layout (the helpers exist, but nothing uses them)
- Spending analytics and reports (the right rail shows top categories only)
