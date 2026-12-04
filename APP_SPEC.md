# JourneyIQ application specification

**Status:** Stage 1 technical foundation. Product workflows below are planned.

**Tagline:** Know your customers. Know what's next.

JourneyIQ turns customer information into actionable engagement strategies. It serves marketing managers, CRM managers, sales professionals, customer success teams, and business owners across industries and organization sizes. The pilot focuses on one reachable marketing professional [identity and session pending].

## Architecture and scope

Use a React and TypeScript frontend with Vite, Tailwind CSS, Lucide, and Recharts, backed by an Express and TypeScript API on Node.js. Use SQLite with foreign keys, schema migrations, and transactions for local persistence. Put business rules in server-side services shared by page actions, approval, and export. Call Google Gemini through a server-side adapter with a bounded timeout and injectable test double. The current integration accepts only versioned fictional scenarios. Run deterministic tests with fixtures and a fixed workspace-local clock. A hosted pilot needs persistent storage, HTTPS, restricted workspace access, and a data-handling review before private data is used. Hosting remains open. Private audiences require a separate privacy and authorization review before any provider integration.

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
| Workspace and policies | ID, company details, currency, IANA timezone, brand profile, channels, rule thresholds, frequency limits, policy revision |
| Customer | Workspace ID, unique external ref, contact and company fields, acquisition source, tags, lifecycle, preferences, notes, created/updated timestamps, deletion state |
| Channel consent | Customer ID, channel, granted/revoked/unknown status, effective date, provenance |
| Offering | Workspace ID, unique code, type, name, description, category, price in minor units, currency, stock, availability, repeat eligibility, revision |
| Order and order line | Customer ID, external order ref, completion date, state, offering ID, quantity, recorded amount and currency |
| Interaction | Customer ID, channel, kind, timestamp, source, optional campaign ID |
| Segment and rule | Workspace ID, name, rule predicates, threshold references, version |
| Campaign and revision | Workspace ID, objective, customer or segment target, status, current revision, structured steps, audience and source versions, validation results, reviewer and timestamp |
| Export and activity event | Workspace ID, campaign revision or entity reference, event type, actor, timestamp, minimal metadata |

Scope all queries to the workspace. Customer removal excludes active targeting and removes private profile fields according to the pilot data policy. Preserve necessary campaign metadata without retaining copied profile fields. Use optimistic revision checks to prevent parallel edits and export races. Base revenue and average order value on completed recorded orders and keep currencies separate unless a conversion policy is added. Define purchase frequency as completed orders per purchasing customer within the selected period and growth from recorded customer creation dates.

## Deterministic validation and security

- Resolve offerings by stable ID, validate availability and known inventory, and block nonrepeatable offers for customers who already purchased them. For segment steps, validate each intended recipient against both consent and purchase rules. Require audience revision or offer removal when a rule fails.
- Resolve audience and factual insight references from stored data. Reject unknown fields, invented IDs, unsupported structured claims, and unavailable channels. Render personalization from allowlisted verified facts. Require review for free-text assertions and suitability.
- Require explicit channel consent. Count recorded outreach and proposed audience steps against the configured per-customer frequency window. Planned exports do not count as actual sends. Explain incomplete outreach history and block when required inputs are missing.
- Validate output shape, allowed channels, timing order and duration, step count, offer references, and source/policy versions on the server. Use one to three email steps within a 30-day maximum as first-slice defaults. Revalidate saved edits, approval, and every export. Reject stale or unapproved revisions.
- Keep API keys in environment variables and provider calls server-side. Exclude direct identifiers, contact details, raw notes, and unnecessary PII from provider inputs and logs. Treat imported and generated content as untrusted, render it as text, and give the provider no write, approval, export, or send capabilities. Timeouts and malformed responses leave persisted records intact.

## Design system

| Token | Value |
| --- | --- |
| Primary orange | `#F97316` |
| Deep orange | `#C2410C` |
| Soft orange | `#FFF1E7` |
| White | `#FFFFFF` |
| Main background | `#F8F9FB` |
| Primary text | `#202124` |
| Secondary text | `#6B7280` |
| Borders | `#E5E7EB` |

Use Inter, Lucide icons, white cards, subtle borders, restrained shadows, and consistent spacing. Use a persistent, collapsible white sidebar with orange active states, a charcoal Journey wordmark, and orange IQ. At 1280px and 1440px, verify navigation, timeline editing, and table controls without page-level horizontal overflow. Use readable typography, visible focus, contrast-tested text and controls, and meaningful empty, loading, and error states. Use cards only where grouping helps. Avoid excessive gradients, oversized headings, misleading metrics, and controls without behavior.

## Implementation roadmap

| Stage | Scope | Exit check |
| --- | --- | --- |
| 1. Technical foundation | SQLite schema and migrations, fictional fixtures, Express health endpoint, React routes, and design tokens. | Servers start, frontend health reaches SQLite, and fictional records survive restart. |
| 2. CRM entry and targeting | Customer and offering entry, customer CSV preview and atomic import, purchases, consent, settings, segments, and match explanations. | Invalid imports leave data intact. Fixed-clock fixtures verify segment boundaries, offering eligibility, and channel consent. |
| 3. Journey validation and handoff | Generate a structured fixture timeline, edit and validate, review, approve, and export. | Direct draft export and stale approvals fail. Approved CSV matches the reviewed revision. |
| 4. AI provider integration | Replace fixture provider in normal use, keep the test double, and handle timeouts and malformed responses. | Controlled tests show safe failures and prompt-injection text cannot bypass rules. Measure actual costs only after authorized runs. |
| 5. Complete supporting views | Finish catalog import, customer management and histories, campaign duplication and archive, overview, analytics, and laptop UI checks. | Fixture metrics reconcile and each navigation destination has working controls and states. |
| 6. Evaluation and demo | Matched baseline, at least five checks, two to three uncoached testers, real fix and retest, 50-user cost projection, and demo materials. | Evidence is reproducible and the readiness call is traceable to recorded results. |
