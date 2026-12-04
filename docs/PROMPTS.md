# Prompts log

Each prompt I gave Claude Code, copied word for word (typos kept), with the time I sent it.
Times are PKT (UTC+5). Session started at 10:30:42 AM PKT on December 4, 2026.

---

## Prompt 1: ~10:30:42 AM PKT (session start)

> I'm building a small internal tool for managing google and micrsoft mailbox orders. customers can create orders and track their own mailboxes admins can see all orders and retry failures. i have four hours for the full assessment.
> For this first step, create only a short claude.md in the repo root we'll use nextjs app router, strict typescripot, prisma and postgre sql with docker compose keep business logic out of the route handlers and UI components
> Capture the rules we need to protect throughout the build. repeating an order submission must be safe. Two workers must never claim the same pending order. Every statu change needs an audit entry, and only failed orders can be retried include the required state machine unit tests and order creation integration test.
> ad a brief reminder to make a small commits and record actuall prompts, mistakes, fixes, manual edits, and time per phase in docs/AI_WORKLOG.md as we go . Stop after creating claude.md tell me which files changes and what you checked in the repo read the pdf also extract your rules from there also
> file name is Full Stack Engineer Test Task Mailbox Order Manager (Next.js + PostgreSQL, built with Claude Code).pdf

Result: `CLAUDE.md` created (file timestamp 10:30:53 AM PKT).

---

## Prompt 2: ~10:37 AM PKT

> create docs/AI_WORKLOG.MD RECORD MY START TIME AS 10:30:42 AM PKT on December 4, 2026 briefly describe how started by setting the project rules, then copy the actual prompt i used to create claude.md from this conversation leave room for later prompts, genuine mistakes and fixes, manual edits, and time per phase with a total. record only what has happened. in claude .md set rules in that exat docs folder create prompts which save my original prompts the also included the prompts before that and after that paste my every prompt there with current timing

Result: `docs/AI_WORKLOG.md` and `docs/PROMPTS.md` created. `CLAUDE.md` updated with the prompt-logging rule.

---

## Prompt 3: ~10:40:07 AM PKT

> setup postgre sql 16 for local development. add docker-compose.yml with a named volume, an .env.example with local defaults, and a .gitignore that excludes.env and keeps .env.example tracked. start the database and verify it with a sql query. stop before scaffolding nextjs or commiting and create .gitignore file also ignore pdfs in it so it didn't track any pdf file in this current repo

Result: added `docker-compose.yml` (Postgres 16, named volume `pgdata`), `.env.example` and `.gitignore` (ignores `.env` and `*.pdf`, keeps `.env.example`). Started the DB and ran `SELECT version();` → PostgreSQL 16.16. Did not scaffold Next.js or commit.

---

## Prompt 4: ~10:43:42 AM PKT

> setup next.js app router in this repo with npm, strict typescript, tailwind, and eslint. preserve the existing docker setup and docs. run lint, typecheck and a product build. leave the changes unstaged so i can review and commit them myself. tell which files changed and which checks passed

Result: scaffolded Next.js 16.5 (App Router, `src/`, TypeScript strict + `noUncheckedIndexedAccess`, Tailwind v4, ESLint) via create-next-app in a scratch dir, then copied into the repo without overwriting existing files; merged `.gitignore`. Added `typecheck` script. Lint, typecheck and production build pass. Left unstaged.

---
