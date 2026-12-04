# Operating cost estimate for 50 users

USD estimates as of December 4, 2026. The prototype uses the confirmed Gemini Free tier and an ngrok free tunnel on an existing Mac. The recorded requests incurred no configured paid usage. This estimate excludes the Mac, Internet service, operator time, tax, and any steady-state bandwidth overages. No hosting or API credits were purchased.

The SQLite metadata snapshot contained five metered Gemini 3.1 Flash-Lite attempts, four accepted and one rejected by validation. Totals were **1,542 input tokens, 2,862 output tokens, and zero retries**. Cached and thinking counts were unavailable. The preliminary estimate treats those unknown counts as zero and could understate costs. Four successful drafts are below the ten-run representative target. Re-run `npm run gemini:usage` after additional authorized free-tier tests.

| Commercial text rate | USD per million tokens |
| --- | ---: |
| Input | 0.25 |
| Output, including thinking | 1.50 |
| Cached input | 0.025 |

`(1542 × 0.25 + 2862 × 1.50) / 1,000,000 ÷ 4 = $0.001170` per successful draft, including the observed rejected attempt. This is a pricing calculation and not a bill. [Google Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

For a hosted single-workspace pilot, assume one Render Starter service at $7.00 and 1 GB of disk-backed SQLite storage at $0.25 per month. Database compute is included in the service estimate because SQLite is embedded. Off-site backups, traffic above included transfer, and redundancy are outside this estimate. Fifty-user capacity has not been load-tested. [Render pricing](https://render.com/pricing) · [Persistent disks](https://render.com/docs/disks)

| Scenario | Drafts per user per month | Total drafts | Est. AI | Compute | SQLite disk | Est. total | Est. per user |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Low | 2 | 100 | $0.12 | $7.00 | $0.25 | $7.37 | $0.15 |
| Expected | 10 | 500 | $0.58 | $7.00 | $0.25 | $7.83 | $0.16 |
| High | 40 | 2,000 | $2.34 | $7.00 | $0.25 | $9.59 | $0.19 |

Monthly volumes are assumptions for a commercial pilot. The current demo keeps its shared free-tier rate limits. Before committing to a pilot, measure ten representative successes and failures, storage growth, and traffic, then replace these assumptions.
