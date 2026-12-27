# Platform status

Checked on 2026-12-27 against `main` at commit `73a425f`.
Related documents: [SRS](../SRS.md) (requirements) and [IMPROVEMENTS.md](IMPROVEMENTS.md) (what to fix next, in order).

## Summary

- **What it is.** Horizon is a web app for small businesses. It shows linked bank balances in one place, sends US ACH transfers, collects MTN and Airtel mobile money into a UGX wallet, and has an AI assistant that answers questions about the account.
- **How far.** The features work in code and are tested at the server level. The app is a working prototype. It is **not ready for real money or real customers.**
- **Launch readiness.** 9 of 21 "before real money" (P0) items are done. Across all 65 launch items: 13 done, 13 partial, 31 missing, 8 need a check outside the repo. See [IMPROVEMENTS.md](IMPROVEMENTS.md).
- **Biggest open decision.** Keep real bank linking and ACH (Plaid and Dwolla, US only, on `main`), or switch to manual accounts with no money movement (draft PR 2). Many next steps depend on this choice.
- **Biggest risks today.** Old provider keys are still in git history and need rotation. SSN and date of birth are stored in plain text. There is no rate limiting, no password reset, no CI, and no privacy policy. The production URL returned 404 on 2026-12-27.

## Health checks on `main`

| Check | Command | Result on 2026-12-27 |
|---|---|---|
| Unit tests | `npm test` | 50 of 50 pass (8 files) |
| Type check | `npx tsc --noEmit` | 0 errors |
| Lint | `npm run lint` | 0 warnings, 0 errors |
| Dependencies | `npm audit --omit=dev` | 19 advisories: 3 critical, 8 high, 8 moderate. The fix needs Next.js 15 or later. |
| Build | `npm run build` | Not run today. It needs the Firebase and Sentry environment. It passed on 2026-11-15 in PR 4. |
| CI | none | No CI workflow exists. Checks run by hand only. |
| Live site | `curl` the App Hosting URL in `apphosting.yaml` | HTTP 404 on `/`, `/sign-in` and `/sign-up`. Check the Firebase console. |

## What is on `main`

| Area | State | What works | What does not work yet |
|---|---|---|---|
| Sign-up and sign-in | Works | Firebase Auth with email and password. Server session cookie (5 days). Logout ends the session, also for copied cookies. Sign-up creates a Dwolla customer, and can finish an interrupted attempt. | No password reset. No email verification. No MFA. No Google sign-in (that is in PR 2). Sign-up asks for SSN, date of birth and a US address. SSN is stored in plain text. |
| Home | Works | Total balance across linked banks, bank cards, recent transactions. | The design is still the old tutorial look until PR 3 merges. |
| Link a bank (Plaid) | Works in sandbox | Plaid Link, token exchange on the server, a Dwolla funding source per bank. Errors show with a retry. Orphan funding sources are removed. | Sandbox keys only. US and Canada only. |
| Transaction history | Works | Paged history per bank from Plaid, with the cursor fixed (no more endless loop). Real transfer status from Dwolla. | No search, no filters, no CSV export. |
| Transfers (Dwolla ACH) | Works in sandbox | One server action checks the amount, the owner, the plan limit and self-transfer before money moves. Idempotency key stops double charges. Status updates by signed webhook. | Amounts are stored as decimal strings, not whole cents. No background job settles stuck transfers. |
| Mobile money wallet (ioTec) | Works, not checked live | Collect from an MTN or Airtel number in UGX. Ledger row is written before the request. Final states cannot change. Webhook returns 503 on errors so ioTec retries. A load error shows "Unavailable", not UGX 0. | Webhook accepts calls when its secret is unset (D16). Status poll has no owner check (D15). No payouts. |
| AI assistant (AgentStudio) | Works, not checked live | Chat page. Three read-only tools (wallet balance, recent collections, linked accounts). Signed tool calls with a 5-minute replay window. Conversations are tied to their owner. | Needs AgentStudio keys. A dead conversation token needs a page reload (D29). |
| Billing and plans | Partial | Starter, Professional and Enterprise plans shown. Free-plan limits are enforced: 2 banks, 5 transfers a month, $1,000 a transfer. | Nobody can pay or upgrade. The buttons say "Coming soon". "Transfers this month" shows a fixed 0. |
| Settings | Works | Edit profile and address. Download all data as JSON. Delete the account (profile, banks, transfers sent, wallet history, Plaid items, Dwolla customer; login last). | No notification settings. No "sign out of all devices". |
| Security | Mostly done | CSP, HSTS and other headers. Browsers cannot read Firestore. Server checks session and owner on every money action. `.env` is no longer tracked. | Keys in git history not yet rotated. No rate limits. Next.js advisories. |
| Observability | Partial | Sentry is wired and reads its DSN from the environment. Audit log entries for sensitive actions. | Not checked whether Sentry is on in production. No uptime checks, alerts or status page. |
| Teams and roles | Not started | `lib/rbac.ts` defines roles. | Nothing uses it. No organisations or invites. |
| Languages | Not started | `lib/i18n.ts` has locale helpers. | Nothing uses it. English only. |

## Work in open pull requests (not on `main`)

| PR | State | What it adds | What it needs |
|---|---|---|---|
| [PR 3](https://github.com/amonxnye/Flaviabanking/pull/3) Redesign of every page | Draft, `main` merged in | One graphite colour ramp, one accent blue `#0058D4`, IBM Plex Sans and Mono, lucide icons, flat logo, bank cards drawn in code, labelled balance bar. Fixes 7 small UI bugs. | Review and merge. Three owner decisions (see IMPROVEMENTS U2). The polish and user-journey work builds on this branch. |
| [PR 2](https://github.com/amonxnye/Flaviabanking/pull/2) Manual accounts | Draft, 6 commits, behind `main` | Removes Plaid and Dwolla. Users add accounts by hand (also for clients) and record transfers between them. Google sign-in. Sign-up asks only name, business, email, password. | The owner's decision on the money model. Then merge `main` in (it conflicts with PR 4 in many files). |

## How we got here

| When | What happened |
|---|---|
| April 2024 | Built from a public "Horizon" banking tutorial: Next.js, Appwrite, Plaid, Dwolla. |
| June to July 2026 | Software review and the first SRS. Bug fixes, security headers, settings, billing page. ioTec mobile money wallet added. |
| October 2026 | Type and lint errors fixed and enforced. AgentStudio assistant added. Moved from Appwrite to Firebase Auth and Firestore. App Hosting config added. Merged as PR 1. |
| 31 October 2026 | Redesign direction approved. Redesign opened as PR 3. |
| 15 to 16 November 2026 | Health check found 30 defects in 12 state machines. PR 4 fixed every defect that scored 5 or more and added the first 50 tests. Merged. |
| 27 December 2026 | This status report, the SRS rewrite (v3.0) and the improvements list. |

## Known gaps from the old SRS

The previous SRS (v2.3) marked some features as done that the code does not have. Version 3.0 corrects this. The features that were marked done but are missing on `main`:

- Password reset
- Rate limiting on sign-in and on the API
- Upgrade and downgrade flow
- Transaction search, filters and CSV export
- Notification preferences
- Organisations and role checks (the role table exists, but nothing uses it)
- Translations and right-to-left layout (the helpers exist, but nothing uses them)
- Spending analytics and reports (the right rail shows top categories only)
