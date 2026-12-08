# INTENT.md: one-page product brief

**Product:** JourneyIQ · **Team:** Mannat Gautam, Jiya Desai · **Product Page:** https://gen-ai-lab-f26.github.io/journey-iq/

## 1. Who is it for?

JourneyIQ serves customer-facing teams and business owners across industries and sizes. The course pilot focuses on one reachable marketing professional who plans personalized campaigns. **Evidence gap:** the pilot participant, organization, and first-hand workflow are unrecorded.

## 2. Their workflow today, and with your product

- **Before (hypothesis):** The operator pulls records from a CRM, spreadsheet, or commerce tool, picks an audience by hand, and drafts messages using separate business reference material. Confirm the actual workflow with the pilot user.
- **After (fictional prototype):** Import a CSV or add customers, choose a customer or rule-based segment, select eligible offerings, generate a journey, review validation and edit the draft, then approve and export the campaign plan.

## 3. Your core claim

JourneyIQ aims to cut campaign preparation time by 50% versus plain AI chat while blocking invalid offering recommendations. In one matched seven-day retention task, plain AI chat took approximately 4 minutes and JourneyIQ took approximately 2 minutes, a reduction of about 50%. Further testing is needed across customers and objectives. [Baseline comparison](TEST_LOG.md#1-baseline)

## 4. Why use JourneyIQ alongside a plain AI chat?

JourneyIQ retains customer and catalog records and applies repeatable segmentation rules. The Journey Builder generates and edits Gemini drafts for approved fictional CRM audiences, using deterministic validation and revalidation. Private audiences remain outside provider access. Human approval is required before export. Compare both workflows on the same task and inputs.

## 5. Where a person checks the AI

The marketer verifies audience, offer, claims, message, and timing, corrects issues, and approves the validated revision before export. The prototype exports campaign plans for manual handoff.

## 6. What it costs

Preliminary expected commercial estimate for 50 users is **$7.83/month ($0.16 per user)** at ten drafts per user, split into $0.58 AI and $7.25 hosting and SQLite storage. Low and high estimates are $7.37 and $9.59. The current project uses Free-tier Gemini and ngrok. Five measured attempts and four successful drafts inform the estimate. The ten-run target and capacity test are pending. [Assumptions and sources](docs/costs.md)

## 7. Your first 50 users

Start with direct introductions through university, alumni, and professional networks. Recruit operators who own campaign planning and can export customer records. After testing the pilot workflow, seek referrals and share the demo through local business groups and relevant professional communities.

## 8. Not building yet

The prototype is suitable for controlled fictional-data pilots. Future scope includes live delivery, CRM integrations, multi-tenancy, enterprise authentication, billing, and complex automation.

## 9. Riskiest assumption

An operator can supply authorized records with the fields needed to build a useful audience. Confirm the pilot user's data format, available fields, and permission to use the data before building importer support beyond the proposed schema.
