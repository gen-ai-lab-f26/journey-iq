# AGENTS.md: rules for your coding agent

Your agent reads this file first. Keep it short and current.

## Project

- **What this builds:** JourneyIQ is a planned CRM and AI customer journey platform for businesses across industries and sizes. See `APP_SPEC.md` for prototype scope.
- **Who it's for:** see `INTENT.md`
- **Stack:** React, Vite, Tailwind CSS, Express, TypeScript, and SQLite on Node.js. OpenRouter is planned.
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
6. **Ask before acting on the world.** Don't send messages, spend money or publish