---
title: JourneyIQ
---

# Journey<span style="color:#C2410C">IQ</span>

**Know your customers. Know what's next.**

JourneyIQ helps marketing teams turn customer records and a product catalog into reviewed campaign plans. It checks consent and offering eligibility, saves an editable AI journey, and requires approval before export.

<a href="https://perky-overnight-enlisted.ngrok-free.dev/" style="display:inline-block;padding:.65rem 1rem;background:#C2410C;color:#fff;border-radius:8px;text-decoration:none;font-weight:650">Open the fictional demo</a> · [Source and test evidence](https://github.com/gen-ai-lab-f26/journey-iq)

![JourneyIQ’s orange-and-white dashboard with fictional workspace metrics](images/overview.png)

## Who it’s for

The intended pilot user is a marketing manager planning retention and cross-selling campaigns. The proposed workflow starts with pulling CRM or spreadsheet records, choosing an audience, checking purchases, consent, and the catalog, and drafting in a separate tool. JourneyIQ brings those steps into one reviewed workflow. **Evidence gap:** the participant, organization, and first-hand account of their workflow and pain points are unrecorded.

## See it work

The demo uses fictional records. You can review saved journeys and campaigns. Generating a new journey or changing a campaign requires a team unlock code. The demo stays online while the host services are running.

**Captioned backup demo · 1 min 26 sec**

<video controls preload="none" playsinline style="width:100%;max-width:900px">
  <source src="journeyiq-demo.mp4" type="video/mp4">
</video>

[Open the captioned demo video](journeyiq-demo.mp4).

## How it works

1. Import customer records or select a customer or segment already in the CRM.
2. Check consent and eligible offerings, then generate and edit a structured Gemini journey.
3. Review and approve the current campaign revision, then export CSV or JSON for manual handoff. Editing the plan requires fresh approval. JourneyIQ does not send messages.

## Evidence

### Baseline against plain AI chat

In one matched comparison, we prepared a personalized seven-day retention campaign for an inactive customer using the same privacy-safe customer information, catalog, consent, and business rules in both tools. **Preparation took approximately 4 minutes with plain AI chat and 2 minutes with JourneyIQ, about 50% less time.**

| Step | Plain AI chat | JourneyIQ |
| --- | --- | --- |
| Preparation time | Approximately 4 minutes | Approximately 2 minutes |
| Data entry | Paste relevant CRM facts into the prompt. | Import records and select a saved customer or segment. |
| Customer intelligence | Supply purchase history and audience context manually. | Show recorded history, consent, and missing information. |
| Offering eligibility | Compare suggestions against the catalog and business rules. | Check eligibility before generation, approval, and export. |
| Consent | Enter consent facts and check the suggested channel. | Block channels without verified consent for the intended recipients. |
| Campaign preparation | Transfer the response into a plan and edit it. | Edit the generated timeline and export an approved plan. |
| Human oversight | Review the response and decide when it is ready. | Approve the validated revision. Editing requires fresh approval. |

JourneyIQ reused the customer record, purchase history, and catalog. The plain AI chat workflow required entering that context and checking the recommendations manually. The timings are approximate and reflect one task. More comparisons across customers and objectives are needed. [Completed comparison](https://github.com/gen-ai-lab-f26/journey-iq/blob/main/TEST_LOG.md#1-baseline)

### Outside testers

Two NYU tasks are documented. Participant confirmation, session dates, completion times, and direct feedback are unrecorded.

| Participant | Task | Observation to confirm | Suggested improvement |
| --- | --- | --- | --- |
| NYU marketing student | Create a retention journey for an inactive customer. | The tester may have navigated independently but confused days since purchase with the next send day. | Label past activity and future send timing separately. |
| NYU business student | Prepare a cross-selling journey using customer purchase history and the catalog. | The tester may have found the builder easy to navigate but been unsure why some offerings were excluded. | Explain why offerings are included or excluded. |

[Outside testing record](https://github.com/gen-ai-lab-f26/journey-iq/blob/main/TEST_LOG.md#3-outside-testers-23-no-coaching)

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

The proposed first 50 users are 10 from existing contacts, 20 through NYU and professional networks, and 20 through referrals and small-business outreach. Start with marketers who plan campaigns and can bring an authorized task to a controlled pilot.

## Our call

**Suitable for controlled pilot testing with fictional data.** Developer checks support generation, review, and export. The demo depends on the host services, has free-tier Gemini limits, and requires human review of claims and copy. Campaign plans export for manual handoff. Using real customer data requires a separate privacy and access review.

## Build log

### Ideation and build studio · November 24

The initial commit established the course repository, product brief, test log, and Product Page structure. [November 24 commit](https://github.com/gen-ai-lab-f26/journey-iq/commit/6f10efa)

### Build studio · December 1

The closest recorded milestones are the November 29 product brief drafts and the December 2 React, Express, and SQLite foundation. **Still to confirm:** what the team completed during the December 1 studio itself. [Product brief draft](https://github.com/gen-ai-lab-f26/journey-iq/commit/dc2790c) · [Technical foundation](https://github.com/gen-ai-lab-f26/journey-iq/commit/b986038)

### Final demo · December 8

Course final demo date. The backup video link is listed under See it work.

## Who did what

- **Mannat Gautam** developed the JourneyIQ website.
- **Jiya Desai** modified customer records and generated journeys for those customers. Git also records her initial product brief drafts. [Product brief history](https://github.com/gen-ai-lab-f26/journey-iq/commits/main/INTENT.md)
