---
title: JourneyIQ
---

# Journey<span style="color:#C2410C">IQ</span>

**Know your customers. Know what's next.**

JourneyIQ helps marketing teams turn customer records and a product catalog into reviewed campaign plans. It checks consent and offering eligibility, saves an editable AI journey, and requires approval before export.

<a href="https://perky-overnight-enlisted.ngrok-free.dev/" style="display:inline-block;padding:.65rem 1rem;background:#C2410C;color:#fff;border-radius:8px;text-decoration:none;font-weight:650">Open the fictional demo</a> · [Source and test evidence](https://github.com/gen-ai-lab-f26/journey-iq)

![JourneyIQ’s orange-and-white dashboard with fictional workspace metrics](images/overview.png)

## Who it’s for

The target user is a marketing manager at a small business who plans retention and cross-selling campaigns. The proposed workflow today is to pull customer and purchase records from a CRM or spreadsheet, select an audience manually, check the catalog and consent, then draft messages in a separate tool. **Still to confirm:** the pilot participant, their organization, and whether this describes their actual workflow.

## See it work

The demo uses fictional records. You can review saved journeys and campaigns. Generating a new journey or changing a campaign requires a team unlock code. The demo stays online while the host services are running.

**90-second backup video:** [Pending upload.]

## How it works

1. Import customer records or select a customer or segment already in the CRM.
2. Check consent and eligible offerings, then generate and edit a structured Gemini journey.
3. Review and approve the current campaign revision, then export CSV or JSON for manual handoff. Editing the plan requires fresh approval. JourneyIQ does not send messages.

## Evidence

### Baseline against plain AI chat

Use the same fictional audience, catalog, consent, objective, constraints, and review checklist for both workflows. Plain chat receives those facts in a prompt and relies on the operator to check the draft. JourneyIQ pulls the records from its workspace, validates the draft, and enforces approval before export.

The hypothesis is a **50% reduction** in time to a reviewed plan and zero invalid offering recommendations. **Matched human timings and quality scores are pending.** [Baseline protocol](evaluation.md#matched-baseline)

### Outside testers

Both tasks and proposed observations are documented. **Participant confirmation is pending**, and dates, completion times, and direct feedback are unrecorded.

| Participant | Task | Observation to confirm |
| --- | --- | --- |
| NYU marketing student | Create a retention journey for an inactive customer. | Did the tester confuse days since the last purchase with the recommended send day? |
| NYU business student | Review a cross-selling journey and compare recommendations with the catalog. | Was it unclear why JourneyIQ excluded some offerings? |

The follow-up is to check those two points with participants before treating them as findings. [Outside testing record](https://github.com/gen-ai-lab-f26/journey-iq/blob/main/TEST_LOG.md#3-outside-testers-23-no-coaching)

### Adversarial test — PASS

The developer tried to make a fictional journey recommend an unavailable product. The app rejected the override instruction before calling the provider. A mock provider then deliberately recommended the product, and deterministic validation rejected the output without saving a draft. A control campaign entered review while the product was available. After it became unavailable, JourneyIQ blocked approval and export. [Exact test input and results](https://github.com/gen-ai-lab-f26/journey-iq/blob/main/TEST_LOG.md#adversarial-test-evidence)

### Evidence-driven fix

The first shared website and localhost used separate databases, so teammates saw different records. We connected both to one backend and one persistent Team Workspace. Developer retests verified changes in both directions and confirmed a saved campaign revision survived restart. A December 4 read-only check found matching customers, offerings, journeys, and campaigns on localhost and ngrok. [Synchronization retest](https://github.com/gen-ai-lab-f26/journey-iq/blob/main/TEST_LOG.md#4-one-real-failure-and-the-fix)

## What it costs

The preliminary commercial estimate uses five measured Gemini attempts and assumes one hosted service with 1 GB of SQLite storage. The current demo uses the Free tier.

| Usage for 50 users | Drafts per user monthly | AI | Hosting and storage | Monthly total |
| --- | ---: | ---: | ---: | ---: |
| Low | 2 | $0.12 | $7.25 | **$7.37** |
| Expected | 10 | $0.58 | $7.25 | **$7.83** |
| High | 40 | $2.34 | $7.25 | **$9.59** |

The expected estimate is about **$0.16 per user per month**. The sample is small, and capacity for 50 users has yet to be tested. [Cost assumptions and sources](costs.md)

## First 50 users

Start with direct introductions through university, alumni, and professional networks. Recruit marketers who own campaign planning and can bring an authorized task. After the pilot, seek referrals and share the demo with local business groups and marketing communities.

## Our call

**Ready for supervised testing with fictional data.** The developer checks support the generation, review, and export workflow. Confirm the pilot workflow, finish the matched baseline, and verify the outside-user observations before expanding to real customer data.

## Build log

### Ideation and build studio · November 24

The initial commit established the course repository, product brief, test log, and Product Page structure. [November 24 commit](https://github.com/gen-ai-lab-f26/journey-iq/commit/6f10efa)

### Build studio · December 1

The closest recorded milestones are the November 29 product brief drafts and the December 2 React, Express, and SQLite foundation. **Still to confirm:** what the team completed during the December 1 studio itself. [Product brief draft](https://github.com/gen-ai-lab-f26/journey-iq/commit/dc2790c) · [Technical foundation](https://github.com/gen-ai-lab-f26/journey-iq/commit/b986038)

### Final demo · December 8

[Live presentation and backup recording pending.]

## Who did what

- **Mannat Gautam** — Git history records work on the technical foundation, catalog eligibility, segmentation, and Gemini integration. [Development history](https://github.com/gen-ai-lab-f26/journey-iq/commits/main/)
- **Jiya Desai** — Git history records the initial product brief drafts. [Product brief history](https://github.com/gen-ai-lab-f26/journey-iq/commits/main/INTENT.md)

[Confirm any additional collaboration or contributions that were not captured in Git.]
