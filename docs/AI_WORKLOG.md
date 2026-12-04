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
2. **Shared Prisma client could not load in the worker (Phase 3, found in Phase 4).** Claude put `import "server-only"` in `src/server/db.ts`. That guard throws in any plain Node/tsx process, so the standalone worker would crash on startup with `This module cannot be imported from a Client Component module`. Lint, typecheck and build all passed, so only running it outside Next.js exposed the bug. Fix (Phase 5, approved by me): removed the import and the unused `server-only` package. Plain `npx tsx` now returns `SELECT 1 -> [ { ok: 1 } ]`.
3. **Claude's own check harness was wrong twice (Phase 4).** Its first `SELECT 1` script used top-level `await` from a scratch directory (tsx compiled it as CJS), and the second could not resolve `dotenv` from outside the repo. Fix: wrapped the check in `main()` and ran it from a temporary file in the repo root, deleted afterwards.
4. **Claude called the Prisma audit finding dev-only, which was wrong (Phase 3, found in Phase 4).** `npm audit --omit=dev` still failed with 3 high (`effect` 3.20.0, GHSA-7589-6fvf-x4pw). `prisma` is an optional peer of `@prisma/client`, so npm counts it as a production dependency. Fix (Phase 5): a scoped override `"overrides": { "@prisma/config": { "effect": "3.22.6" } }`. Both audits now report 0 vulnerabilities, and the Prisma CLI still validates, migrates and seeds.

5. **Three state-machine tests could never fail (Phase 6).** Claude's tests "allows exactly four transitions", "only FAILED can go back to PENDING" and "ACTIVE is terminal" filtered the hand-written `EXPECTED` table instead of calling `canTransition`, so they passed whatever the implementation did. A mutation check exposed it: adding an illegal `FAILED -> PROVISIONING` failed only 1 test. Fix: those tests now call `canTransition`. The same mutation now fails 2 tests, and adding `ACTIVE -> PENDING` fails 5.

6. **First integration tests did not prove the single transaction (Phase 7).** All 22 passed even with the audit insert moved outside the transaction (a mutation check). Nothing in them made a later insert fail, so atomicity was never exercised. Fix: added tests that install a temporary `BEFORE INSERT` trigger on `mailboxes` or `audit_entries` that raises an error, then assert 0 orders, 0 mailboxes and 0 audit rows remain. Moving either insert out of the transaction now fails a test.
7. **Vitest config imported a TS helper (Phase 7).** Vite warned that the config loads `tests/integration/test-db.ts` as CJS without an extension. Fix: removed the import from the config. Global setup now `provide`s the test DB URL, and a `setupFiles` entry `inject`s it into `process.env.DATABASE_URL` before tests import `src/server/db.ts`.

8. **Lost-update bug in the provisioned count (Phase 8).** Claude wrote `provisioned += await recordMailboxSuccess(...)` inside `Promise.all`. JS reads `provisioned` before the `await`, so parallel mailboxes in a batch overwrote each other. The worker reported `provisioned: 1` for 2 successes. The DB rows were correct; only the returned outcome was wrong. Caught by the deterministic failure test. Fix: await into a local, then add.
9. **Typecheck failed on a test after the code typechecked (Phase 8).** `createMockProviders(env: NodeJS.ProcessEnv)` rejected plain objects in the unit test, because Next's types make `NODE_ENV` required on `ProcessEnv`. Claude had run typecheck before writing the test, so this only showed up in the final check. Fix: the parameter type is now `Readonly<Record<string, string | undefined>>`.

10. **`z.coerce.number()` accepted booleans and arrays (Phase 7, found in Phase 9).** Claude used coercion so form strings like `"5"` would work. But coercion calls `Number(value)`, and `Number(true)` and `Number([1])` are both `1`, so `mailboxCount: true` or `[1]` created a real 1-mailbox order. My earlier validation tests only tried numbers and non-numeric strings, so they missed it. Fix: `z.preprocess` that converts only digit-only strings, followed by a strict `z.number()`.

## Verification results

### Phase 9 (~11:37 AM PKT): mailboxCount type regressions

Three new integration tests in `tests/integration/create-order.test.ts` > "mailboxCount type regressions":

| Case | Before fix (`z.coerce.number()`) | After fix (digit-string preprocess) |
|---|---|---|
| `mailboxCount: true` → reject, write nothing | ❌ failed: `expected { order: {…}, created: true } to be an instance of ValidationError` | ✅ passed |
| `mailboxCount: [1]` → reject, write nothing | ❌ failed: same, an order was created | ✅ passed |
| `mailboxCount: "1"` → 1 order, 1 mailbox, 1 audit | ✅ passed | ✅ passed |

Before: `Tests 2 failed | 1 passed`. After: `Tests 3 passed`.

| Check | Result |
|---|---|
| Full suite `npm test` | ✅ 4 files, 65 tests (62 previous + 3 new) |
| `npm run lint` | ✅ exit 0 |
| `npm run typecheck` | ✅ exit 0 |

### Phase 8 (~11:30 AM PKT): providers, worker, retry

| Check | Command | Result |
|---|---|---|
| All tests | `npm test` | ✅ 4 files, 62 tests (27 unit, 35 integration) |
| Two workers, one order | integration | ✅ one claims; provider called once per mailbox (3 calls); 3 audit rows |
| SKIP LOCKED | integration (row held in open tx) | ✅ second worker gets `null` in < 2 s, no waiting; order claimable exactly once afterwards |
| 4 workers × 5 orders | integration | ✅ 15 provider calls, each address once; 1 claim audit per order; all mailboxes `attempts = 1` |
| Claim committed before provider call | integration (read from pool inside provider) | ✅ provider saw `PROVISIONING`, `claimedBy`, 1 claim audit |
| Deterministic failure | integration (scripted provider) | ✅ order FAILED, per-mailbox status/error/attempts, `lastError` set, audit trail |
| Retry keeps successes | integration | ✅ only `mailbox02` re-sent; mailbox01/03 keep `externalId`, `provisionedAt`, `attempts = 1`; full 6-step audit trail |
| Retry rules | integration | ✅ customer → Forbidden; PENDING/ACTIVE → InvalidTransition; unknown id → NotFound; 2 concurrent retries → 1 succeeds |
| Provider throws / lost claim | integration | ✅ mailbox FAILED / `LostClaimError` with no finish audit |
| Two real worker processes | `npx tsx src/worker/main.ts --once` ×2 | ✅ 6 orders ACTIVE, 12 mailboxes `attempts = 1`, each order claimed once |
| Mutation M1: drop SKIP LOCKED | temporary edit | ✅ caught (SKIP LOCKED test blocked 10 s and failed) |
| Mutation M2: no row lock | temporary edit, 3 runs | ✅ caught every run (4-5 tests failed, incl. both multi-worker tests) |
| Mutation M3: re-provision ACTIVE on retry | temporary edit | ✅ caught |
| Mutation M4: finish ignores claim owner | temporary edit | ✅ caught |
| Flakiness | integration ×5 | ✅ 35/35 each run |
| Worker smoke vs dev DB (0 orders) | `npm run worker -- --once` | ✅ started, stopped, exit 0 |
| Migrations | `prisma migrate status` | ✅ 2 migrations, dev and test DBs up to date |
| Lint / typecheck / build | | ✅ / ✅ (after fix 9) / ✅ |

### Phase 7 (~11:18 AM PKT): order creation service + integration tests

| Check | Command | Result |
|---|---|---|
| All tests | `npm test` | ✅ 2 files, 46 tests (22 unit, 24 integration) |
| 2 simultaneous identical requests | integration | ✅ same order id; one `created: true`; 2 transactions opened (real race); 1 order, 3 mailboxes, 1 audit |
| 10 simultaneous identical requests | integration | ✅ 1 order, 3 mailboxes, 1 audit |
| Reused key, changed domain/provider/count | integration | ✅ `IdempotencyConflictError` with existing id; nothing written |
| Same key, simultaneous different payloads | integration | ✅ one fulfilled, one conflict, 1 order |
| Two customers, same key | integration | ✅ two orders, 3 + 2 mailboxes, 2 audits |
| Smuggled `customerId` in form input | integration | ✅ ignored; order owned by caller |
| Validation (10 bad inputs), boundaries 1 and 50 | integration | ✅ `ValidationError` with field path, nothing written; 1 and 50 accepted |
| Admin creating an order | integration | ✅ `ForbiddenError` |
| Rollback on mailbox or audit insert failure | integration (temporary trigger) | ✅ 0/0/0 rows; key reusable afterwards; no leftover triggers |
| Flakiness | integration ×5 | ✅ 5/5 runs passed |
| Mutation A: no P2002 recovery | temporary edit | ✅ caught (3 failed) |
| Mutation B: ignore payload on replay | temporary edit | ✅ caught (4 failed) |
| Mutation C: audit outside transaction | temporary edit | ❌ not caught at first → ✅ caught after adding rollback tests |
| Mutation D: mailboxes outside transaction | temporary edit | ✅ caught (rollback test) |
| Dev DB untouched | `psql mailbox_orders` | ✅ users 3, orders 0 |
| Lint / typecheck | `npm run lint`, `npm run typecheck` | ✅ / ✅ |

### Phase 6 (~11:08 AM PKT): order state machine

| Check | Command | Result |
|---|---|---|
| Unit tests | `npm test` (`vitest run`) | ✅ 1 file, 22 tests passed: all 16 (from, to) pairs incl. 4 same-status, plus invariants |
| Mutation: add `FAILED -> PROVISIONING` | temporary edit, then restored | ✅ caught (2 tests failed) |
| Mutation: add `ACTIVE -> PENDING` | temporary edit, then restored | ✅ caught (5 tests failed) |
| Lint | `npm run lint` | ✅ exit 0 |
| Typecheck | `npm run typecheck` | ✅ exit 0 |
| Purity | `grep ^import` on the module | ✅ only `import type { OrderStatus }` (erased at runtime) |

### Phase 5 (~11:01 AM PKT): after removing `server-only` and adding the `effect` override

Run in the repo after `rm -rf node_modules src/generated .next`:

| Check | Command | Result |
|---|---|---|
| Clean install | `npm ci` | ✅ exit 0, "found 0 vulnerabilities", Prisma client generated by `postinstall` |
| Shared client from plain tsx | `npx tsx` script importing `./src/server/db`, no Node flags | ✅ `SELECT 1 -> [ { ok: 1 } ]` |
| Production audit | `npm audit --omit=dev` | ✅ found 0 vulnerabilities |
| Full audit | `npm audit` | ✅ found 0 vulnerabilities |
| Override applied | `npm ls effect` | ✅ `effect@3.22.6 overridden` under `@prisma/config@7.10.1` |
| Schema | `npx prisma validate` | ✅ valid |
| Migrations | `prisma migrate status` / `npm run db:deploy` | ✅ 1 migration, up to date, no pending |
| Seed, twice | `npm run db:seed` ×2 | ✅ both exit 0; DB has ADMIN 1, CUSTOMER 2 |
| Lint | `npm run lint` | ✅ exit 0 |
| Typecheck | `npm run typecheck` | ✅ exit 0 |
| Build | `npm run build` | ✅ compiled; `/` and `/_not-found` static |

### Phase 4 (~10:57 AM PKT): before the fixes

- Shared client from tsx: ❌ `Error: This module cannot be imported from a Client Component module` (from `server-only` in `src/server/db.ts`).
- Clean-clone order in a temp copy against a throwaway DB (`cp .env.example .env`, `npm ci`, `db:deploy`, `db:seed`, lint, typecheck, build): ✅ all passed.
- `npm audit --omit=dev`: ❌ 3 high (`effect` <=3.22.0 via `prisma` → `@prisma/config`).

## Manual edits

_None yet._

## Time per phase

| Phase | Start (PKT) | End (PKT) | Duration |
|---|---|---|---|
| 0. Project rules (`CLAUDE.md`, worklog, prompt log) | 10:30:42 AM | 10:40:07 AM | ~9 min |
| 1. Local Postgres 16 (Docker Compose, env, gitignore) | 10:40:07 AM | 10:43:42 AM | ~4 min |
| 2. Next.js scaffold (App Router, strict TS, Tailwind, ESLint) | 10:43:42 AM | 10:48:53 AM | ~5 min |
| 3. Prisma schema, first migration, seed | 10:48:53 AM | 10:55:49 AM | ~7 min |
| 4. Verify: standalone client, clean clone, prod audit | 10:55:49 AM | 11:00:15 AM | ~4 min |
| 5. Fix server-only + audit, re-verify | 11:00:15 AM | 11:06:40 AM | ~6 min |
| 6. Order state machine + unit tests | 11:06:40 AM | 11:14:16 AM | ~8 min |
| 7. Order creation service + PostgreSQL integration tests | 11:14:16 AM | 11:23:37 AM | ~9 min |
| 8. Providers, worker, retry + worker tests | 11:23:37 AM | 11:36:55 AM | ~13 min |
| 9. mailboxCount type regressions | 11:36:55 AM | _in progress_ | _n/a_ |

**Total:** _in progress_
