# JourneyIQ

**Know your customers. Know what's next.**

JourneyIQ helps customer-facing teams turn stored customer and catalog records into reviewed marketing campaign plans. The course pilot focuses on a marketing professional who plans personalized campaigns. **Participant and organization** [pending confirmation].

## See it work

- [Shared fictional demo](https://perky-overnight-enlisted.ngrok-free.dev/)
- [Repository](https://github.com/gen-ai-lab-f26/journey-iq)

## How it works

1. Add customers or map a CRM CSV into persistent records.
2. Select an approved fictional audience and check its consent and offering eligibility.
3. Generate a structured Gemini draft, review the steps, and edit the plan.
4. Approve the current validated campaign revision and export it for manual handoff.

## Evidence

JourneyIQ’s proposed targets are a 50% reduction in time to a reviewed campaign plan versus plain AI chat and zero invalid offering recommendations. A matched human baseline is [pending]. Outside-user observations are [pending]. Developer checks have verified CSV compatibility, shared persistence, structured generation, and deterministic consent and offering checks. During testing, a flexible CSV mapper replaced exact template-header matching and was retested with CRM-style fixtures.

## Costs and scope

The preliminary expected estimate for 50 users is **$7.83 per month** assuming 10 successful drafts per user per month and one small service with 1 GB of persistent storage. The prototype uses a confirmed Free-tier Gemini project. The estimate uses a small measured token sample and does not establish 50-user capacity.

The current app supports a shared fictional CRM workspace and produces plans for human review. [Pilot readiness decision after outside testing.]

### Outside testers

[Uncoached sessions and observations pending.]

### What broke, and what we changed

The first importer required exact template headers. JourneyIQ now previews inferred column mappings and lets operators correct them. Synthetic CRM exports with different headers and quoted values passed retesting.

## Our call

Proceed with a supervised fictional-workspace evaluation. [Readiness decision after the matched baseline and outside sessions.]

## Build log

### Ideation & build studio · November 24

[Team entry pending.]

### Build studio · December 1

[Team entry pending.]

### Final demo · December 8

[Live presentation, backup recording link, and final decision.]

## Who did what

**Team:** Mannat Gautam and Jiya Desai. [Confirm individual contributions before publishing.]
