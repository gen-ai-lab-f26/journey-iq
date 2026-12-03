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
npm run dev        # Start Vite and Express together
npm test           # Run automated foundation checks
npm run typecheck  # Check all TypeScript
npm run build      # Produce frontend/dist
```

Open http://127.0.0.1:5173. Overview checks Express at `/api/health` through the Vite proxy. Express defaults to port 3001 and applies migrations on startup. For overrides, copy `.env.example` to `.env` and set `API_PORT` or `DB_PATH`. Defaults work with no environment file. The current interface uses no API key.

- `frontend/` contains React routes and Tailwind design tokens. Lucide provides icons and Recharts displays recorded customer growth.
- `backend/` contains the Express app, health, workspace, customer, and catalog routes, configuration, and error handling.
- `database/` contains tracked SQL migrations and optional fictional fixtures. Local SQLite defaults to `private-data/journeyiq.sqlite`. Keep private customer files in an ignored directory.
- `shared/` contains common API types and validation. `tests/` contains local automated checks.

The build is a static frontend artifact. A later deployment needs an SPA fallback and a same-origin route to Express for `/api`. The course Product Page in `docs/` is separate.

## Course submission checklist

The rubric allocates 25 points each to the user problem and product case, the working prototype and guardrails, evaluation and real-person testing, and live demonstration and clarity.

- [ ] Working AI product validated with one specific, reachable user
- [ ] Course-template GitHub repository ready for submission
- [ ] Public GitHub Pages Product Page from [docs/index.md](docs/index.md)
- [ ] One-page [INTENT.md](INTENT.md) with measured per-run cost and a monthly AI and hosting projection at 50 users
- [ ] Completed [TEST_LOG.md](TEST_LOG.md) with baseline, five or more checks including an adversarial case, two to three uncoached outside testers, and a real failure fixed and retested
- [ ] Five-minute live demo, 90-second backup video, presentation slides, and an evidence-based readiness decision
- [ ] API keys stored in environment variables
