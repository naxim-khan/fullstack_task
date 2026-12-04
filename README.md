# Mailbox Order Manager

**Demo video** (click to watch on YouTube):

[![Mailbox Order Manager demo](https://img.youtube.com/vi/vvJXmixKcdY/maxresdefault.jpg)](https://youtu.be/vvJXmixKcdY)

An internal tool for ordering pre-warmed Google and Microsoft mailboxes.

- **Customers** sign in, create orders (domain, provider, 1–50 mailboxes) and see only their own orders.
- **Admins** see every order, filter by status and provider, open any order's per-mailbox status and audit log, and retry failed orders.
- **A separate worker process** provisions mailboxes through mocked Google and Microsoft providers. Each call takes a few seconds and fails about 20% of the time. Several workers can run at once without ever processing the same order twice.

**Stack:** Next.js 16 (App Router, strict TypeScript), PostgreSQL 16 (Docker Compose), Prisma 7, zod and Vitest.

**More documentation**
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md): each design pattern, where it lives, why it was chosen, and an alternative that was rejected.
- [`docs/AI_WORKLOG.md`](docs/AI_WORKLOG.md): how the work with Claude Code went, key prompts, corrections, and time per phase.
- [`docs/PROMPTS.md`](docs/PROMPTS.md): the full prompt log.

---

## Quick start (clean clone)

Run every command from the repository root, in this order.

Measured on a fresh clone with npm's download cache already warm: 35 s from `git clone` to a signed-in app with the worker processing orders, and 98 s including every test, lint and typecheck. A cold `npm ci` adds the time to download about 535 packages.

### 1. Prerequisites

| Tool | Version used | Check |
|---|---|---|
| Node.js | 24.x (tested with 24.13) | `node -v` |
| npm | 11.x (comes with Node 24) | `npm -v` |
| Docker with Compose v2 | Docker 29, Compose 5 | `docker compose version` |

The defaults need these free local ports:
- 5432 (PostgreSQL)
- 3000 (the app)
- 3100 (the end-to-end test server)

You can change any of them; see [Troubleshooting](#troubleshooting).

### 2. Clone and configure

```bash
git clone <repo-url> mailbox-order-manager
cd mailbox-order-manager
cp .env.example .env
```

The defaults in `.env.example` work as-is for local development. The variables are explained under [Configuration](#configuration).

### 3. Start PostgreSQL

```bash
docker compose up -d --wait
```

This starts `postgres:16-alpine`. It uses the credentials from `.env` and a named volume (`pgdata`), so data survives restarts. `--wait` returns once the healthcheck (`pg_isready`) passes.

### 4. Install dependencies

```bash
npm ci
```

`postinstall` runs `prisma generate`, which writes the typed client to `src/generated/prisma`. That folder is not committed.

### 5. Apply migrations

```bash
npm run db:deploy
```

This runs `prisma migrate deploy`, which applies the migrations in `prisma/migrations` and creates the database if it is missing. It is safe to run again.

When you change `prisma/schema.prisma` during development, use `npm run db:migrate` (`prisma migrate dev`) to create a new migration.

### 6. Seed the users

```bash
npm run db:seed
```

The seed upserts users by email, so running it again is safe.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@example.com` | `admin123` |
| Customer | `alice@example.com` | `customer123` |
| Customer | `bob@example.com` | `customer123` |

These are local development credentials only.

### 7. Start the app (terminal 1)

```bash
npm run dev
```

Open <http://localhost:3000> and sign in with a user from step 6.

### 8. Start the worker (terminal 2)

```bash
npm run worker
```

The worker polls for PENDING orders every 2 s.

- To drain the queue once and exit, run `npm run worker -- --once`.
- To see two workers share the queue safely, start `npm run worker` in a third terminal.
- `Ctrl+C` lets the worker finish the order it is working on, then it exits.

#### Worker commands

**Normal run (about 20% of mailboxes fail)**
```bash
npm run worker
```

**Every order ends ACTIVE**
```bash
PROVIDER_FAILURE_RATE=0 npm run worker
```

**Every order ends FAILED (to test admin retry)**
```bash
PROVIDER_FAILURE_RATE=1 npm run worker
```

**Keep orders PENDING (do not start a worker; new orders wait in the queue)**
```bash
# stop every running worker with Ctrl+C, then create orders in the app
```

**Slow provider calls (to watch PROVISIONING)**
```bash
PROVIDER_MIN_DELAY_MS=8000 PROVIDER_MAX_DELAY_MS=10000 npm run worker
```

**Fast provider calls**
```bash
PROVIDER_MIN_DELAY_MS=100 PROVIDER_MAX_DELAY_MS=200 npm run worker
```

**Drain the queue once and exit**
```bash
npm run worker -- --once
```

**Two workers at once (run each in its own terminal)**
```bash
WORKER_ID=worker-a npm run worker
WORKER_ID=worker-b npm run worker
```

**Poll more often**
```bash
WORKER_POLL_MS=500 npm run worker
```

### 9. Try the main flow

1. **Alice places an order.** Sign in as `alice@example.com`, open **New order**, and place an order (for example `acme.com`, Google, 3 mailboxes). It appears in **My orders** as `PENDING`.
2. **The worker processes it.** It claims the order (`PROVISIONING`), calls the provider once per mailbox, and finishes the order as `ACTIVE` or `FAILED`. With the default 20% failure rate per mailbox, an order of 3–5 mailboxes often fails.
   - To force an outcome for a demo, restart the worker with `PROVIDER_FAILURE_RATE=0 npm run worker` or `PROVIDER_FAILURE_RATE=1 npm run worker`.
3. **Check the result.** Open the order: it shows each mailbox's status and the audit log (who changed what, when, and why). Reload the page to see the worker's progress.
4. **The admin retries.** Sign in as `admin@example.com` and open **All orders**. Filter with Status = Failed (optionally with a provider), then open the order and click **Retry order**.
   - The order goes back to `PENDING`, and a `FAILED → PENDING` audit entry by the admin is added.
   - Mailboxes that already succeeded are kept; the worker retries only the failed ones.

### 10. Run the checks

```bash
npm test             # unit + integration (Vitest)
npm run test:e2e     # production build + HTTP tests against `next start`
npm run lint
npm run typecheck
```

| Command | What it runs | Database |
|---|---|---|
| `npm run test:unit` | Pure modules: state machine, cursor and filter parsing, providers, origin check, helpers | none |
| `npm run test:integration` | Services against real PostgreSQL: idempotent creation, concurrent workers, retry, authorization, pagination and filters, EXPLAIN index checks | `<DB>_test` |
| `npm test` | Both of the above | `<DB>_test` |
| `npm run test:e2e` | `next build`, then `next start` on port 3100 and HTTP tests: auth, isolation by direct URL, filters, retry API, pages | `<DB>_test` |

The tests never touch your development database.
- The test database is `DATABASE_URL` with `_test` appended to the database name, or `TEST_DATABASE_URL` if you set it.
- The test runner creates and migrates it automatically, and refuses to run against any database whose name does not end in `_test`, because the tests truncate tables.

---

## Running in production mode

```bash
npm run db:deploy          # apply migrations (never `migrate dev` in production)
npm run build
npm start                  # next start on PORT (default 3000)
npm run worker             # in its own process; start more for throughput
```

Before you do:
- Set `NODE_ENV=production`. `next start` sets it for the app.
- Set `DATABASE_URL`.
- Set `APP_ORIGIN` to the public origin. Sign-in and sign-out reject any POST whose `Origin` does not match it exactly.
- In production the session cookie is `Secure`, so serve the app over HTTPS. `localhost` also works.

## Configuration

All variables live in `.env`. Start by copying `.env.example`.

| Variable | Default | Used by |
|---|---|---|
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` / `POSTGRES_PORT` | `mailbox` / `mailbox` / `mailbox_orders` / `5432` | `docker-compose.yml` |
| `DATABASE_URL` | `postgresql://mailbox:mailbox@localhost:5432/mailbox_orders?schema=public` | app, worker, Prisma CLI. It must match the values above |
| `APP_ORIGIN` | `http://localhost:3000` | origin check on sign-in and sign-out |
| `WORKER_POLL_MS` | `2000` | worker: idle wait between polls |
| `PROVIDER_FAILURE_RATE` | `0.2` | mock providers: chance that a mailbox call fails (0–1) |
| `PROVIDER_MIN_DELAY_MS` / `PROVIDER_MAX_DELAY_MS` | `1000` / `3000` | mock providers: simulated latency per call |
| `TEST_DATABASE_URL` | `DATABASE_URL` + `_test` | tests. The name must end in `_test` |
| `E2E_PORT` | `3100` | the e2e test server |

## Project layout

```
prisma/                 schema, migrations, seed
src/app/                routes (thin): pages, server actions, API route handlers
src/server/services/    business logic: orders, provisioning, auth, dashboard
src/server/repositories/  all Prisma access
src/server/providers/   MailboxProvider interface (Strategy) + mocked Google / Microsoft
src/server/forms/       FormData → service call → form state (field errors, kept values)
src/domain/             pure modules: order state machine, zod input schemas, typed errors
src/worker/main.ts      the standalone worker process (`npm run worker`)
src/components/         UI primitives, app shell, order feature components
tests/integration/      service tests against a real PostgreSQL test database
tests/e2e/              HTTP tests against the production build
```

The full rules are in `CLAUDE.md`, and the reasoning is in `docs/ARCHITECTURE.md`.

## HTTP API

Every error has the same shape: `{ "error": { "code", "message", "issues?" } }`.

| Method | Path | Who | Responses |
|---|---|---|---|
| `POST` | `/api/auth/login` | anyone | form: 303 to `/dashboard` (bad credentials: 303 to `/login?error=invalid`); JSON: 200 `{ user }` or 401 |
| `POST` | `/api/auth/logout` | signed in | form: 303 to `/login`; JSON: 204 |
| `GET` | `/api/orders?status=&provider=&cursor=` | signed in. Customers get their own orders; admins get all | 200 `{ orders, nextCursor, prevCursor, filters }`, 400 on a bad filter or cursor |
| `POST` | `/api/orders` | customer | 201 created, 200 repeat of the same `idempotencyKey`, 400 invalid input, 403 for admins, 409 key reused with a different payload |
| `POST` | `/api/orders/:id/retry` | admin | 200 `{ order }`. Other responses: 403 not an admin, 404 unknown order, 409 order not `FAILED` |

All POSTs require a same-origin request, and the API answers 401 when you are signed out.

## Known limitations

- **No recovery for a stuck `PROVISIONING` order.** If a worker process dies while provisioning, its order stays `PROVISIONING`. The claim records `claimed_by` and `claimed_at`, but nothing yet re-queues stale claims. An admin can only retry `FAILED` orders.
- **The providers are mocks.** A real provider would need its own idempotency key per mailbox, because a crash between a successful provider call and recording it would otherwise create the mailbox twice on the next attempt.
- **No automatic retries or backoff.** Failed orders wait for an admin.
- **The worker polls.** It checks for PENDING orders every 2 s instead of using `LISTEN/NOTIFY`, and it runs TypeScript through `tsx` rather than a compiled bundle.
- **The detail page does not update live.** Reload it to see the worker's progress.
- **Accounts are seeded only.** There is no sign-up, password reset or user management, and no rate limiting on sign-in.
- **Containers cover only PostgreSQL.** The app and the worker run with npm. There is no Dockerfile.
- **One container name per machine.** `docker-compose.yml` sets `container_name: mailbox-orders-db`, so only one copy of this stack can run on a machine at a time.
- **Visual QA was manual.** The UI is covered by HTTP-level tests, not browser tests.

## Troubleshooting

- **Port 5432 is in use.** Set `POSTGRES_PORT` (for example `5433`) in `.env`, and change the port in `DATABASE_URL` to match.
- **Port 3000 is in use.** Run `npm run dev -- -p 3001` and set `APP_ORIGIN="http://localhost:3001"`.
- **Port 3100 is in use.** Run the e2e tests with `E2E_PORT=3101 npm run test:e2e`.
- **`container name "/mailbox-orders-db" is already in use`.** Another copy of this project is running its database. Stop it with `docker compose down` in that copy, or point this copy's `DATABASE_URL` at a different database name on the running server. `npm run db:deploy` creates that database.
- **Prisma reports a missing generated client.** Run `npm run db:generate`.
- **Start over with an empty database.** Run `docker compose down -v`. This deletes the volume and all its data.
