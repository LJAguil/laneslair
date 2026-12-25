# Finances

Finances lives at `/finances`, with a sidebar link on desktop and a More menu link on phones. Today, global search, the assistant and the general account export do not receive finance records. The finance export lives in Overview.

## Phase 1

| Section | Current behavior |
| --- | --- |
| Overview | Latest dated balance per account with Confirmed or Estimated labels, month-to-date recorded income, gross expenses, refunds and net spending, current category budgets, recent transactions and JSON export. Record a new snapshot as balances change. Saving the same account name and date updates that snapshot. |
| Transactions | Add and edit five transaction types, notes and custom categories. Search the original merchant, display merchant or notes. Filter by inclusive dates, exact category and amount. Split a purchase or refund across categories. Use the Uncategorized queue to bulk-assign a category to up to 40 selected rows. |
| Merchant rules | An exact match ignores case and repeated whitespace. A rule supplies a display merchant and default category for new entries. The original merchant is retained. An explicit category takes precedence. Save a rule under the same match text to edit it. Historical edits use the transaction editor or review queue. |
| Budget | Calendar month, calendar quarter or any inclusive date range. Set a fixed or variable category limit in USD for the entire period, or leave the limit empty for tracking only. Past, active and future budgets remain available. Overlapping budgets are independent views of the same ledger. |
| Statistics | Recorded month-to-date totals and net spending per recorded day. Selecting a day opens its filtered transaction history. |
| Goals | The destination explains the planned virtual savings buckets. Goal creation belongs to Phase 3. |

The local interactive preview is generated under the ignored `build/finance-check/Finances-preview.html`. It uses a fictional studio ledger in browser memory and resets on reload. It can be opened directly when present in this checkout. It is a verification artifact outside the application bundle. New checkouts can run the checked-in finance tests without that artifact.

## Data and trust boundaries

- The signed-in route uses the existing server Supabase client and verifies the user. The finance client rechecks identity before reads/writes and after multi-page reads. A change of account unmounts finance state. The shared app store has no finance fields.
- The schema creates five owner-scoped tables for transactions, merchant rules, budgets, dated balances and CSV receipts. Every primary key includes the owner. Every table grants row operations to the authenticated role with an owner check for reads, writes and ownership changes. The migration revokes default table access from public, anonymous and service roles. Both SQL functions use caller privileges. Administrative database access remains privileged. [Supabase row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- `lib/finances/model.ts` and `csv.ts` are independent of Next, React and Supabase. The Supabase adapter is in `repository.ts`. The UI in `components/finances` accepts that adapter, keeping the shell and authentication at the boundary.
- Amounts use integer USD cents. The transaction type determines direction. Net spending equals expenses less refunds within the chosen day range. Category totals use only the split allocations when present. Transfers and cash withdrawals stay visible with zero spending impact. Record a later cash purchase as its own expense. Settled aid or other lump-sum income can be recorded once and budgeted over a custom period. An expected payment belongs in a future plan until received.
- Balances are user-entered observations, independent of the transaction feed. Missing months, unrecorded accounts and unmatched notifications can make a ledger incomplete. Compare individual budget limits with recorded use. Avoid adding overlapping limits or presenting unused budget as cash on hand.
- Hide balances covers all finance panels, including notes and editors. Only the display preference persists in browser storage. A downloaded JSON file includes private records in plaintext. Keep private exports, CSVs and credentials outside version control. A `finance-private/` directory at the repository root is ignored for local use.
- A separate finance lock is a future option. Evaluate recent reauthentication and server-enforced session expiry before promising extra access protection. Hide balances is a visual preference.

## Manual import

Export the Transactions sheet using the columns Date, Merchant, Amount, Category, Type, Notes and Email ID. Column order is flexible. Category and Notes are optional. Sheets and CSV accept ISO dates, US M/D/YYYY and English month names such as Mar 6, 2040 or March 6, 2040. Quote fields containing commas in CSV. The importer preserves calendar days without converting time zones and rejects invalid dates. Types accept income, expense, refund, transfer and withdrawal, plus purchase, debit, internal transfer and cash withdrawal. Review any unfamiliar source terminology before adding mappings.

Both import paths treat Debit Card Purchase and Digital Card Purchase as expenses and ATM Withdrawal as a cash withdrawal. Case and repeated whitespace are ignored. Withdrawals stay in transaction history and are excluded from spending totals. Blank and unknown types remain under review regardless of the amount sign.

Choose **Transactions → Import CSV**. The preview counts ready rows, duplicates and rows needing review. Inspect the ready records and skipped-record reasons before choosing **Import ready records**. Hard limits are 500 data rows and 2 MB per batch. Invalid dates, unknown types, missing merchants, missing stable IDs and invalid amounts are skipped with their data record number. Enter an identified ID-less transaction manually after checking history. A manual entry has no source identity for future matching.

The source file stays on-device. Confirming sends validated rows to an invoker-rights SQL function. The function inserts transactions and a completion receipt in one database transaction. A unique owner/Email ID constraint catches same-file, cross-file and concurrent duplicates, preserving existing edits. The UI shows the last completed CSV import separately from Sheets connection status.

## Phase 2 · Statistics

Open Finances → Statistics on the [website](https://laneslair.vercel.app/finances). The [Phase 2 commit](https://github.com/LJAguil/laneslair/commit/0d1ae24590c937d62fcaab4cfce2a85c491114c7) shipped on December 25 after the [Phase 1 release](https://github.com/LJAguil/laneslair/commit/e60ba2f7b9b52b36cbae0f16a67b4b0edaa9b442). Statistics uses the same owner-scoped ledger and requires no new migrations or external services.

- Pick Day, Week, Month, Year or All time. The selected date anchors the calendar and month comparisons. Weeks start Monday. Current periods end today. All time starts at the oldest dated transaction or balance. Future entries are excluded.
- The calendar always displays the selected month. A dot identifies a day with records. Color reflects gross purchases relative to the highest purchase total in that month. Choose a date by touch, keyboard or date input to inspect refunds, transfers and purchases. Open day in Transactions filters the editable list.
- Cash flow is recorded income plus refunds less purchases. The bars show gross income and expenses by recorded day, or by month in Year and All time. Missing intervals are omitted. Averages divide net spending by the number of distinct days or months with any transaction, including movement-only dates. These averages describe the available records and do not estimate runway.
- Click a chart row, category, merchant, large purchase or monthly comparison to see its transactions. Allocated portions appear beside the full transaction. Monthly comparisons use the selected calendar month, prior month and same month a year earlier, matching elapsed calendar dates for a partial current month. Missing comparison data shows “No records.” Balance history keeps account names, dates and confirmation status.
- Essential and discretionary assignments start unclassified. Recurrence suggestions require three matching expense amounts at one normalized merchant, allowing a day of variation for weekly charges and three days for monthly or annual charges. Only the latest matching run through the end of the period is considered. Confirmed subscription totals count matching charges in the selected period. Classifications and subscription choices live in component memory and reset when leaving Statistics, hiding balances or reloading. Persistent preferences need a future owner-scoped schema decision.

## Phase 3 · Financial planning

The [Phase 3 release](https://github.com/LJAguil/laneslair/commit/e8b18344ea2cbcc3f5900f766023669749cfaf64) is live. [Planning SQL](planning-proposal.sql) was applied as `finance_planning` on December 25 with owner approval. Do not reapply. It adds owner-scoped goals, scheduled items and one spending plan per account owner. Each table uses RLS, the authenticated owner policy and the same restricted grants as Phase 1. Finance export version 2 includes planning records.

1. **Overview** shows the forecast, pending bills and up to three priority goals. The forecast uses the latest observation for each explicitly selected account. It labels older or estimated snapshots. Update balances to reflect posted transactions. The transaction feed never adjusts a snapshot automatically.
2. **Budget → Spending plan** sets the last covered day, accounts to include, everyday cost outside scheduled bills and an extra buffer. The period includes today and can end up to 730 days later. Starting funds equal the selected balances less virtual goal allocations and buffer. The baseline excludes all expected income. Each day deducts everyday costs and bills. The lowest remaining balance estimates extra spending capacity, or the size of a projected gap. Runway shows the first negative day or coverage through the last modeled day.
3. **Bills and expected income** supports one-time, weekly, monthly and annual schedules. An optional last date limits repetition. Monthly charges use the original day when possible and otherwise the last day of the month. Overdue bills pause projections until reviewed. Mark settled once the balance reflects the item. This advances the schedule and creates no ledger entry. Past expected deposits are excluded. A one-time receipt can be explored here before updating the actual balance once it arrives.
4. **Try a purchase** compares ending balances, the first shortfall, remaining category limit and potential changes to extra goal contributions. Including expected receipts is an explicit scenario choice. Costs precede receipts on the same day. Simulation inputs stay in memory. Existing goal amounts and transaction history are unaffected.
5. **Goals** allows creating, editing and removing virtual allocations. Each target has a date, amount, priority and optional monthly pace. Completion estimates assume that pace beginning one month from today. Only existing reservations reduce spendable cash. Suggestions distribute one shared surplus by priority, then earliest target date, capped at each goal's remaining amount. This is an allocation suggestion, never an automatic contribution.

## Phase 4 · Private Sheets integration and category suggestions

The [sync SQL](sheets-proposal.sql) was applied as `finance_sheet_sync` on December 25 with owner approval. Do not reapply. The offline preview still uses an in-memory fixture that resets on reload. Real Google access and imports require separate authorization.

The server requires the existing verified Supabase user to match both the initiating screen and the configured owner. Status checks make no Google requests. Preview and confirmation request a short-lived read-only token, then read the fixed Transactions columns A through G. The server limits the source to the configured file, disallows redirects, bypasses caches and keeps credentials out of responses. The owner can review rows before confirming. The server recomputes the import on confirmation and rejects a changed preview.

### Owner setup

1. Select a Google Cloud project and [enable the Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com). Create a [dedicated service account](https://console.cloud.google.com/iam-admin/serviceaccounts) without project roles or domain-wide delegation. Open Keys → Add key → Create new key → JSON. Keep the file private and outside the repository and shared folders. [Google setup](https://developers.google.com/workspace/guides/create-credentials)
2. Keep the spreadsheet's general access Restricted. Share only this file with the JSON `client_email` as Viewer. Sharing covers the entire workbook. The app requests only [read-only access](https://developers.google.com/workspace/sheets/api/scopes) and reads `Transactions!A:G`. Row 1 must contain Date, Merchant, Amount, Category, Type, Notes and Email ID.
3. In the Vercel project, add these [environment variables](https://vercel.com/docs/environment-variables/managing-environment-variables) as Production secrets. Never paste credentials in chat, Git or client-side fields. Keep the names server-only.

| Name | Value |
| --- | --- |
| `FINANCE_SHEET_OWNER_ID` | User UID for the site's login in Supabase → Authentication → Users |
| `FINANCE_SHEET_ID` | File ID between `/spreadsheets/d/` and the next slash in the spreadsheet URL |
| `FINANCE_SHEET_SERVICE_EMAIL` | JSON `client_email` |
| `FINANCE_SHEET_PRIVATE_KEY` | JSON `private_key` value including both boundary lines, without quotes or trailing comma. Newlines and literal `\n` both work. |

4. Redeploy production after saving all four. Sign in as the configured owner. In Finances → Transactions → Google Sheets · Read only, choose Preview sheet. Review the counts and skipped rows. Discard preview tests access without saving. Import reviewed rows writes to the owner's ledger only. If setup is pending, check the account UID and deployment variables. For read errors check Viewer access, API enablement, key formatting and headers.
5. To disconnect, remove the Viewer grant, revoke the service account key and remove the four variables before redeploying. Previously imported rows remain in the ledger.

### Sync behavior

Each check rereads the full range and incrementally imports unseen owner/Email ID pairs. This catches reordered rows and backfills. The limits are 10,000 data rows, a 3 MB Google response and 500 new rows per confirmation. The importer expects the seven named columns, formatted US or ISO calendar dates and decimal USD values. It shares CSV validation and explicit merchant rules. Missing IDs, malformed rows and conflicting source values are skipped with row numbers. Existing rows are never updated or deleted. A difference in date, type, amount or original merchant for an existing ID triggers review. Locally edited notes and categories are preserved. Manual entries without an Email ID require manual reconciliation.

The owner's sync receipt and new rows commit together. A partial batch leaves the last complete timestamp intact. A repeat check with zero new records can record a successful check. A changed or failed preview leaves the receipt untouched. CSV history remains separate. There is no background scheduler. The first implementation favors a complete reread at this scale. A future cursor would require overlap plus periodic reconciliation.

The Uncategorized queue offers groups of up to 40 visible expenses for review. Saved merchant rules take priority. Otherwise the original merchant must have a single consistent category across at least two distinct purchase dates. Splits and conflicting histories suppress inference. Review fills the selection and category. Apply saves it.

## Follow-up

1. **Statistics follow-up.** Review persistent category purposes and conversion of confirmed recurring charges into schedules.
2. **Planning follow-up.** Remaining possibilities include separate-account goal links, optional rollover, saved alternative plans, a dedicated lump-sum allocation workflow and opt-in low-balance and overspending alerts.
3. **Sheets setup.** Owner configures production secrets and verifies the preview privately. Obtain explicit authorization before accessing real data or running a real import on their behalf.
4. **Automation.** Opening visible Finances checks the configured sheet once after the ledger loads. Overview and Transactions share the preview. Hidden mode clears the preview and revealing Finances starts a fresh check. A check never imports or advances the sync receipt. Use Import reviewed rows to save, or Record check to confirm an empty result. No scheduled polling.
5. **Assistant access.** Default to no finance access. An explicit grant may enable selected read-only aggregates or reports with revocation, scope and expiry controls. Use a dedicated server authorization boundary with a narrow report interface. Never pass through the full user session or give the assistant database writes, payment tools or purchasing capabilities. Let the owner choose report cadence and which topics can be surfaced. Frame hobbies as an ordinary budget choice.

## Verification and next checkpoint

December 25 Phase 4 [release d077370](https://github.com/LJAguil/laneslair/commit/d07737039f64c96ce298e6bf2eaa55b02c32309c) passed 37 targeted tests in the clean checkout. [Vercel deployed successfully](https://vercel.com/lja-uil/laneslair/6vcGdxRMETfkQUzRiMnLtKkLqkzV). Signed-out page and API checks redirected to login. Live catalog checks verified owner RLS and invoker privileges. A rolled-back test verified insertion, repeat detection, partial and successful receipts, denial of cross-owner reads, updates and forged writes, and anonymous denial. Neither temporary identity remained.

December 25 Phase 4 local checks passed 934 tests in 115 suites, full app lint and an isolated production build with TypeScript, placeholder settings and cached Geist fonts. The route tests mocked Google and Supabase, including account changes, missing configuration, scope, endpoint, source errors and stale previews. Disposable SQL tests checked ownership, retries, cross-source deduplication, partial receipts and rollback. Chromium exercised suggestions, preview, discard, confirmation, repeat sync and timestamps in the fictional preview. Live Google authorization, hosted sync and a physical phone remain untested.

December 25 Phase 3 checks passed all 926 tests across 113 suites, ESLint and an isolated Next production build with TypeScript, placeholder settings and cached Geist fonts. The local SQL tests covered RLS and forged ownership on all eight tables. Chromium checked 320, 390 and 1280 pixel widths with an in-memory adapter. Live catalog checks confirmed the owner policies and restricted grants. A rolled-back live test confirmed owner writes and denied anonymous access, forged ownership, reassignment and cross-owner reads, updates and deletes. Both temporary identities were absent after rollback.

December 25 Phase 2 checks passed all 919 tests across 112 suites, full app lint and an isolated Turbopack build with TypeScript, cached Geist fonts and fictional public settings. Chromium checked the fictional preview at 320, 390 and 1280 pixels. Interaction checks exercised all five periods, keyboard calendar movement, opening a day, category allocations, purpose classification, monthly comparisons and subscription review. The seven added tests cover date boundaries, missing history, split shares, refunds, recurring patterns, cash flow and accessible markup.

With owner approval, the SQL in `schema-proposal.sql` was applied as `finance_foundation` on December 25, 2026. Do not reapply. Live catalog checks verified RLS, owner policies, function privileges and anonymous/service-role restrictions. A rolled-back two-owner test verified import, duplicate prevention, denied cross-owner reads, updates and deletes on all five tables, forged ownership rejection and anonymous denial. Real imports and Google authorization require separate approval. The foundation adds no paid provider, scheduler or API dependency.

Run `node node_modules/vitest/vitest.mjs run lib/finances` for the calculation, parser, adapter and SQL authorization tests. The authorization suite creates a new in-memory database and does not use environment credentials. It checks anonymous/service access, forged ownership, cross-account reads/updates/deletes, split integrity and atomic deduplication. Adapter tests cover identity changes, pagination and read failures.

Next checkpoint is signed-in website testing on desktop and phone, including account changes, import retries, export and small-screen entry. Continue using fictional data for development.

December 24 local checks passed all 912 tests in 111 suites, including 15 finance tests, plus ESLint across app, components, lib, scripts and proxy. The isolated Turbopack production build used placeholder public settings and cached Geist files in its build copy and passed TypeScript with fresh route types. A signed-out local request redirected to login with the finance return path. Headless Chromium checked all five preview tabs at 320, 390 and 1280 pixels, then exercised hide/reveal across refresh, split entry and editing, bulk categorization, repeated CSV import, a quarterly budget, drill-down, balance entry and JSON download. The preview used an in-memory adapter. Physical iPhone and signed-in Supabase/PostgREST checks remain open.
