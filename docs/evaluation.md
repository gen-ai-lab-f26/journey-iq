# Evaluation protocol

## Matched baseline

Use the built-in **Sample Rowan** customer in the fictional Team Workspace. Before each round, record the actual calculated lifecycle, completed-purchase count, purchase-recency band, interaction count, channels with granted consent, eligible sample offering types, approved minimum gap, and missing fields from the Journey Builder. Use the same snapshot for both workflows. The set-up migration supplies a returning fictional customer with a recorded digital guide purchase, email consent, and a complementary planning service. The guide is non-repeatable. Catalog and rule changes may alter the result, so check the snapshot before running.

Use retention, email, a 14-day duration, helpful tone, and the displayed minimum gap or three days if the displayed minimum is lower. Use no additional campaign instruction. The expected output is a reviewed plan with two or three steps and fields for day, channel, subject, body, eligible offering, reasoning, and follow-up. Use the local first-name placeholder in both workflows. Never enter private records or credentials into an evaluation prompt.

### Plain-chat prompt

> Draft a retention campaign for one fictional returning customer using the facts below. Use email only and schedule two or three steps within 14 days, at least [same minimum gap] days apart. Use a helpful tone. Only recommend the listed eligible offerings. Avoid inventing customer facts, savings, or new offerings. Use {{first_name}} as a local placeholder. Provide an audience summary, strategy, next action, assumptions, warnings, and a structured table with day, subject, message, offering, rationale and follow-up. Here are the verified facts and missing fields: [paste the same privacy-safe snapshot from JourneyIQ].

Use Gemini 3.1 Flash-Lite in plain chat if available and record the model and interface. If the interface uses another model, document the difference. No plug-ins, automatic audience lookup, or hidden additional data in either condition. A reviewer in both workflows checks the same seven campaign review fields. Plain chat may export by saving or copying its reviewed table to a file. Stop timing when a reviewer has approved a plan and a shareable file is ready. Start when the operator sees the matched task and snapshot. Counterbalance order across operators where feasible. Record generation wait separately and count manual actions such as copying context, corrections, and downloads.

| Operator ID | Order | Workflow/model | Reviewed plan time | Generation wait | Manual actions | Invalid offerings | Unsupported claims | Missing required fields | Edits | Rule violations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pending | Pending | Pending | | | | | | | | |

The proposed 50% time reduction and zero invalid recommendations are hypotheses. Record whether each run met the rubric before comparing time. Do not count a rejected or incomplete draft as a reviewed campaign.

## Uncoached outside testing

Recruit two or three people outside the project team, ideally with marketing or customer-facing work. Use only the approved fictional workspace. Inspect the workspace before inviting anyone. Give access on a supervised host browser or in a pre-unlocked browser session. Keep team unlock codes private. If sharing the public site for a scheduled session, use a fictional-only workspace and end access when the session concludes if needed. Verify that the session can generate and export one plan before timing. Confirm participant consent and use pseudonyms in notes.

**Task to read verbatim**

> A fictional customer bought a digital guide and has consented to email. Prepare a 14-day retention campaign for that customer. Check that the recommendation matches the records and eligibility rules. Review and approve the plan, then save an export you could hand to a colleague. Tell us what you expect to happen as you work.

Do not name navigation items or steps. If asked for help, record the request before responding. Ask afterward what felt unclear or what they would do differently. Keep observation separate from interpretation. Record any interruptions, including quota or tunnel delays.

| Tester ID and relevant background | Task | Time | Completed? | Observed actions, confusion, errors, help requests | Feedback in their words | Interpretation | Proposed fix | Retest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Pending 1 | Retention plan | | | | | | | |
| Pending 2 | Retention plan | | | | | | | |
| Pending 3, if recruited | Retention plan | | | | | | | |

No outside sessions or operator timings have been recorded yet.
