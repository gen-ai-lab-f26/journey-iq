# JourneyIQ application specification

**Status:** Stage 1 technical foundation. Product workflows below are planned.

**Tagline:** Know your customers. Know what's next.

JourneyIQ turns customer information into actionable engagement strategies. It serves marketing managers, CRM managers, sales professionals, customer success teams, and business owners across industries and organization sizes. The pilot focuses on one reachable marketing professional [identity and session pending].

## Architecture and scope

Use a React and TypeScript frontend with Vite, Tailwind CSS, Lucide, and Recharts, backed by an Express and TypeScript API on Node.js. Use SQLite with foreign keys, schema migrations, and transactions for local persistence. Put business rules in server-side services shared by page actions, approval, and export. Call OpenRouter through a server-side adapter with a bounded timeout and injectable test double. Run deterministic tests with fixtures and a fixed workspace-local clock. A hosted pilot needs persistent storage, HTTPS, restricted workspace access, and a data-handling review before private data is used. Hosting remains open. OpenRouter integration follows the deterministic workflow checks.

The first vertical slice supports one workspace, email plans, CSV customer import, manually maintained offerings, individual or segment targeting, and approved CSV export. Develop the remaining requirements in stages. Future commercial scope includes multi-tenancy, enterprise authentication, billing, live delivery, external CRM integrations, and complex automation.

## Pages and acceptance criteria

| Page | Planned requirements | Acceptance criteria |
| --- | --- | --- |
| Overview | Customer counts, lifecycle distribution, recorded revenue, recent activity, campaign counts, and data-derived next actions. | A known fixture yields the expected totals and each recommendation identifies its triggering condition and links to the relevant records. |
| Customers | Add, edit, delete, search, sort, filter, import, and export. Profiles include contact and company details, acquisition source, tags, channel consent, purchases, interactions, preferences, notes, lifecycle, and related campaigns. Allow optional fields and report missing data explicitly. | Valid changes survive reload. Invalid CSV identifies row and field and leaves records intact. A deleted record leaves active audiences and invalidates affected approvals. Export respects filters and escapes spreadsheet formulas. |
| Segments | Automatically evaluate new, active, loyal, at-risk, inactive, and high-value segments from configurable rules. Support custom customer and behavior filters. Show the qualifying rule and values per match. | A dated fixture verifies inclusive boundaries, missing data behavior, segment overlap, and explanations. If a single lifecycle label is needed, use documented precedence. |
| Products & Services | Create, edit, archive, and import physical products, digital products, services, and subscriptions. Track identifier, name, description, category, price, currency, availability, repeat-purchase eligibility, and optional inventory. Link offerings to purchases and journeys. | A duplicate identifier in one import is reported before commit. An archived, unavailable, or out-of-stock tracked item is excluded. Historical purchase amounts survive catalog edits. |
| AI Journey Builder | Select a customer or segment and choose onboarding, retention, re-engagement, cross-selling, upselling, or lead conversion. Configure channels, duration, tone, frequency, and business constraints. Present an editable timeline. | The same validated schema supports both audience types. Missing prerequisites show a reason. Invalid provider output yields field-level issues and a retry path. |
| Campaigns | Save, edit, duplicate, send to review, approve, archive, and export. Use Draft, In Review, Approved, Exported, and Archived. | Duplicates start as drafts, edits create a new draft revision, and only a current eligible approved revision can export. Archived campaigns stay read-only. Exported records a file handoff. |
| Analytics | Derive customer growth, recorded revenue, average order value, purchase frequency, lifecycle distribution, and campaign status counts. | Fixture totals agree with stored records and date filters. Missing inputs show an empty state. Conversion, retention lift, and email engagement require attributable event data before display. |
| Settings | Configure company name, industry, business type, currency, timezone, brand description and tone, enabled channels, segmentation thresholds, and frequency caps. | Changing thresholds updates membership and explanations. Timezone controls evaluation dates. Generation and export use current channel, brand, and frequency policies as applicable. |

## Workflow and state transitions

1. Add customers or preview a UTF-8 CSV. Require a stable external reference. Validate headers, size, formats, and duplicate references. Preview inserts and updates, then commit the batch atomically. Create or import offerings with the same preview and commit pattern. Review customer profiles and recorded purchases before choosing an audience.
2. Evaluate segments against a workspace-local reference date. Show the matched count and eligible count per enabled channel. Select a customer or segment, an objective, and campaign constraints. Block generation when no eligible recipients remain.
3. Build a model input from approved business facts, audience aggregates or verified nonidentifying attributes for individual targeting, offering IDs, and configured constraints. Request a structured journey with objective, audience reference, supported customer insights, ordered actions, channels, send offsets, editable messages, eligible offerings, rationale, follow-up conditions, and required human review. Follow-up conditions are planning text.
4. Parse and validate provider output before it is rendered or saved as a journey. Surface actionable errors without echoing raw output. Show valid steps in a structured timeline. An operator edits, validates, and submits a revision for review. The reviewer checks factual claims, offer, tone, audience, and timing and explicitly approves the validated revision.
5. Revalidate the current approved revision against source and policy changes before generating the export. Write the export event and transition to Exported only after successful file generation. Return the approved campaign plan as CSV with escaped values and no contact details. Include no delivery status. An exported revision can be downloaded again only while current and eligible.

## Persistent data model

| Entity | Core fields |
| --- | --- |
| Workspace and policies | ID, company de