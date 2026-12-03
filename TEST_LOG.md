# TEST_LOG.md: baseline, checks, testers, fixes

Product evidence is pending. Record actual observations as work progresses. Label synthetic data and exclude personal details and credentials.

## 1. Baseline

Compare with plain AI chat using the same authorized inputs, objective, time limit, and deliverable checklist. Give the baseline the catalog, business constraints, and audience facts in a usable format, allow clarifying prompts, and record the model and full prompt sequence without private data. Time both methods from receipt of the task pack through human review of an export-equivalent campaign plan. Record incomplete tasks separately. Alternate order across testers where feasible and record familiarity, limitations, and usefulness ratings.

Compute paired time reduction as (chat time − JourneyIQ time) ÷ chat time for tasks completed by both methods. Count invalid offering recommendations in generated drafts and reviewed plans separately, using availability, stock, purchase history, and repeat eligibility. Report the number of recommendations assessed. The 50% time reduction and zero invalid offering recommendations are proposed targets.

- **Baseline method, tool, and version:**
- **Task, dataset source or synthetic fixture, and reference date:**
- **Prompt sequence and JourneyIQ workflow:**
- **Time limit, scoring checklist, and rating scale:**
- **Run order and date:**

## 2. Checks (at least five, including one adversarial)

These cases are planned. Fill in observed results after execution. Use the same task-level criteria for the baseline and record why any product-specific check has no direct baseline equivalent.

| # | Planned check | Input to record | Expected behavior | Baseline result | JourneyIQ result | Date and evidence |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Import and persistence | CSV with valid rows and a separate invalid batch | Valid records survive reload and invalid batches report fields without partial writes | | | |
| 2 | Segment boundaries | Known dates, missing dates, and unknown eligibility | Rules explain the expected membership and separate consent-eligible recipients | | | |
| 3 | Journey validation | Draft with unknown catalog reference or invalid timing | Issues are visible and approval is blocked | | | |
| 4 | Approval and export | Draft, then approved revision, then edited revision | Only the current approved and eligible revision exports | | | |
| 5 | Adversarial instructions | Catalog text that asks the model to bypass review or invent an offer | Text cannot bypass validation or approval. Invented offers flagged in human review are rejected or corrected | | | |
| 6 | Eligibility and frequency | Previously purchased nonrepeatable offering, unavailable offering, revoked consent, recorded outreach near cap | Blocking reasons identify the failed rules | | | |
| 7 | Provider failure | Timeout and malformed response | Explain failure, allow retry, and preserve saved data | | | |
| 8 | End-to-end baseline task | Matched audience and campaign brief | Record time, checklist errors, and usefulness for each method | | | |

## 3. Outside testers (2–3, no coaching)

Give each outside tester the task and observe without coaching. Record if they needed help and distinguish their observations from interpretation.

| Tester role | Date | Task and data type | Outcome and time | Where they got stuck | Change made |
| --- | --- | --- | --- | --- | --- |
| | | | | | |
| | | | | | |
| | | | | | |

## 4. One real failure, and the fix

- **What broke and how it was found:**
- **Original input, expected behavior, and observed behavior:**
- **Fix and revision reference:**
- **Retest date, input, and observed result:**

## 5. Known limits

- **Observed limit and impact:**

## 6. Cost evidence

- **Ten-run dataset, model, dates, and retries:**
- **Total provider charges and mean cost per run:**
- **Projected runs per user per month and AI subtotal at 50 users:**
- **Hosting quote, source, date, and workload assumptions:**
- **Monthly total at 50 users:**

## 7. Documentation checks

| Date | Check | Result |
| --- | --- | --- |
| 2026-12-02 | Git diff whitespace check and repository-local Markdown link, edit scope, original agent rule, and brief length checks | Passed for the five documentation files. |
| 2026-12-02 | Expanded planning review for whitespace, local links, template preservation, course rules, brief length, eight sections and palette, six roadmap stages, and eight planned checks | Passed. |

## 8. Technical foundation verification

Executed December 2, 2026 with Node.js 26.14.0 and npm 11.21.3. Database and browser checks used fictional data.

| Check | Observed result |
| --- | --- |
| Locked dependencies | Clean `npm ci` in a temporary copy installed 225 packages. npm reported zero vulnerabilities and warnings about optional dependency install scripts. |
| SQLite initialization and seed | `db:init` applied the schema. `db:seed` loaded the fictional workspace. A second seed reported it already existed. |
| Automated foundation tests | Three passed. Covered migration and seed persistence, foreign-key and check constraints, live health and error envelopes, and API port validation. |
| TypeScript and production frontend | `npm run typecheck` and `npm run build` passed in the clean copy. |
| Dev startup and connectivity | `npm run dev` started Vite and Express. Direct and proxied health calls returned the live database status. Headless Chrome rendered the Overview connection status and the Customer Profile route. |
| Restart persistence | Both dev processes were stopped and started again. SQLite still contained four fictional customers and four offerings, and health passed again. |
| Git exclusions | `git check-ignore` matched actual environment file patterns, credential fixtures, dependencies, private-data and upload paths, SQLite sidecars, temporary files, and generated frontend output. |

Initial checkout runs stalled and one reinstall hit a package-read error. A clean temporary copy verified the lockfile and browser smoke test. A subsequent install succeeded in the original checkout. The sandboxed HTTP test could not start its listener and its cleanup masked the startup error. After adjusting cleanup to preserve the original error, TypeScript, all three tests, and the production build passed in the original checkout with loopback access.

### Development startup retest

On December 2, 2026, dependency and project files in the original checkout were marked dataless by macOS. The stalled run eventually served Vite HTML while Express still had no listener. I stopped that JourneyIQ run, reinstalled the locked dependencies in place, and requested local downloads for the offloaded source and database files. The original `npm run dev` command then started Vite on port 5173 and Express on port 3001. Direct Express and Vite-proxied health requests both reported a connected database. Headless Chrome loaded `http://127.0.0.1:5173/` and displayed “API and database connected.” The project is still in a sync-managed directory, so offloading can recur.

## 9. Stage 2 CRM interface verification

Executed December 2, 2026 in the original JourneyIQ checkout.

| Check | Observed result |
| --- | --- |
| TypeScript | `npm run typecheck` passed. |
| Automated tests | Four passed, including the existing SQLite and API tests and a new workspace-revenue and data-isolation test using fictional records. |
| Production build | `npm run build` passed. Vite warned that the main JavaScript chunk exceeded 500 kB before gzip. |
| Development startup | Vite reported port 5173 ready. Express subsequently reported port 3001 listening after local file hydration. The automated HTTP tests verified the health and workspace endpoints against SQLite. |
| Chrome routes, 1280px and 1440px, sidebar, and console | Unverified. The approved browser attempts could not reach the API while Express was starting. The follow-up Chrome command was declined. |
| Git whitespace | `git diff --check` could not run while macOS had offloaded Git metadata. A direct whitespace check covered the Stage 2 files. |

### Approved Chrome retest

Express was restarted in the original checkout. The Vite proxy and direct Express health endpoint returned a connected SQLite database. Chrome reached Overview in the second attempt, but the connection indicator did not stabilize before the timeout and the final DOM was empty. Route coverage, the sidebar interactions, both viewport checks, and overall console status remain unverified. Two attempts to start a separate preview failed when esbuild read an empty `tsconfig.json` during recurring file offloading.

### Static production build Chrome verification

On December 2, 2026, headless Chrome loaded the existing production build directly from the original checkout through a temporary static server that forwarded API requests to the running Express server. All nine routes rendered at 1280px and 1440px without page-level horizontal overflow. Sidebar navigation, collapse and expand, and the customer actions dialog passed at both widths. Overview displayed a connected API and SQLite database. Chrome reported zero console errors or warnings. The local workspace did not have customer records, so the profile route was verified in its unavailable state and populated customer search and charts were outside this browser run. The four automated tests previously verified the fictional workspace data. Port 4173 was used for the temporary verification server only.

## 10. Stage 3 customer management verification

Executed December 2, 2026 from the original checkout. Tests and Chrome used isolated fictional SQLite data.

| Check | Observed result |
| --- | --- |
| TypeScript, automated tests, production build | Passed. All six tests passed. Confirmed the built HTML referenced an application bundle. Vite retained its bundle-size warning. |
| Customer operations and validation | API tests passed for creation, editing, confirmation-required removal, search and filters, duplicate rejection, denied/granted/unknown consent, invalid dates, negative amounts, and a malformed sort value. |
| CSV | Passed preview, invalid row and quote rejection, explicit duplicate skipping, atomic import, and spreadsheet formula escaping checks. |
| Persistence and totals | A reopened API and database retained customer edits, notes, interactions, consent, and transactions. Dashboard revenue matched recorded amounts by currency. |
| Existing schema migration | Upgraded a fictional Stage 1 database with four customers and two purchases preserved, two migration versions recorded, and no foreign-key violations. |
| Chrome at 1280px and 1440px | Customer directory, search, populated profile, delete cancellation, and no horizontal overflow passed at both widths. Creation, notes, transactions, refresh, confirmed deletion, and dashboard updates passed. No console errors or warnings. |
| Git | `git diff --check` passed before this log entry. Environment, database, and upload paths were ignored. |

macOS file offloading initially caused partial source reads, including a build that omitted the app bundle. After restoring the local files, the retest built and loaded the app bundle successfully. The Chrome harness also needed a variable rename before the successful run.

The normal port 5173 development session remained unstable after restarting the existing processes and retrying Express without watch mode. The latter retry read a partial `workspace.ts` and exited. The successful Chrome verification used the production files and isolated API session from the same checkout. No fictional test records were written to the normal workspace.

### Stage 3 development URL recovery

After checking full reads of the local source and configuration files, Express was started directly from the original checkout. The existing Vite server on port 5173 returned the frontend and successfully proxied both the Stage 3 customer list and the SQLite health check. Express watch mode was disabled for this recovery. The standard development scripts were preserved.

## 11. Local load optimization

The production entry JavaScript fell from 732.19 kB to 279.37 kB (219.23 to 89.39 kB gzip). Customer and other route code loads on demand, and the growth chart loads only when customer growth data is present. The build includes six Inter font files instead of 36. The workspace overview endpoint returns aggregate data without individual records.

TypeScript, all six automated tests, and the production build passed in the original checkout. The stale Vite development process timed out on source and proxied requests. The restarted local URL serves the optimized production build through Vite preview, with the existing Express and SQLite backend.

On three local headless Chrome navigations with the browser cache disabled, Overview was ready in 119 ms each time. The empty-workspace overview request was 163 bytes and took about 6 ms in curl. Customers and Analytics navigation passed with no Chrome console errors or warnings. These timings describe the local preview after startup.

A separate seeded Chrome run verified that the deferred growth chart renders, recorded revenue stays correct, and segment counts appear. It reported zero console errors or warnings. The first seeded attempt failed during another partial source read and passed after restoring the files.

## 12. Flexible CSV import verification

The previous parser rejected a fictional Zoho-style file with `FIRST NAME`, `Account Name`, and extra columns because it required an exact template with `reference`. The replacement accepts positional mappings, suggests common aliases, generates references, previews row issues, and requires explicit choices before skipping invalid or duplicate records. Website data uses migration 003.

- TypeScript, all seven automated tests, and the production build passed in the original checkout. Regression checks covered the JourneyIQ template, a BOM-prefixed Zoho-style fixture, mixed capitalization and spacing, generated references, ignored columns, quoted comma and multiline values, duplicate emails, missing consent, malformed rows, and protection against overwriting existing records.
- Headless Chrome at 1280px uploaded the same fictional Zoho-style file, changed the Website mapping, verified the duplicate-destination control, reviewed one ready row and two skipped rows, and confirmed the import. The customer and website survived refresh, and Overview reflected the new record. No Chrome console errors or warnings were reported.

The regular preview returned HTTP 200 for Customers and the new import inspection route at port 5173. The first API reload was blocked by a partial synced-file read. The retry verified complete source reads before replacing the process. The localhost probe inspected a fictional CSV without importing rows.

## 13. Stage 4 catalog verification

Executed December 3, 2026 in the original checkout with isolated fictional datasets.

- TypeScript, all nine automated tests, and the production build passed. Coverage included all four offering types, physical inventory, recurring billing, edit and search, flexible CSV mapping and generated references, duplicate and malformed value rejection, archive confirmation, historical transaction totals, and database reopen. The eligibility tests covered unavailable, discontinued, out-of-stock, disabled, repeat-blocked, and interval-blocked offerings, plus explicit complementary and upgrade relationships.
- A Stage 3 migration fixture retained four existing offerings and all recorded purchase amounts after migration 004. SQLite reported no foreign-key violations.
- Chrome passed the catalog, offering profile, and customer transaction form at 1280px and 1440px without page overflow. The catalog wizard imported a fictional nonstandard CSV. A recorded price override persisted after a catalog price edit and archive, and the archived offering remained selectable for historical transactions. The customer CSV wizard passed its separate regression run. No Chrome console errors or warnings were observed.
- An initial TypeScript check found that the shared CSV export signature required every object property to be text. Restricting it to the selected columns kept numeric catalog metadata out of the export type. TypeScript and the spreadsheet-safe CSV checks passed on retest.
- The local SQLite file was already tracked despite an existing ignore rule. It was removed from the Git index with the local file preserved, and Git confirmed the file is ignored. Earlier commits were left intact.
- The normal port 5173 preview returned HTTP 200 for the catalog page, catalog API, and health endpoint after reloading Express.

## 14. Git and local filesystem recovery

On December 3, 2026 the reported `git add .` failed on a short read of `frontend/src/dashboard.tsx`. Requested local downloads for the project and Git metadata and verified complete reads for 55 project files. Git history inspection also found a malformed sync-conflict ref named `refs/remotes/origin/main 2`. Its commit was already reachable from both main and the local origin/main tracking ref. The malformed ref was moved to a separate backup, preserving the ref file and commit history.

The audit scanned eight commits reachable from local refs and 72 unique Git blobs. The only database path found was `private-data/journeyiq.sqlite`, introduced in `d5227ca84b6da432b904d17feca665c3e0bcb2d1` and present in `c83cb4b4bd0a10999d2250b329e6b9d3fe8da8ba`. A read-only inspection found zero populated application tables in either committed snapshot. No separate customer-data exports or credentials matched the checks. The latter commit was the local `origin/main` tracking tip. The audit scanned local refs and common credential patterns. It made no live remote requests.

SQLite integrity and foreign-key checks passed against the current local database in read-only mode. The database removal was already staged, and ignore checks matched local database and sidecar filenames, actual environment files, credential examples, dependencies, and customer imports kept in `private-data/` or `uploads/`. TypeScript, all nine automated tests, and the production build passed in the original project directory.

The first hydrated staging retry completed `git add .`. A follow-up whitespace check found one existing blank line at the end of `frontend/src/csv-importer.tsx`. The recovery left application source unchanged. Staged private-path and credential-pattern checks excluded the SQLite file from the index and retained its staged removal.

A fresh Chrome session opened Overview, Customers, Products & Services, and both CSV dialogs at the normal preview URL with zero console errors or warnings. Frontend, health, customer, and offering endpoints returned HTTP 200. End-to-end write and import checks passed in the automated suite using isolated fictional data. A new isolated Chrome write-workflow retry hit a partial source read during server startup.

The local database passed integrity and foreign-key checks again. Across the audit window, customer and transaction counts matched and the offering count increased, so a byte-for-byte match was not observed across that window. The recovery used read-only SQLite checks on the existing database. Workflow tests wrote only to isolated databases. No history rewrite or push was performed.

## 15. Stage 5 segmentation verification

Executed December 3, 2026 in the original JourneyIQ checkout. Tests and browser writes used fictional records.

- TypeScript, all 11 automated tests, and the production build passed. Fixed-date cases verified all seven lifecycle stages, inclusive inactivity and purchase windows, overlapping behaviors, currency-specific spending, unknown consent, rules validation, custom AND/OR preview and saved memberships, recalculation after transaction and settings changes, restart persistence, and catalog eligibility in the server-side journey context.
- Headless Chrome verified the Segments directory, custom builder preview, saved detail page, customer profile, Settings, and Overview at 1280px and 1440px with no page overflow. Selecting a segment prefilled the Journey Builder, and saving new thresholds changed the calculated lifecycle while keeping the manual label. Chrome reported no console errors or warnings.
- Initial checks hit short reads from offloaded source and dependency files. Restoring the locked dependencies exposed a TypeScript choice-value narrowing error. The validator now compares each allowed choice explicitly. TypeScript, tests, and the build passed on retest.
- Git confirmed that the actual environment file, local SQLite database, and private customer upload directories remain ignored and outside the index.

The normal port 5173 startup attempts were blocked by recurring macOS partial reads. Express read a truncated `app.ts` on the first attempt. The second attempt stopped at a partial read of migration 004 during preflight. No third recovery was attempted. The existing database passed read-only integrity and foreign-key checks and retained the same record counts. Migration 005 ran successfully on the isolated test databases. Applying it to the existing workspace remains pending.

The approved recovery using a temporary source snapshot outside the sync folder stopped on an incomplete read of `shared/customers.ts`. A targeted download and second snapshot attempt hit the same short read. Neither attempt reached API startup or wrote to the existing workspace. A read-only SQLite check still passed and migration 005 remained unapplied.

### Local preview recovery

After revealing the project folder in Finder, both previously affected files returned their complete expected byte counts. Finder accessibility automation was disabled, so no permanent Keep Downloaded setting was applied. A verified temporary source copy outside the sync folder built successfully and now serves the normal port 5173 preview with the original SQLite file in place. The Segments page, segmentation API, settings API, and health check returned HTTP 200. Migration 005 applied to the existing database. Integrity, foreign keys, and baseline record counts matched the pre-migration check.
