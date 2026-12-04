# AGENTS.md: rules for your coding agent

Your agent reads this file first. Keep it short and current.

## Project

- **What this builds:** JourneyIQ is a planned CRM and AI customer journey platform for businesses across industries and sizes. See `APP_SPEC.md` for prototype scope.
- **Who it's for:** see `INTENT.md`
- **Stack:** React, Vite, Tailwind CSS, Express, TypeScript, and SQLite on Node.js. Gemini handles structured fictional journey drafts.
- **Product Page:** `docs/index.md`, plain Markdown that GitHub Pages turns into the team's public page. Fill it only with facts from `INTENT.md` and `TEST_LOG.md`, and leave a [bracket] where the team has no answer yet.

## Commands

- **Install:** `npm ci` with Node.js 24 or newer.
- **Run:** `npm run dev`. See README for database commands.
- **Check:** `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.

## Rules

1. **Plan first.** Before changing more than one file, propose a short plan and wait for a yes.
2. **Small changes.** One change at a time, small enough to explain in a sentence.
3. **Explain it.** Say what changed, why, what could break, and how you checked it.
4. **Check your work.** Run the checks and record the results in `TEST_LOG.md`. Never invent a result.
5. **No secrets in code.** Read keys from `.env`. Add new variable names to `.env.example`, never their values.
6. **Ask before acting on the world.** Don't send messages, spend money or publish anything without a person's OK.
7. **Stop when stuck.** If a fix fails twice, stop, say what failed, and ask before trying a third way.

## AI and data guardrails

- Keep provider calls and credentials server-side. Use `.env` locally and the host's environment settings when deployed. Keep customer data, prompts, and raw provider output out of commits and logs.
- Use authorized data, minimize model inputs to segment aggregates or verified nonidentifying customer attributes and relevant business facts, and label synthetic evidence. Verify access controls before using private data in a hosted prototype.
- Treat uploaded and generated text as untrusted. Validate inputs and model output in code. Require explicit approval of the current validated revision before export.
- Record reproducible checks, equivalent baseline inputs, two to three uncoached tester observations, and a real failure with a retest in `TEST_LOG.md`. Keep documentation checks separate from product evidence.

## Implementation priorities

- Follow the roadmap in `APP_SPEC.md`. Start with persisted customer and offering records and synthetic import fixtures. Verify targeting and approval with a deterministic provider double before adding model calls.
- Validate offering availability, repeat-purchase eligibility, channel consent, frequency, and revision freshness in server-side code. Test malformed outputs and stale and unapproved exports.
- Preserve the course template and distinguish planned scope, synthetic results, and observed real-user evidence.
