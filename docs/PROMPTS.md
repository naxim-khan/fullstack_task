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

## Prompt 12: ~11:41:56 AM PKT

> build login and logout for the seeded admin and customer. verify the stored bcrypt password, use an http-only session cookie, and resolve the user and role on the server. add long page and a protected page showing the signed-in user. test both roles, invalid credentials, signed-out access, and access after logout. stop before building the order screens. run tests, link, typecheck, and a production build. leave everything unstaged and tell me which files changed and what you verified.

Result: DB-backed sessions (migration 3: `sessions`, SHA-256 token hash), bcrypt login with a dummy-hash timing guard, http-only SameSite=Lax cookie (Secure in production), `/login` + protected `/dashboard`, login/logout route handlers (form + JSON), shared JSON error body, `src/proxy.ts` session gate for real 307 redirects under Cache Components. 77 unit+integration and 13 e2e (production build over HTTP) pass; lint, typecheck, build pass. Left unstaged.

---

## Prompt 13: ~11:54:27 AM PKT

> review the login and logout changes before i commit. check token generaiton and storage, server-side expiry, cookies flags, and how the login and logout POSTs handle cross-site requests. verify the role comes from the database and passwords and tokens stay out of logs. fix any concrete gaps and ad a focused test for each fix. run the full suite, link typecheck, and production build. leave everything unstaged. tell me which files changed, what you verified and anyremaining limitation.

Result: review found 5 concrete gaps in Phase 10 auth, all fixed with focused tests: (1) cross-site login/logout accepted, so a Sec-Fetch-Site/Origin guard was added; (2) non-form/bad JSON bodies gave a 500, now rejected as invalid input; (3) `new Date()` during render logged Next.js errors on every page view, so expiry is now checked by the DB clock in UTC; (4) re-login left the old session valid, so sessions now rotate; (5) expired rows were never removed, now deleted on lookup. 92 unit+integration, 22 e2e, lint, typecheck, build pass. Each fix was mutation-checked. Left unstaged.

---

## Prompt 14: ~12:06:26 PM PKT

> finish the login and logout origin checks. use a configured APP_ORIGIN with a localhost example in .env.example. update the .env also compare the full origin against it, falling back to the referer origin if origin is abset. reject requests when neither establishes a match. keep this logic in the shared helper. add focused tests for both routes, including missing origin information and mismatched origin with a matching fowarded host. verify normal browser login and logout still work. leave everything unstaged and tell which files changes and what passeed

Result: origin check now compares the full Origin (else the Referer origin) with configured `APP_ORIGIN`; rejects missing, null, malformed or mismatched values; Host/X-Forwarded-Host/Sec-Fetch-Site no longer trusted. `APP_ORIGIN` added to `.env.example` and `.env`. 18 helper unit tests; 16 new e2e origin tests across both routes (2 allowed + 7 rejected each) plus a normal browser flow for both roles. 99 unit+integration, 38 e2e, lint, typecheck, build pass. Left unstaged.

---

## Prompt 15: ~12:15:30 PM PKT

> reproduce the valid-login 500 on my running dev app at locahost:3000 read the server error and compare the dev database migration and seed status with the passing test setup. fix the confirmed cause while preserving my existing data. then verify both seeded roles can log in, open the dashboard, and logout on the actual dev app. record the cause and result in the worklog. leave everything unstaged and tell me which files changed and what you verified

Result: The 500 came from a stale dev Prisma client cached on `globalThis` from before the `Session` model existed. The DB migrations and seed matched the test DB. Fixed by keying the dev client cache by client class (new `src/server/client-cache.ts` + test). Admin and customer login, dashboard and logout were verified on the live :3000 app without a restart. No data changed. 101 unit/integration + 38 e2e passing.

---

## Prompt 16: ~12:29:39 PM PKT

> give the existing login page and dashboard a consistent design for an internal mailbox order manager. use the existing tailwind setup. start with a light neutral background, white surfaces, dark text, and one professional accent for primary actions and keyboard focus. 
> use src/app/global.css as the single source for the font family, type scale, line heights, colors, spacing, border radius, and focus styles. use a system sans-serif font so the app builds without downloading fonts. aim for 16px body text, 14px labels and helper text, 24-32 page headings, and a consistent 4px spacing scale. 
> on the login page, center a compact form with a maximum width around 400px put the product name, "signin" heading, labeled email and password fields, and a full-width submit butotn iand logout actionn a clear reading order keep errors close to the form and make them readable without relying on color alone. on the dashboard, use a compact header with the product name, signed-in idetity, and logout action. give the content a consistent maximum width and let the header wrap comfortably on mobile.
> extract a resuable button and labeled form field into src/components/ui. preserve native button types, label associations, autocomplete, keyboard navigation, and visible focus. keep route-specific layouts beside their pages. keep authentication in the existing server layer. add a cystom hook only if two components actually share client-side behaviour. 
> use the existing content. skip decorative cards, placeholder statistics,and new dependencies. add a note claude md explaing where shared style, reusable ui and route specific components belong.
> stop after the login and dashboard UI. check both screens at mobile and desktop width don't check yourself but ensure they're responsive on code level don't run any browsers checks 
> also create resuable components in the app like button is using everywhere wo create a global resuable buton with stats for icons texts loading e-t-c empty states also create side bar loadings, sekeltons e-t-c and follow thin ui coding layer concept follow seperation of concerns like put the ui code completely seperately and hooks seperately in a global reusable folder for hooks e-t-c things the other logic must not mix with ui only and put other seperate thing also which people keep seperate in profesisonal project

Result: Design tokens live only in `globals.css` (system font, 14/16/24–30px scale, 4px spacing, neutral palette with a blue accent, a global focus ring). Shared UI in `src/components/ui`, icons in `src/components/icons`, one hook in `src/hooks` (used by both sign-in and sign-out), plus `src/lib/cn` and `src/config/app`. Login and dashboard rebuilt with route `_components` and a dashboard `loading.tsx`. Frontend placement note added to CLAUDE.md. No browser checks. 103 unit/integration + 41 e2e passing, lint, typecheck and build clean. Left unstaged.

---

## Prompt 17: ~12:42:22 PM PKT

> create a reusable global sidebar component for admin dashboard also and ensure you calaude md file include the seperation of concerns roles like hooks and et-c things seperated from ui code for components and use always reusable components skeletons loading etc stuff also install toast for alerting

Result: Toasts via `sonner` (the only new dependency), restyled from the tokens and wrapped by `notify`. Sign-in and sign-out show one-time toasts through `?notice=` codes (unknown codes ignored). First sidebar plus CLAUDE.md separation-of-concerns table. The sidebar layout was superseded by Prompts 19–20.

---

## Prompt 18: ~12:42:29 PM PKT (sent while Prompt 17 was running)

> also in global css on make the pointer cusror on every button or link hover apply this global css

Result: Pointer cursor on links, enabled buttons, `[role=button]`, summary, `label[for]`, select, checkbox and radio, in `globals.css` (base layer).

---

## Prompt 19: ~12:49:11 PM PKT (sent while Prompts 17–18 were running)

> this is not the sidebar i was looking for this sidebar should be proper sidebar like real dashboard also the dashboard ui isn't looking at all like a real dashboard you've set the max width properties inside dashboard which is not something i want it should always gain the full width and the sidebar should always stick on one side like real dashboards with proper favicons icons e-t-c fix these issues also create resuable stats cards and resuable datatable components with proper stats and params they should be used in dashboard for future uses correct the dashboard

Result: Dashboard rebuilt full width, with a sidebar fixed to the left (drawer on mobile) and an SVG favicon (the proxy now lets `/icon.svg` through). New reusable `StatCard`/`StatGrid` and `DataTable` with skeletons, fed by a role-scoped `getDashboardOverview` service (4 integration tests).

---

## Prompt 20: ~12:53:17 PM PKT (sent while Prompt 19 was running)

> the dashboard must be like a proper dashboard like a shadcn dashboard template and collapsable sidebar with proper smooth ui ux expeirence don't install shadcn but create it here in project 
> and please don't install unsecssary things which aren't part of project don't waste time we should focuse on our tasks

Result: shadcn-style shell built in-project (nothing installed): a collapsible icon-rail sidebar with animated width, tooltips, a Ctrl/Cmd+B shortcut and a cookie-persisted state; a sticky top bar with breadcrumb; a page header. 136 unit/integration + 46 e2e, lint and typecheck pass.

---

## Prompt 21: ~1:04:21 PM PKT

> build my orders and the create-order form. reuse the dashboard shell, table, badges, fields and buttons. scope every customer query to the signed-in user. cursor based paginate in postgresql, 20 orders at a time, sorted by creation time and id descending. check for a matching index and add one if needed validate form inputs and cursor with zod. show field errors, preserve entered values , and keep the same idempotency key on retry. test customer isolation, signed-out submissions, and paging through orders with identical timestamps. leave visual qa and commits to me. list the files changed and checks passed.
> the sorting pagination e-t-c things should happen on db level also look for possible indexing and set the index also in db and make sure you properly use empty state error toast loading skeletons e-t-c stuff

Result: My orders (`/orders`, admin: all orders) and a create-order form (`/orders/new`, server action with field errors, kept values and the same idempotency key on retry), plus `GET/POST /api/orders`. Keyset pagination of 20 sorted in PostgreSQL by (created_at DESC, id DESC), with a zod-validated opaque cursor. Two new indexes added by migration (`orders_customer_id_created_at_id_idx`, `orders_created_at_id_idx`), with an EXPLAIN test showing they are used. Loading skeletons, empty states, error states and toasts throughout. 169 unit/integration + 59 e2e, lint, typecheck and build pass. Not committed.

---

## Prompt 22: ~1:20:36 PM PKT

> extend the existing orders screens to finish the admin and detail flows. add one shared order detail page showing each mailbox status and the chronological audit history. link to it from the list. customers can open only their own orders, and admins can open any order. 
> on all orders add stauts and provider filters that work together in postgressql validate them with zod, reset the cursor when filters change, and preserve the filters when paging. add previous to the shared cursor pagination. for failed orders, wire an admin only retry button to the existing retry service and show the updated status and audit entry.

Result: Shared order detail page (`/orders/[id]`: summary, mailbox table, chronological audit history; customers see only their own, others get the same not-found page as a missing order), list rows link to it, admin status + provider filters (zod, combined in PostgreSQL, new composite indexes, cursor reset on change, kept when paging), Previous/Newest in the shared `CursorPagination`, and an admin-only Retry button wired to the existing `retryOrder` service (plus `POST /api/orders/:id/retry`). Unstaged.

---

## Prompt 23: ~1:21:42 PM PKT (sent while Prompt 22 was running)

> then reuse the existing components and services. test customer isolation by direct url, combined filters across pages, and admin retry, including rejection for customers and non failed orders. run targete automated tests, link , and typecheck. leave visual qa and commits to me. list the changed files and results

Result: Reused the existing shell, DataTable, Badge, SubmitButton, Alert, EmptyState and services; added SelectField only. Tests: 16 integration (detail access, retry incl. customer and non-FAILED rejection), 5 integration (combined filters across pages, Previous round trip, filter EXPLAIN), 13 e2e (direct-URL isolation, filters over HTTP, retry API 200/401/403/404/409). `npm test` 211/211, e2e 72/72, lint and typecheck clean. Nothing staged or committed; visual QA left to the user.

---

## Prompt 24: ~1:38:25 PM PKT

> prepare the submission docs from the actual rep. write the readme and read the pdf file also like what they described with prerequisites, clean-clone setup, migraitons, seed logins, app and worker commands, tests, and known limitations, wrote docs/ARCHITECTURE.md with each pattern, its file location, why we used it, and and one alternative we rjected. in docs/AI_WORKLOG.md, highlight 3 to 5 actual prompts and two geunine corrections. keep the full prompt log as supporting evidence. follow the readme from a fresh local clone using a seperate database, time it against the ten-minute target and report what you verfieid. leave everything unstaged. i'll supply the demo URL 
>
> the readme should follow a sequential order and docker compose also te aligned ensure production level things

Result: Interrupted by me. Claude read the PDF and the repo, then tried to add a Dockerfile, `.dockerignore` and app/worker services to `docker-compose.yml`; I rejected that tool call before it ran, so no infrastructure file was written. Continued in Prompt 25.

---

## Prompt 25: ~1:42:46 PM PKT

> keep the existing postgressql compose setup and npm commands for the app and worker. check git status and tell me if any infrasturcture files were already changed during this docs step leave those changes for my review. read the assignment pdf and write readme and docs architecture md from the actual repo verify the readme steps in a temporary clean clone with a seperate database leave a spot at the top of the reame for my demo link leave everything unstaged and list the files changed and checks run.

Result: No infrastructure file had changed (the Docker change was rejected before it ran). Wrote `README.md` (demo link placeholder at the top, steps 1–10 in order, logins, production mode, configuration, API, known limitations, troubleshooting) and `docs/ARCHITECTURE.md` (14 patterns with location, reason and rejected alternative, plus an invariants table); filled the worklog key prompts and two highlighted corrections. A fresh clone with a separate database followed the README in 98 s: all steps passed except `docker compose up`, which conflicts with the running stack's fixed container name (documented). Tests 211/211, e2e 72/72, lint and typecheck clean. Everything left unstaged.

---

## Prompt 26: ~1:58:40 PM PKT

> ensure the gitignore is proper with actual things so i can perform the last commit

Result: Rewrote `.gitignore` for what this project generates: `.env` (template kept), `node_modules/`, `src/generated/`, `.next/`, `next-env.d.ts`, `*.tsbuildinfo`, `*.log`, the task PDF, Claude Code local settings, `*.pem`, and OS/editor files. Dropped template leftovers for yarn/pnpm, Vercel, `out/`, `build/` and coverage. No tracked file is ignored, and the only files left to add are `README.md` and `docs/ARCHITECTURE.md`. Unstaged.

---
