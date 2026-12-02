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
