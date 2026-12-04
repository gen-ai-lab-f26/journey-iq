# JourneyIQ

> **One line:** An AI-powered CRM and customer journey intelligence platform for businesses across industries and sizes.

- **Team:** Mannat Gautam and Jiya Desai
- **Product Page:** `https://gen-ai-lab-f26.github.io/journey-iq/`
- **Live app or demo:** [Pending]

> Know your customers. Know what's next.

## Product and status

JourneyIQ helps marketing and CRM managers, sales professionals, customer success teams, and business owners turn customer information into engagement strategies. The planned catalog supports physical and digital products, services, and subscriptions.

**Current state:** Stage 5 customer segmentation, Products & Services, and customer management. The Customers directory supports creation, editing, confirmed deletion, search, filters, sorting, pagination, and CSV import and export. Profiles show consent, notes, recorded transactions, interactions, and activity. The Overview reads customer activity and totals recorded revenue separately by currency.

Use **Import CSV** to upload a UTF-8 CSV file of up to 500 KB and 1,000 records. Review the suggested column mappings, map or skip unfamiliar columns, preview issues, and confirm. The JourneyIQ template is optional. A name or company is required. JourneyIQ generates references when missing and leaves missing marketing consent unknown. Existing references or emails and repeated identities within a file are flagged. Correct them in the source or explicitly skip affected rows. Imports preserve existing records and commit atomically. Export includes all matching customer records, regardless of pagination, and escapes spreadsheet formulas. Treat downloaded exports as private data.

Transactions use the recorded line total and a three-letter currency code. Customer deletion removes the record from active views and clears contact, consent, preference, and note data. Transaction and interaction history remain for recordkeeping. The deleted reference remains reserved.

**Products & Services** supports physical and digital products, services, and subscriptions. The catalog supports search, filters, sorting, pagination, creation, editing, archiving, and the same four-step CSV flow as Customers. Import requires a name and type. Related or upgrade SKUs in an import must already exist in the workspace. Exports cover all matching rows and escape spreadsheet formulas.

Selecting an offering in a customer transaction prefills its description, currency, and catalog price. The recorded amount can be edited independently. Archiving leaves linked history intact and archived offerings remain selectable for historical entries. The server-side eligibility evaluation uses stored status, inventory, customer type, repeat settings, and recorded purchases. It reports exclusions and follows explicitly linked, eligible complementary and upgrade offerings. Untracked inventory and incomplete purchase history are identified in the results.

### Customer segmentation

**Segments** offers calculated lifecycle and overlapping behavioral groups, plus editable custom AND/OR rules, live membership preview, explanations, and CSV export. Open a segment to review consent by channel or select it in the Journey Builder planning preview. Settings persists business thresholds. Profiles retain their manual lifecycle label alongside the calculated stage.

Lifecycle evaluation uses the workspace-local reference day and completed purchase records. It applies these rules in order:

1. With no recorded completed purchases, an explicit lead or prospect status or an exact lead/prospect tag qualifies as **Prospect**. Other records are **Unclassified**. The record creation date provides context without establishing a purchase.
2. A last purchase at least 120 days ago is **Inactive**. A last purchase at least 60 days ago is **At risk**. Both boundaries are inclusive.
3. A single completed purchase within 30 days is **New**. At least three completed purchases and a last purchase within 59 days is **Loyal**. Other last purchases within 59 days are **Active**.
4. If custom rules leave a gap between active and at-risk thresholds, recent engagement can qualify a customer as **Active** within that gap. The starting engagement rule requires two recorded interactions in 30 days. Otherwise the stage is **Unclassified**. Purchases lacking usable dates cannot establish recency.

Behavioral segments overlap. Defaults include high value at 50,000 minor units in the workspace currency, frequent purchasing at three completed purchases in 90 days, and recorded subscription purchases. Granted consent on any channel places the customer in the consented group. Check the specific channel before outreach. B2B and B2C use the recorded customer type. The reference day is the first day counted in frequency and engagement windows. Transaction totals from different currencies remain separate.

Custom definitions are evaluated from current recorded data on request. Missing dates, unknown consent, and unrecorded spending can be matched with **Is unknown**. An absent purchase record cannot establish inactivity or an active subscription. Rule-based opportunities are suggestions for review.

The server-side journey context service combines segment and eligibility data with workspace settings. Individual context excludes names, contact information, and free-text notes. Segment context uses aggregate history and lists offerings eligible for every member. The Journey Builder remains a planning preview. AI generation, live delivery, and campaign automation are planned. The local application is intended for a single workspace.

The first prototype will support one workflow in one workspace. The course pilot will involve one reachable marketing professional whose identity and organization are pending confirmation. See [the product brief](INTENT.md) and [application specification](APP_SPEC.md).

## Start here

1. **Turn on your Product Page:** Settings → Pages → Deploy from a branch → main → /docs → Save. About a minute later it's live at the address above.
2. **Add your teammates:** Settings → Collaborators and teams → Add people, with the Write role.
3. **Start [`INTENT.md`](./INTENT.md) during Week 5 (November 24):** who it's for, their workflow today, and your riskiest assumption.
4. **Build the smallest version that runs on a real case,** and start testing it early.
5. **Log your checks and testers in [`TEST_LOG.md`](./TEST_LOG.md) as you go,** not the night before.
6. **Keep your Product Page current** in [`docs/index.md`](./docs/index.md). It's plain text: replace everything in [brackets].

## Make your commits count

Everyone on the team commits to this repo on at least two different days every week. It's part of your own grade. Git only knows a commit is yours if it knows who you are, so run this once in your cube or on your laptop, with your own name and the email on your GitHub account:

```bash
git config --global user.name "Your Name"
git config --global user.email "you@example.com"
```

If GitHub keeps your email private, use the noreply address it shows under Settings → Emails. Commits you make on GitHub's website count automatically.

## The easiest way to edit

You don't need to install anything. On GitHub, open a file, press the pencil to edit it, then press **Commit changes**. Your Product Page updates about a minute later.

To add your screenshot, open the `docs` folder, choose **Add file → Upload files**, and upload a picture named `demo.png`. It replaces the placeholder.

## Let your agent help

Clone this repo into your cube or onto your laptop, start your agent (Pi, Claude Code or Codex) inside the folder, and try:

- "Read INTENT.md and TEST_LOG.md, then fill in docs/index.md. Don't make anything up: leave a [bracket] wherever we don't have the answer yet."
- "Show me what changed, write a short commit message that says why, then commit and push."

## What's in this repo

| File | What it's for | Hand in? |
| --- | --- | --- |
| [`docs/index.md`](./docs/index.md) | Your public Product Page: pitch, demo, evidence | Its link |
| [`INTENT.md`](./INTENT.md) | Your one-page product brief | Yes |
| [`TEST_LOG.md`](./TEST_LOG.md) | Baseline, five checks, testers, fixes | Yes |
| [`APP_SPEC.md`](./APP_SPEC.md) | Prototype requirements and acceptance criteria | Reference |
| [`AGENTS.md`](./AGENTS.md) | The rules your agent reads first | |
| [`.env.example`](./.env.example) | Where API keys go. Your real `.env` stays off GitHub. | |

The [Final Project brief](https://www.icerynk.com/c/fa26-tech-ub-41-7w2-001/content/final-project-ai-product-and-demo) in Icerynk has the rubric and the submission box.

## Working from your cube or laptop

```bash
git clone https://github.com/gen-ai-lab-f26/journey-iq.git
cd journey-iq
```

Pull before you start (`git pull`), commit when something works, and push when you're done (`git push`). Pushing from your cube asks for your GitHub username and a password: use a personal access token (GitHub → Settings → Developer settings → Personal access tokens), never your GitHub password. Treat the token like a password and keep it out of the repo.

## Development setup

Use Node.js 24 or newer and npm from the repository root.

```sh
npm ci             # Install locked dependencies
npm run db:init    # Apply migrations to the local SQLite database
npm run db:seed    # Optional, load a dedicated fictional workspace
npm run dev        # Build and start the existing Team Workspace
npm test           # Run automated foundation checks
npm run typecheck  # Check all TypeScript
npm run build      # Produce frontend/dist
```

Open http://127.0.0.1:5173 for the Team Workspace. For the explicit private development command, Vite proxies the API to loopback port 3001 by default. Set `API_PORT` or `DB_PATH` in a local `.env` only for that private workflow. Browser code uses no API key.

- `frontend/` contains React routes and Tailwind design tokens. Lucide provides icons and Recharts displays recorded customer growth.
- `backend/` contains the Express app, health, workspace, customer, and catalog routes, configuration, and error handling.
- `database/` contains tracked SQL migrations and optional fictional fixtures. Local SQLite defaults to `private-data/journeyiq.sqlite`. Keep private customer files in an ignored directory.
- `shared/` contains common API types and validation. `tests/` contains local automated checks.

The build is a static frontend artifact. A later deployment needs an SPA fallback and a same-origin route to Express for `/api`. The course Product Page in `docs/` is separate.

## JourneyIQ Team Workspace

Open `http://127.0.0.1:5173/` on the host Mac for the Team Workspace. Its persistent database is `shared-demo.sqlite` in the owner-only JourneyIQ Shared Demo directory. The team can also open [the current HTTPS address](https://skirts-from-barbara-are.trycloudflare.com/) and complete Cloudflare’s email PIN check using an allowlisted address. Both addresses serve the same workspace. JourneyIQ asks for no credentials and the address contains no access token. The old invitation links and sessions were revoked.

Use `npm run dev:private` for the separate private development workspace. Its browser address is `http://127.0.0.1:5174/` and its database defaults to `private-data/journeyiq.sqlite`. That command runs the Vite development server and a separate loopback API. Keep the private database and its backups outside the team workspace.

The approved migration copied 36 customers and six offerings, including linked contact information, preferences, and recorded consent. Original databases remain backed up outside the team workspace. Active seed customers were removed and seed offerings archived after checking for edits and dependencies. The two original sample purchases and their line items remain in the historical data and can contribute to recorded-revenue totals. Startup does not seed customers.

From a complete source checkout, both `npm run dev` and `npm run demo:start` select the same existing team database. The first command builds the frontend before starting Express. On macOS the default directory is `~/Library/Application Support/JourneyIQ Shared Demo`. Use the same directory for any explicit override. A missing or invalid team database stops startup instead of falling back to the private database or seeding a replacement.

```sh
export JOURNEYIQ_DEMO_DIR="$HOME/Library/Application Support/JourneyIQ Shared Demo"
npm run build && npm run demo:start
```

To update the team site, stop only Express, leave Cloudflare running, and run the commands above with the same data directory. Both listeners share the same SQLite connection. The separate tunnel origin accepts the protected connector’s configured origin host, which is stored in the owner-only configuration. Stale-edit protection and same-origin validation remain enabled. Gemini runs only on the protected team backend. Private CRM records stay outside provider requests.

The active Quick Tunnel is email-restricted and requires no teammate software. Stop the cloudflared process to close remote access. Restarting that tunnel creates a different hostname. Before connecting any replacement, configure the explicit email allowlist and protected origin host, verify that anonymous requests to the root and API are challenged, and update the owner-only configured public origin. Cloudflare Access with a named tunnel can use a stable subdomain on a domain the team already controls. [Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) · [Named tunnel setup](https://developers.cloudflare.com/tunnel/get-started/)

## Gemini journey drafts

The AI Journey Builder includes a fictional scenario preview. Both team members can generate and reopen Gemini drafts in the shared SQLite database. The current draft preview requires human review of claims, copy, offer, and timing. Campaign approval, timeline editing, and message delivery remain outside this stage.

Set these values in the ignored server-side `.env`:

- `GEMINI_API_KEY` is the key for the unbilled Google AI Studio project.
- `GEMINI_MODEL` defaults to `gemini-3.1-flash-lite`, the currently supported free-tier model.
- `GEMINI_FREE_TIER_CONFIRMED=true` enables generation after you verify the project's billing tier in Google AI Studio. Keep the project on Free tier.
- `GEMINI_MAX_OUTPUT_TOKENS` defaults to 1800 and accepts 700 to 2500.

Run `npm run dev` from the original project directory to load its `.env`. For an offload-free source copy, point `JOURNEYIQ_ENV_FILE` at the absolute path of the original `.env` and run `npm run build && npm run demo:start`. Keep the same team database directory and leave Cloudflare running during Express updates. The standalone private workflow has no AI routes.

The provider receives a bounded payload built from versioned fictional fixtures and validated choices. The scenario uses the segmentation and eligibility services and explicitly granted fixture consent. Actual customer and segment requests are rejected. Generation rejects malformed JSON, unsupported fields, unauthorized channels, invalid offerings, spacing and duration violations, and possible unauthorized commercial claims. These checks cannot establish the truth of all marketing copy. Drafts require human review and the provider has no send or approval tools.

The two teammates share a quota of two attempts per minute and ten attempts per rolling day. A reused request ID returns its existing draft when available. Recent matching submissions are blocked, and provider failures require a manual retry. Quota, credential, timeout, and validation errors are reported separately. There is no mock fallback or paid-provider fallback. [Google Gemini API pricing and data handling](https://ai.google.dev/gemini-api/docs/pricing)

- `npm run gemini:smoke` optionally sends one fictional generation to the locally running Team Workspace after Free-tier confirmation.
- `npm run gemini:usage` reports token metadata, duration, status, and retries from the existing SQLite database. It makes no provider call and excludes mock results.
- `npm run gemini:usage -- 0.25 1.50 0.025 RUNS_PER_USER HOSTING_USD` takes configurable commercial USD prices per million input, output, and cached input tokens, then the expected journeys per user per month and hosting cost. Replace the named arguments with numeric assumptions. Record ten representative successful generations with token metadata before using the estimate. The result separates AI, hosting, total, per-user, and per-journey costs. The numeric price example is Google's published standard Gemini 3.1 Flash-Lite text rate. [Published rates](https://ai.google.dev/gemini-api/docs/pricing)

## Course submission checklist

The rubric allocates 25 points each to the user problem and product case, the working prototype and guardrails, evaluation and real-person testing, and live demonstration and clarity.

- [ ] Working AI product validated with one specific, reachable user
- [ ] Course-template GitHub repository ready for submission
- [ ] Public GitHub Pages Product Page from [docs/index.md](docs/index.md)
- [ ] One-page [INTENT.md](INTENT.md) with measured per-run cost and a monthly AI and hosting projection at 50 users
- [ ] Completed [TEST_LOG.md](TEST_LOG.md) with baseline, five or more checks including an adversarial case, two to three uncoached outside testers, and a real failure fixed and retested
- [ ] Five-minute live demo, 90-second backup video, presentation slides, and an evidence-based readiness decision
- [ ] API keys stored in environment variables
