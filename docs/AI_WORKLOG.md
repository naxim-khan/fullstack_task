# AI Worklog

**Start:** 10:30:42 AM PKT, December 4, 2026
**Tool:** Claude Code CLI only
**Full prompt log:** [`docs/PROMPTS.md`](./PROMPTS.md) has every prompt, word for word, with its time.

## Planning approach

I started by setting the project rules before writing any code. I asked Claude Code to read the task PDF and to write a short `CLAUDE.md` in the repo root. That file fixes the stack (Next.js App Router, strict TypeScript, Prisma, PostgreSQL through Docker Compose) and the layering rule: no business logic in route handlers or UI. It also records the invariants to protect for the whole build: idempotent order creation, no double claiming by workers, an audit entry for every status change, and retry only from FAILED. It lists the required tests as well. I told Claude to stop after this step so I could review the rules first.

## Key prompts

### 1. Setting the project rules (created `CLAUDE.md`)

> I'm building a small internal tool for managing google and micrsoft mailbox orders. customers can create orders and track their own mailboxes admins can see all orders and retry failures. i have four hours for the full assessment.
> For this first step, create only a short claude.md in the repo root we'll use nextjs app router, strict typescripot, prisma and postgre sql with docker compose keep business logic out of the route handlers and UI components
> Capture the rules we need to protect throughout the build. repeating an order submission must be safe. Two workers must never claim the same pending order. Every statu change needs an audit entry, and only failed orders can be retried include the required state machine unit tests and order creation integration test.
> ad a brief reminder to make a small commits and record actuall prompts, mistakes, fixes, manual edits, and time per phase in docs/AI_WORKLOG.md as we go . Stop after creating claude.md tell me which files changes and what you checked in the repo read the pdf also extract your rules from there also
> file name is Full Stack Engineer Test Task Mailbox Order Manager (Next.js + PostgreSQL, built with Claude Code).pdf

### 2.
_(to be added)_

### 3.
_(to be added)_

## Times Claude Code was wrong, and how I fixed it

1. **Typecheck script failed on a clean tree (Phase 2).** Claude added `"typecheck": "tsc --noEmit"`, which failed with `Cannot find name 'LayoutProps'` because Next 16's route types in `.next/types` only exist after a build or `next typegen`. Fix: changed the script to `next typegen && tsc --noEmit` and re-verified after deleting `.next`.

## Manual edits

_None yet._

## Time per phase

| Phase | Start (PKT) | End (PKT) | Duration |
|---|---|---|---|
| 0. Project rules (`CLAUDE.md`, worklog, prompt log) | 10:30:42 AM | 10:40:07 AM | ~9 min |
| 1. Local Postgres 16 (Docker Compose, env, gitignore) | 10:40:07 AM | 10:43:42 AM | ~4 min |
| 2. Next.js scaffold (App Router, strict TS, Tailwind, ESLint) | 10:43:42 AM | _in progress_ | _n/a_ |

**Total:** _in progress_
