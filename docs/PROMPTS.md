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

## Prompt 5: ~10:48:53 AM PKT

> setup prisma with our running postgres database. model users, orders, mailboxes, and audit entries. make the idempotency key unique per customer. create the first migration and seed one admin and two customers with hashed passwords. apply the migration, run the seed twice, and check the user counts and roles in postgres. stop there and leave everything unstaged for myreview. tell me which files changed and what you verified.

Result: Prisma 7.10.1 (pg driver adapter, `prisma.config.ts`), schema with users/orders/mailboxes/audit_entries, `@@unique([customerId, idempotencyKey])`, first migration `init` (plus a hand-added CHECK 1..50 on mailbox_count), idempotent upsert seed with bcrypt hashes. Migration applied; seed run twice; verified 1 ADMIN + 2 CUSTOMER and unchanged hashes. Lint, typecheck, build pass. Left unstaged.

---

## Prompt 6: ~10:55:49 AM PKT

> test the shared prisma client from a standalone tsx process, the way our worker will run. import the existing client and use it to run SELECT 1. Also verify the clean-clone setup order in a temporary directory and run npm audit --omit=dev. if a check fails, show me the exact error and the smallest proposed fix before changing the code leave everything unstaged. list any files changed and the actual check results.

Result: standalone tsx `SELECT 1` through `src/server/db.ts` FAILED: `import "server-only"` throws outside Next.js (passes with `--conditions=react-server`, proving the rest works). Clean-clone order (cp .env, npm ci, db:deploy, db:seed, lint, typecheck, build) passed in a temp copy against a throwaway DB. `npm audit --omit=dev` FAILED: 3 high (effect 3.20.0 via prisma CLI, counted as prod because it is an optional peer of @prisma/client). Fixes proposed, not applied. No repo files changed except the logs.

---

## Prompt 7: ~11:00:15 AM PKT

> remove the server-only import from the shared prisma client and remove the package if it's unused. scope the effect 3.22.6 overrride to prisma's config dependency. verify a clean npm ci, then rerurn select 1 from plain tsx without special node flags, the production audit, prisma validation, migraiton and seed checks link, typecheck, and build,. record the actual results in the worklog. leave everything unstagged. tell which files changed and what passed of failed

Result: removed `import "server-only"` from `src/server/db.ts` and the unused `server-only` package; added `overrides: { "@prisma/config": { "effect": "3.22.6" } }`. After a clean `npm ci` every check passed: plain-tsx `SELECT 1`, `npm audit --omit=dev` (0), full audit (0), `prisma validate`, migrate status/deploy, seed x2 (1 ADMIN, 2 CUSTOMER), lint, typecheck, build. Left unstaged.

---

## Prompt 8: ~11:06:40 AM PKT

> build the order state machine as a pure typescript module using the existing order status type. allow PENDING to PROVISIONING, PROVISIONING to ACTIVE or FAILED,  and FAILED back to PENDING. test all 16 status pairs, including same-status attempts. keep database writes and authorization in the service layer. run the tests, link, and typecheck. leave everything unstaged and tell which files changed and which checks passed

Result: pure `src/domain/order/order-state-machine.ts` (type-only import of Prisma `OrderStatus`, no I/O, no auth) with a hand-written 4x4 test matrix in Vitest 5 (22 tests). Bumped `@types/node` to ^24 to satisfy vitest's peer range. Mutation checks found 3 tautological tests, which were fixed. Tests, lint, typecheck pass. Left unstaged.

---

## Prompt 9: ~11:14:16 AM PKT

> build the order creation service and a postgresql integration test. validate the domain, provider, and mailbox count. take the customer id from the caller seperately from the form input. create the pending order, it's mailboxes, and its first audit entry in one transaction. test two simultaneious identical requests from the same customer: both should return the same order ID, with no duplicate mailboxes or audit entries. reject a reused key if the payload changes, and verify two customers can use the same key independently stop before routes and ui run tests, lint, and typecheck. leave everything unstaged and tell me which files changed and what you verified.

Result: order creation service (`src/server/services/order-service.ts`) with zod input validation, caller-supplied `Actor`, repository layer, and one transaction for order + mailboxes + first audit entry; P2002 race recovery for idempotency. PostgreSQL integration tests on a separate `_test` DB (24 tests). 46/46 tests, lint and typecheck pass. Mutation checks: 4 service bugs injected, all caught after adding rollback tests. Left unstaged.

---

## Prompt 10: ~11:23:37 AM PKT

> build the mocked google and microsoft providers and the standalone provisioning worker. claim one pending order atomically and audit the transition in the same transaction. commit the claim before calling the provider. track each mailbox result and preserve successful mailboxes on retry. test two workers competing for one order and verify each mailbox is provisioned once. make success and faiulre deterministic in tests. leave everything unstaged and tell me which files changed and what you verified

Result: provider Strategy (`MailboxProvider`, mocked Google/Microsoft with injectable random/sleep), provisioning service (claim with `FOR UPDATE SKIP LOCKED` + audit in one committed transaction before provider calls, per-mailbox results, guarded finish), admin `retryOrder` that keeps ACTIVE mailboxes, standalone `npm run worker` (`--once`), migration 2 (mailbox attempts/external_id/provisioned_at). 62/62 tests incl. 2 real worker processes; 4 claim/retry mutations caught; lint, typecheck, build pass. Left unstaged.

---

## Prompt 11: ~11:36:55 AM PKT

> add three regress tests for mailboxcount. the boolean true and the array [1] should be rejected without creating an order, mailboxes, or an audit entry. the form string "1" should create an order with one mailbox. run the tests before changing validation so we can see which cases fail. make the smallest fix, then run the full test suite, link, and typecheck. record the before-and-after results in the workog. leave everything unstaged and tell me which files changed and what you verified.

Result: added 3 mailboxCount regression tests. Before the fix: `true` and `[1]` FAILED (each created an order); `"1"` passed. Fix: replaced `z.coerce.number()` with a preprocess that converts only digit-only strings. After: 3/3 pass; full suite 65/65, lint and typecheck pass. Left unstaged.

---
