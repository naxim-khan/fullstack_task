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

### 2. Order creation with idempotency as a database guarantee (Prompt 9)

> build the order creation service and a postgresql integration test. validate the domain, provider, and mailbox count. take the customer id from the caller seperately from the form input. create the pending order, it's mailboxes, and its first audit entry in one transaction. test two simultaneious identical requests from the same customer: both should return the same order ID, with no duplicate mailboxes or audit entries. reject a reused key if the payload changes, and verify two customers can use the same key independently stop before routes and ui run tests, lint, and typecheck. leave everything unstaged and tell me which files changed and what you verified.

Why it mattered: it pinned idempotency to a unique constraint and a race test (two simultaneous identical requests), not a check before the insert. It also kept the customer id out of the form input. A mutation check later showed the first tests did not prove the single transaction, which led to correction 6.

### 3. The worker: an atomic claim committed before provider calls (Prompt 10)

> build the mocked google and microsoft providers and the standalone provisioning worker. claim one pending order atomically and audit the transition in the same transaction. commit the claim before calling the provider. track each mailbox result and preserve successful mailboxes on retry. test two workers competing for one order and verify each mailbox is provisioned once. make success and faiulre deterministic in tests. leave everything unstaged and tell me which files changed and what you verified

Why it mattered: it set the concurrency design up front: `FOR UPDATE SKIP LOCKED`, the claim and its audit entry committed before slow provider calls, and successful mailboxes kept on retry. It also asked for deterministic randomness, so the "two workers, one order" test is reliable.

### 4. Asking Claude to review its own auth code (Prompt 13)

> review the login and logout changes before i commit. check token generaiton and storage, server-side expiry, cookies flags, and how the login and logout POSTs handle cross-site requests. verify the role comes from the database and passwords and tokens stay out of logs. fix any concrete gaps and ad a focused test for each fix. run the full suite, link typecheck, and production build. leave everything unstaged. tell me which files changed, what you verified and anyremaining limitation.

Why it mattered: the review found five real gaps in code Claude had written an hour earlier and that had passed every test, including login CSRF and sessions surviving re-login. Each fix got a focused test and a mutation check (correction 14).

### 5. Finishing the admin flows with targeted tests (Prompts 22–23)

> extend the existing orders screens to finish the admin and detail flows. add one shared order detail page showing each mailbox status and the chronological audit history. link to it from the list. customers can open only their own orders, and admins can open any order. 
> on all orders add stauts and provider filters that work together in postgressql validate them with zod, reset the cursor when filters change, and preserve the filters when paging. add previous to the shared cursor pagination. for failed orders, wire an admin only retry button to the existing retry service and show the updated status and audit entry.

> then reuse the existing components and services. test customer isolation by direct url, combined filters across pages, and admin retry, including rejection for customers and non failed orders. run targete automated tests, link , and typecheck. leave visual qa and commits to me. list the changed files and results

Why it mattered: it named the exact cases to prove: isolation by direct URL, combined filters across pages, and retry rejected for customers and for non-FAILED orders. Writing those tests exposed three wrong assumptions in the test data (corrections 28–30).

## Times Claude Code was wrong, and how I fixed it

**Two highlighted corrections** (the full list follows):

- **`z.coerce.number()` let `true` and `[1]` create real orders (correction 10).** Claude's validation passed its own tests. I asked for regression tests to be written and run *before* the fix, so the failure was visible: both inputs created an order, mailboxes and an audit entry. The fix accepts only numbers or digit-only strings, and the tests went from failing to passing.
- **The first integration tests could not detect a broken transaction (correction 6).** A mutation check moved the audit insert outside the transaction, and all 22 tests still passed. Tests that make a later insert fail, using a temporary PostgreSQL trigger, now catch it. From then on, mutation checks ran against each invariant and found more weak tests (corrections 5, 25 and the Phase 11 auth mutations).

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

11. **Signed-out redirect was a 200, not a 307 (Phase 10).** Claude assumed `export const instant = false` plus `redirect()` in the page would give an HTTP redirect. With `cacheComponents` the production server still sent the prerendered shell with `200` and `x-nextjs-postponed: 1`, and the redirect only arrived in the stream (`NEXT_REDIRECT;replace;/login;307`). The dashboard content was never rendered, but non-JS clients saw a blank 200. The e2e tests caught it (5 failed). Fix: `src/proxy.ts` resolves the session against the DB before rendering and returns a real 307; pages keep `requireUser()` as a second check. `cacheComponents` stays on.
12. **Claude staged files against my instruction (Phase 10).** It removed the unused starter SVGs with `git rm --cached`, which staged 5 deletions. I had asked for everything to stay unstaged. Claude noticed and ran `git restore --staged public/`. Afterwards `git diff --cached` was empty.
13. **Leftover debug server (Phase 10).** A manual `next start -p 3101` used to inspect the 200 response kept running, because `pkill -f` did not match it. Claude found it on the port check, killed the PID, and confirmed ports 3100/3101 free.

14. **The Phase 10 auth had five gaps that the review found (Phase 10, found in Phase 11).** I probed the production build with curl:
   - a cross-site form POST (`Origin: https://evil.example`, `Sec-Fetch-Site: cross-site`) logged in and got a cookie (login CSRF);
   - a cross-site logout was processed;
   - a `text/plain` login body returned 500;
   - every `/login` and `/dashboard` render logged `Route "/login": Next.js encountered the unstable value new Date()`, from the `now = new Date()` default in session lookup;
   - after re-login the old cookie still worked (200);
   - expired session rows were never deleted.
   All fixed and each covered by a test (see Phase 11 table).
15. **Claude's mutation script left deliberate bugs in the source (Phase 11).** It ran in zsh, which does not word-split `$FILES`, so the backups were never written and each "restore" failed silently. The seven mutations stacked up in four files, and only M1's result was valid. Claude noticed from the `cp`/`cmp` errors, reversed each mutation by exact string, grepped for leftover markers (none), re-ran the auth integration and e2e suites on the restored code (16/16, 22/22), then redid the mutations as a bash script with per-file backups and a `cmp` check after each restore.
16. **A mutation that didn't test anything (Phase 11).** `void new Date()` was removed by the production minifier, so M5 "passed". Re-run with a used value (`if (new Date().getTime() < 0)`), it was caught (6 "unstable value" log lines, log test failed).

17. **Phase 11's origin check trusted the wrong signals (Phase 11, replaced in Phase 12 at my request).** It allowed requests with no Origin at all, and it compared Origin to `X-Forwarded-Host`/`Host`, which a client or proxy can set. Replaced with an exact comparison against configured `APP_ORIGIN`: Origin first, the Referer origin only if Origin is absent, otherwise reject. Switching on the stricter rule failed 16 of the existing 22 e2e tests, because their POSTs sent no Origin. They were rewritten to send browser headers.
18. **One mutation tested the wrong thing (Phase 12).** M4 changed `toOrigin` to return a hostname, which broke the *allowed* cases instead of loosening the comparison. Re-run as a hostname-only comparison, the port and scheme tests caught it.
19. **Claude's dev Prisma cache served a stale client, and Claude prescribed the wrong fix (Phase 3, found in Phase 12, fixed in Phase 13).** `src/server/db.ts` cached one `PrismaClient` on `globalThis` in development. My `next dev` (PID 64781) started at 11:06, and the `Session` model was generated at 11:44. Hot reload re-evaluated the new generated client, but `db.ts` kept handing out the old instance, which had no `session` delegate. Valid logins returned 500 `Cannot read properties of undefined (reading 'create')`, and logouts with a cookie returned 500 on `deleteMany`. The tests never saw it, because each test run starts a fresh process. In Phase 12 Claude told me to restart the dev server. That treated the symptom, and any later schema change would bring the same 500 back. Fix: the dev cache is now keyed by the client class (`src/server/client-cache.ts`). Regenerating the client creates a new class, so the next reload builds a fresh client. The running server healed on hot reload without a restart, and no data was changed.
20. **Claude's CSS class check reported false passes (Phase 14).** The first script that checked each token class against the built CSS used a `sed` escape that failed (`unterminated s command`). The search pattern became just `.`, so every class reported "ok". Claude noticed the sed errors, redid the check in Python with two known-bad classes as controls (both correctly MISSING), and only then trusted the 44/44 result.
21. **Claude cleared my staged files (Phase 15).** I had staged the Prompt 16 work for review. Claude moved a file with `git mv`, saw staged entries, assumed it had staged them all itself, and ran `git restore --staged` on everything. That removed my staging of 26 files. Claude then saw that `git mv` could not have staged `CLAUDE.md` and the docs, and rebuilt my index exactly. 21 files were unchanged, so their current content hashed to the blobs I had staged. For the other 6 (files Claude had edited since, and the one `git mv` moved), Claude reconstructed the earlier content and accepted it only when its hash matched an existing blob. `globals.css` was found among the dangling blobs (`d50f4bc`, off by one trailing newline). All entries were re-pointed with `git update-index --cacheinfo`, with no `git add` of current content: 27 entries, exactly as before. From then on Claude used only plain file operations.
22. **A false "invalid login" in Claude's dev smoke test (Phase 15).** zsh does not word-split `set -- $u`, so the password field was empty and both seeded users looked rejected. This is the same zsh trap as mistake 15. Re-run under `bash -c`, both roles logged in, saw the dashboard and logged out.
23. **The favicon was behind the login redirect (Phase 15).** The new `app/icon.svg` returned 307 to `/login`, because the proxy matcher only excluded `favicon.ico`. Caught by an HTTP check, fixed in the matcher, and covered by an e2e test (signed-out `/icon.svg` → 200 `image/svg+xml`).
24. **Claude's first index test used unrealistic data (Phase 16).** It spread 20,000 orders evenly over 3 customers. With each customer owning a third of the rows, PostgreSQL rightly preferred walking the global `(created_at, id)` index and filtering, so the test failed. Real data has many customers, each owning a small share. Claude changed the data to 1% for the customer under test, and the plan then used `orders_customer_id_created_at_id_idx` with no Seq Scan and no Sort. The admin query uses `orders_created_at_id_idx`.
25. **The tie-break tests did not pin the sort (Phase 16).** In a mutation check, removing `id DESC` from `ORDER BY` passed all 13 list tests: PostgreSQL returned ties in id order anyway, because of the index scan. So the tests depended on the query plan, not the query. Claude added a unit test of the query contract (sort keys, cursor bound, scope, limit), which catches it (1 failed). The scope mutation (M1) and the cursor tie-break mutation (M2) were already caught (2 failed each).
26. **An e2e regex assumed attribute order (Phase 16).** It expected `href` before `aria-current`; React writes `aria-current` first. The app was correct. Claude fetched the real HTML to check, then made the test match whole tags regardless of attribute order.

27. **The repository test missed the new cursor field (Phase 17).** After `direction` was added to `OrderCursor`, the query-contract test still built cursors without it, so typecheck failed (TS2741). Claude added `direction` and new contract tests for the Previous page and the filters.
28. **The first filter test data made filtered results fit on one page (Phase 17).** The seed meant to give 30 FAILED Google orders gave 15, so "across pages" was not tested. Claude changed the seed (half of each provider's orders FAILED), so the combined filter now spans 20 + 10. Counts for the single filters are now read from the database, not hard-coded.
29. **The first filter EXPLAIN test expected the wrong index (Phase 17).** Only 2% of the rows were FAILED, so PostgreSQL rightly read `(status, created_at, id)` and filtered by provider. Claude changed the data so neither filter alone is selective (50% FAILED, 4% Google). The plan then used `orders_provider_status_created_at_id_idx` with no Seq Scan and no Sort.
30. **Audit fixtures written in one statement shared a timestamp (Phase 17).** `createMany` gave every entry the same `now()`, so their order depended on random UUIDs, and the chronology test failed sometimes. Claude's first fix used future timestamps, which put the fixtures after the real retry entry. Fixtures are now anchored 1 ms and 2 ms after the creation entry. 3 runs in a row passed.
31. **Two e2e assumptions were wrong (Phase 17).** The timeline shows the actor as "Worker", not the raw `worker:e2e`. And 50 seeded rows gave only 13 Google + FAILED matches, one page, so there was no Next link. Claude fixed the assertion and seeded 100 rows (25 matches, more than one page).
32. **Claude tried to change infrastructure during a docs task (Phase 18).** Asked for "production level" Docker Compose, Claude wrote a Dockerfile, a `.dockerignore` and app/worker services into one command. I rejected the tool call before it ran and asked to keep the existing PostgreSQL-only compose setup and the npm commands. `git status` afterwards showed no infrastructure file changed.
33. **Claude's clean-clone script killed its own shell (Phase 18).** `pkill -f "next dev -p 3200"` also matched the shell whose command line contained the script text. Then a `pgrep -f` wait loop matched itself and never ended. The script itself finished (its log shows every step). Claude stopped the stuck waits, read the log, and removed the clone's database, network and volume by name.
## Verification results

### Phase 18 (~1:56 PM PKT): README and ARCHITECTURE, verified on a clean clone

A fresh `git clone` of HEAD `8bd83ef` into a temporary directory, using a separate database (`mailbox_orders_clean` on the running server) and app port 3200. Each README step was timed from the clone.

| README step | Result | Elapsed |
|---|---|---|
| 2. `git clone`, `cp .env.example .env` (DB name and port changed) | ✅ | 0 s |
| 3. `docker compose up -d --wait` | ❌ as expected while my stack runs: `container name "/mailbox-orders-db" is already in use` (fixed `container_name`). Documented in README Troubleshooting and Known limitations. The clone used the running server instead | 0 s |
| 4. `npm ci` | ✅ 535 packages; `prisma generate` ran from postinstall (warm npm cache) | 16 s |
| 5. `npm run db:deploy` | ✅ created the database and applied all 5 migrations | 18 s |
| 6. `npm run db:seed` ×2 | ✅ 3 users, second run idempotent | 22 s |
| 7. `npm run dev -- -p 3200` | ✅ `/login` 200, signed-out `/orders` 307, alice and admin sign in, `/orders` 200 | 28 s |
| 9. Customer orders | ✅ create 201, replay of the same key 200 with the same id | 29 s |
| 8. `npm run worker -- --once` | ✅ failure rate 0: 2 orders ACTIVE (3/3); failure rate 1: 1 order FAILED (0/3) | 31 s |
| 9. Admin retry | ✅ customer retry 403; admin filter `status=failed` finds it; admin retry 200; detail page shows "Retry requested by admin" | 35 s |
| 10. `npm test` | ✅ 211/211 (19 files) | 63 s |
| 10. `npm run test:e2e` | ✅ 72/72 (3 files, including `next build`) | 87 s |
| 10. lint / typecheck | ✅ exit 0 / exit 0 | 98 s |

Total: 98 s, well under the 10-minute target. Not measured: a cold `npm ci` with no npm cache. Cleanup: dropped `mailbox_orders_clean` and `mailbox_orders_clean_test`, removed the `clean-clone_default` network and `clean-clone_pgdata` volume, and deleted the clone. My dev database is unchanged (3 users, 2 orders). The README's API table was checked against the route handlers, which led to corrected login and logout status codes before the run.

### Phase 17 (~1:32 PM PKT): order detail, admin filters, Previous, admin retry

| Check | Result |
|---|---|
| Index review | The filtered admin list had no matching index. Migration `20261204082111_order_filter_indexes` drops `(provider, status)` and `(status, created_at)` and adds `(status, created_at DESC, id DESC)`, `(provider, status, created_at DESC, id DESC)` and `(provider, created_at DESC, id DESC)`. The worker claim `WHERE status='PENDING' ORDER BY created_at, id` reads the status index backwards. Applied to dev; data kept |
| EXPLAIN (integration, 20k rows) | ✅ status + provider page: Index Scan on `orders_provider_status_created_at_id_idx`, no Seq Scan and no Sort |
| Unit tests | ✅ cursor with direction, filter zod (unknown values, arrays, empty means unset), `listOrdersSearch` (filters kept, cursor last), query contract for Previous and filters |
| Integration: detail and retry (16) | ✅ owner sees mailboxes and history; **another customer → NotFound, the same as a missing id**; admin opens any order; malformed ids (5 shapes) → NotFound; history chronological with ties by id; **admin retry → PENDING, FAILED→PENDING audit entry by the admin, ACTIVE mailboxes kept**; **customer refused for their own FAILED order, nothing written**; **PENDING / PROVISIONING / ACTIVE → "Only failed orders", no audit entry**; second retry refused; signed out, unknown and malformed ids refused |
| Integration: filters and paging (5 new, 14 total) | ✅ **status + provider across pages: exactly the matching rows, each once, in order, 20 + 10, through tied timestamps**; each filter alone; a customer's filtered list stays theirs; **Previous returns exactly the page before (3 → 2 → 1) with filters**, `prevCursor` null on the newest page; unknown filter → ValidationError; EXPLAIN |
| E2E: detail, filters, retry (13) | ✅ **direct URL: owner 200; bob on alice's order → "Order not found" with no domain or error text; unknown and malformed ids the same; signed out → 307 `/login`**; admin sees the customer; list rows link to the detail page; Retry button only for admins on FAILED orders; **combined filters over the API across pages, `filters` echoed, Next link keeps both filters**; unknown filter → 400 and an error state; **retry API: customer 403 and nothing changed, signed out 401, cross-site 403, ACTIVE → 409 INVALID_TRANSITION, unknown and malformed → 404, admin → 200 PENDING, then the page shows the audit entry and no button; a second retry → 409** |
| Mutation check | ✅ the ownership check in `getOrderDetail` removed → 1 failed (the cross-customer test). Restored |
| `npm test` / `npm run test:e2e` | ✅ 211/211 (19 files) / 72/72 (3 files) |
| lint / typecheck | ✅ / ✅ |
| Dev DB | Untouched by tests (they use the test database): 3 users, 2 orders (gmail.com and outlook.com, both PENDING). No test uses those domains |
| Not done | Visual QA and commits (left to me), build not re-run this phase |

### Phase 16 (~1:13 PM PKT): my orders, create-order form, keyset pagination, indexes

| Check | Result |
|---|---|
| Index review | Before: no index matched `WHERE customer_id = ? ORDER BY created_at DESC, id DESC`. Added by migration `20261204080432_order_list_indexes`: `(customer_id, created_at DESC, id DESC)` for customer lists and `(created_at DESC, id DESC)` for admin and dashboard lists. Applied to dev (3 users kept). `prisma migrate status`: up to date |
| EXPLAIN (integration test, 20k rows) | ✅ customer cursor page: Index Scan on `orders_customer_id_created_at_id_idx`, no Seq Scan and no Sort; admin page: `orders_created_at_id_idx` |
| Pagination in PostgreSQL | `listOrdersPage`: `WHERE [customer_id = ?] AND created_at <= c AND (created_at < c OR (created_at = c AND id < i)) ORDER BY created_at DESC, id DESC LIMIT 21` (the 21st row only signals a next page; no COUNT) |
| Unit tests | ✅ cursor codec and zod (10: round-trip, empty means first page, malformed/injection/offset/oversized/array rejected), query contract (3), nav/breadcrumbs (7), exact active link (1) |
| Integration: `listOrders` (9) | ✅ customer isolation; another customer's cursor does not widen the scope; admin sees all; 25 → 20 + 5; **45 orders with identical timestamps → 20/20/5, each once, id DESC**; page boundary inside a tied run; empty list; bad cursor → ValidationError; EXPLAIN |
| Integration: form submission (6) | ✅ **signed out: form error, nothing written**; field errors with values and key echoed back; fixed retry with the same key → 1 order, replay → same order; same key with a different payload → conflict message; admin refused; missing key → expired-form error; echo capped at 300 chars |
| E2E: orders (14) | ✅ signed-out `/orders` and `/orders/new` → 307 `/login`; **signed-out API list/create and a revoked cookie → 401, nothing written; signed-out server-action POST stopped by the proxy**; cross-site POST → 403; isolation over the API and the HTML page; smuggled `customerId` ignored; key replay 201 then 200 with the same id; **paging over HTTP through 25 tied timestamps**; bad cursor → 400 and an error state on the page; form fields, constraints and a fresh key per render; admins get an explanation instead of the form; `aria-current` on My orders only |
| Mutation checks | ✅ M1 scope removed → 2 failed; M2 cursor tie-break removed → 2 failed; M3 sort without id → initially survived (mistake 25), now 1 failed. Restored, verified with `cmp` |
| Bug found in review | `SubmitButton` would have stuck on "Placing order…" after field errors: its hook assumed a native navigating form. Now it uses `useFormStatus` for action forms and checks `defaultPrevented` after dispatch for native ones |
| `npm test` / `npm run test:e2e` | ✅ 169/169 (18 files) / 59/59 (2 files) |
| lint / typecheck / build / audit | ✅ / ✅ / ✅ (`/orders`, `/orders/new`, `/api/orders` dynamic) / 0 vulnerabilities |
| Dev :3000 (read-only HTTP) | ✅ alice: `/orders` "My orders" with an empty state, `/orders/new` form; admin: "All orders" (1 row), no form; `/api/orders` 200; 0 server errors. The dev order (bob, gmail.com, 13:11 PKT) was placed by me in the browser, not by Claude |

### Phase 15 (~12:57 PM PKT): toasts, pointer cursor, dashboard shell, collapsible sidebar, stats and table

No browser was run. Responsiveness is handled in the code:
- From `lg` up, the sidebar is `fixed` at 256px, or a 56px rail when collapsed, with an animated width; the content column's padding follows with the same animation.
- Below `lg`, the sidebar is an off-canvas drawer with a backdrop, Escape to close, focus moved in and back out, and a body scroll lock. When closed it is `invisible`, so it is out of the tab order.
- Stat cards: 1, 2 or 4 columns. The table scrolls sideways and hides low-priority columns below `sm`, `md` and `lg`.

| Check | Result |
|---|---|
| Dependency | `sonner` 2.0.8 (MIT, peers React 18/19 only). `npm audit --omit=dev`: 0 vulnerabilities. Nothing else installed (shadcn-style components written in the project) |
| New unit tests | ✅ `navigationFor` (3), notices incl. `__proto__`/`toString`/arrays ignored (8), `isActivePath` (6), `format` (7), sidebar cookie (5) |
| New integration tests: `getDashboardOverview` | ✅ 4: admin sees all 3 orders (10 mailboxes); a customer sees only their own; newest first and limit clamped to 1..50; zeroed stats for a customer with no orders |
| New e2e tests | ✅ sidebar `nav[aria-label=Main]` with `aria-current="page"` for both roles; toaster live region mounted; sign-in → `/dashboard?notice=signed-in`, sign-out → `/login?notice=signed-out`; unknown notice gives FlashToast `undefined`; signed-out favicon 200; stat cards, `dl[aria-label="Order summary"]`, "Recent orders", `data-collapsed` false by default and true with the cookie |
| Built CSS | ✅ every new class present, incl. the `lg:group-data-[collapsed=true]/shell:*` variants, the transitions and the table `hidden md:table-cell` classes; `bg-zinc-50` control still produces no CSS. Pointer rule and sonner token overrides present |
| `npm test` | ✅ 136/136 (14 files) |
| `npm run test:e2e` | ✅ 46/46 |
| lint / typecheck | ✅ |
| Dev server :3000 (HTTP, bash) | ✅ admin and alice: login → `/dashboard?notice=signed-in`; dashboard renders stats, "No orders yet" and the collapsed cookie; logout → `/login?notice=signed-out`; 0 server errors; `/icon.svg` 200 |
| My staged index | ✅ restored to the original 27 entries (mistake 21); this phase's work is unstaged on top |

### Phase 14 (~12:36 PM PKT): login and dashboard UI, design tokens, shared components

No browser was run, as I asked. Responsiveness is handled in the code: the content uses a fluid width up to `max-w-form`/`max-w-page`, the header uses `flex-wrap`, long emails use `break-all`, and the account rows stack on mobile and sit side by side from `sm`.

| Check | Result |
|---|---|
| Every token class used by the components appears in the built CSS | ✅ 44/44. Off-system controls `bg-zinc-50` and `text-5xl` produce no CSS (the default palettes are cleared) |
| No downloaded fonts | ✅ `next/font/google` removed; system stack in `--font-sans`; no `.woff2` or Google Fonts in the build or the login HTML |
| Contrast (WCAG formula) | ✅ ink 17.7:1, muted 7.7:1 (7.2:1 on canvas), accent 6.7:1, input border 4.8:1, error 5.9:1 |
| New e2e tests: UI accessibility contract | ✅ 3: label `for`/`id` pairs, autocomplete, `required`, every button typed, no font downloads; error has `role="alert"`, a written title, and `aria-invalid` plus `aria-describedby` on both fields; an unknown error code shows no alert; the dashboard has one h1 and a typed sign-out submit button |
| Mutation checks on those tests | ✅ M1 label without `htmlFor` → 1 failed; M2 caller `aria-describedby` dropped → 1 failed. Restored, verified with `cmp` |
| `npm test` | ✅ 103/103 (adds the `cn` unit tests) |
| `npm run test:e2e` | ✅ 41/41 (existing 38 unchanged, including `>ROLE<`, the email and "Invalid email or password.") |
| lint / typecheck / build | ✅ |
| My dev server :3000 | ✅ `/login` 200 with the new `<h1>Sign in</h1>` after hot reload (HTTP only) |

### Phase 13 (~12:20 PM PKT): valid-login 500 on my running dev app (:3000)

| Check | Result |
|---|---|
| Reproduce on :3000 (PID 64781, not restarted) | ❌→ admin and alice valid login: **500** `Cannot read properties of undefined (reading 'create')` in `.next/dev/logs/next-development.log`; logout with a cookie: 500 on `deleteMany` |
| Narrow it down | Wrong password and unknown email → 303 `/login?error=invalid`, with no server error. `/dashboard` with a cookie (raw-SQL session lookup) → 307, with no error. Only `db.session.*` calls failed, so the client in use had no `session` delegate |
| Dev DB vs test DB | Identical: the same 3 migrations, all finished; the same tables and mailbox columns; the same 3 seeded users and roles with bcrypt hashes. `prisma migrate status`: up to date. `migrate diff`: empty. Dev rows before the fix: users 3, orders 0, mailboxes 0, audit 0, sessions 0 |
| Cause | The dev server started 11:06:42; the `Session` client was generated 11:44:04; `db.ts` reused the pre-`Session` instance cached on `globalThis` (mistake 19) |
| Fix | `src/server/client-cache.ts` (cache keyed by client class) and `src/server/db.ts`. No schema, migration, seed or data change |
| New unit tests | ✅ 2: an unchanged class reuses its instance; a regenerated class gets a fresh one |
| Live :3000 after hot reload (same PID) | ✅ admin, alice, bob: login → 303 `/dashboard` with an HttpOnly, SameSite=Lax cookie; `/dashboard` → 200 with name, email and role (ADMIN or CUSTOMER); logout → 303 `/login` with `Max-Age=0`; `/dashboard` with the old cookie → 307 `/login`; that user's session rows → 0. 0 server errors logged |
| Dev data after | users 3, orders 0, mailboxes 0, audit 0, sessions 0 (I deleted one admin session row that my own probe had left behind at 12:16:50) |
| `npm test` | ✅ 101/101 (7 files) |
| `npm run test:e2e` (build + `next start` :3100) | ✅ 38/38 |
| lint / typecheck | ✅ clean / exit 0 |
| Staged files, stray servers | ✅ 0 staged; only my `next dev` on :3000 is running |

### Phase 12 (~12:12 PM PKT): APP_ORIGIN origin checks

Rule (in `src/server/http/same-origin.ts`, used by both routes): Origin present → must equal `APP_ORIGIN` exactly (no fallback). Origin absent → the Referer's origin must equal it. Neither → reject. `APP_ORIGIN` missing or invalid → throws (fail closed).

| Check | Result |
|---|---|
| Helper unit tests | ✅ 18 (2 allowed, 13 rejected incl. missing info, mismatched Origin + matching X-Forwarded-Host, mismatched Origin + matching Referer, other port/scheme/subdomain, "null", malformed/non-http Referer; config normalization and fail-closed) |
| Existing e2e under the new rule, before updating the tests | ❌ 16 failed / 6 passed (POSTs sent no Origin) |
| e2e after updating the tests | ✅ 38/38 |
| Login route, 2 allowed + 7 rejected cases | ✅ rejected → 403 `FORBIDDEN`, no cookie, session count unchanged |
| Logout route, 2 allowed + 7 rejected cases | ✅ rejected → 403, session row kept, dashboard still 200 |
| Normal browser flow (Origin, Referer, Sec-Fetch-*, UA), admin and customer | ✅ login 303 → dashboard 200 → logout 303 → dashboard 307 |
| Mutations: Referer fallback on mismatch / trust X-Forwarded-Host / allow missing / hostname-only compare / logout skips check | ✅ caught by 6 / 1 / 2 / 2 / 7 tests; all restored and `cmp`-verified |
| My dev server on :3005 | ⚠️ not run: Next 16 refused a second dev server for this directory (my `next dev` on :3000, PID 64781, was running) |
| Smoke test on my running dev server :3000 (`.env` APP_ORIGIN) | ✅ no Origin → 403; Origin `http://127.0.0.1:3000` → 403. ⚠️ Valid browser login → **500** `Cannot read properties of undefined (reading 'create')`: that server started 11:06, before the `Session` model was generated (11:44), and `src/server/db.ts` keeps the old Prisma client on `globalThis` across hot reloads. Fix: restart `npm run dev`. _(Later corrected: a restart was not the fix. See mistake 19 and Phase 13.)_ |
| `npm test` / lint / typecheck / build | ✅ 99 / ✅ / ✅ / ✅ |

### Phase 11 (~12:02 PM PKT): auth review

Review checklist:

| Area | Finding | Action |
|---|---|---|
| Token generation | 32 bytes from `crypto.randomBytes`, base64url | OK, no change |
| Token storage | only `sha256(token)` in `sessions.token_hash` (unique) | OK, no change |
| Server-side expiry | checked in JS with `new Date()` during render → Next.js error on every view; expired rows kept | **Fixed:** `expires_at > (now() AT TIME ZONE 'UTC')` in SQL; expired row deleted on lookup |
| Cookie flags | `HttpOnly; SameSite=Lax; Path=/; Expires`; `Secure` in production; cleared with `Max-Age=0` on logout | OK, no change |
| Cross-site POSTs | login and logout accepted any origin | **Fixed:** `isSameOriginRequest` (Sec-Fetch-Site, then Origin vs Host); 403 `FORBIDDEN`, nothing changed |
| Malformed bodies | `text/plain`, bad multipart → 500 | **Fixed:** parse failure → invalid input (303 to error / 400 JSON) |
| Session fixation / stale sessions | old cookie still valid after re-login | **Fixed:** login revokes the browser's previous session in the same transaction |
| Role source | `users.role` joined on every lookup; never in the cookie | OK; existing test (role change applies on the next request) |
| Logs | only `console.error(err)` for unexpected errors; nothing logs bodies, cookies or tokens | OK; new e2e test asserts the server log has no passwords, tokens, token hashes or errors |

Mutation checks (each isolated, file restored and `cmp`-verified):

| Mutation | Caught by |
|---|---|
| M1 login without origin check | ✅ 2 e2e (cross-site login, both header variants) |
| M2 logout without origin check | ✅ 1 e2e (cross-site logout) |
| M3 body parse errors not caught | ✅ 3 e2e (text/plain, multipart, bad JSON) + log test |
| M4 no session rotation | ✅ 1 e2e (re-login) |
| M5 JS clock read during render | ✅ log test (6 "unstable value" lines) |
| M6 naive `now()` (TimeZone-dependent) | ✅ 1 integration (`SET LOCAL TIME ZONE 'Asia/Karachi'`) |
| M7 expired row not deleted | ✅ 1 integration |

| Check | Result |
|---|---|
| `npm test` (unit + integration) | ✅ 6 files, 92 tests |
| `npm run test:e2e` | ✅ 22/22 |
| Lint / typecheck / production build | ✅ / ✅ / ✅ |
| e2e server log: errors or seeded passwords | ✅ 0 matches |
| Nothing staged; no test servers left | ✅ |

### Phase 10 (~11:49 AM PKT): login, logout, sessions, protected page

Service-level (`tests/integration/auth.test.ts`, PostgreSQL), all ✅:
- Admin and customer log in; the user and role resolve from the session token; no password hash in the returned user.
- Only `sha256(token)` is stored; the raw token is not in the DB.
- Wrong password, unknown email, another user's password, wrong-case password: all the same `InvalidCredentialsError`, and no session row is created.
- Missing fields give a `ValidationError`. Missing, unknown or expired tokens give `null`.
- Logout deletes only that session and is safe to repeat. A role change in the DB applies on the next request.

HTTP e2e against the production build (`npm run test:e2e` = `next build` + `next start` on the test DB, seeded by `prisma/seed.ts`):

| Case | Before proxy fix | After |
|---|---|---|
| Signed-out `GET /dashboard` → 307 `/login` | ❌ 200 (streamed redirect) | ✅ |
| Tampered cookie → 307 `/login` | ❌ 200 | ✅ |
| Signed-in `GET /login` → 307 `/dashboard` | ❌ 200 | ✅ |
| Logout: 303, cookie cleared (`Max-Age=0`), session row deleted, old cookie → 307 | ❌ replay got 200 | ✅ |
| Logout one session keeps the other | ❌ | ✅ |
| Admin and customer form login: 303, `HttpOnly`, `SameSite=lax`, `Secure`, `Path=/`, `Expires`; dashboard shows name, email, role | ✅ | ✅ |
| Wrong password / unknown email / empty password: 303 `/login?error=invalid`, no cookie, error shown | ✅ | ✅ |
| JSON: 401 `INVALID_CREDENTIALS`, 400 `VALIDATION_FAILED` with field issues, 200 `{ user }` | ✅ | ✅ |
| Root `/`: signed out → `/login`, signed in → `/dashboard` | n/a | ✅ |

Before: `5 failed | 8 passed (13)`. After: `13 passed (13)`.

| Check | Result |
|---|---|
| Mutation: proxy checks cookie presence only | ✅ caught (3 e2e failed: tampered cookie, replay after logout, multi-session) |
| Mutation: cookie `httpOnly: false` | ✅ caught (2 e2e failed) |
| `npm test` (unit + integration) | ✅ 5 files, 77 tests |
| `npm run test:e2e` | ✅ 13/13 |
| Lint / typecheck / production build | ✅ / ✅ / ✅ (`ƒ Proxy (Middleware)` listed) |
| Migrations | ✅ 3 found, up to date |
| Dev DB untouched | ✅ users 3, orders 0, sessions 0 |
| Nothing staged | ✅ `git diff --cached` empty |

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
| 9. mailboxCount type regressions | 11:36:55 AM | 11:41:56 AM | ~5 min |
| 10. Login/logout, sessions, protected page + e2e | 11:41:56 AM | 11:54:27 AM | ~13 min |
| 11. Auth security review + fixes | 11:54:27 AM | 12:06:26 PM | ~12 min |
| 12. APP_ORIGIN origin checks | 12:06:26 PM | 12:15:30 PM | ~9 min |
| 13. Dev-server login 500 (stale Prisma client) | 12:15:30 PM | 12:21:00 PM | ~6 min |
| 14. Login + dashboard UI, tokens, shared components | 12:29:39 PM | 12:37:00 PM | ~7 min |
| 15. Toasts, cursor, dashboard shell, collapsible sidebar, stats and table (Prompts 17–20) | 12:42:22 PM | 12:57:30 PM | ~15 min |
| 16. My orders, create-order form, keyset pagination, indexes (Prompt 21) | 1:04:21 PM | 1:15:00 PM | ~11 min |
| 17. Order detail, admin filters, Previous, admin retry + tests (Prompts 22–23) | 1:20:36 PM | 1:34:00 PM | ~14 min |
| 18. README, ARCHITECTURE, worklog highlights, clean-clone check, `.gitignore` (Prompts 24–25) | 1:38:25 PM | 2:01:00 PM | ~23 min |

**Total:** 10:30:42 AM → 2:01:00 PM ≈ **3 h 30 min** of the 4 h budget (wall clock, including the gaps between prompts)
