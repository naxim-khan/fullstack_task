# Architecture

This document names each design pattern in the Mailbox Order Manager. For each one it says where the pattern lives, why it was chosen, and one alternative that was rejected. File paths are relative to the repository root.

## Overview

```
 Browser
   │  pages, forms (server actions), fetch
   ▼
 src/proxy.ts ── session gate (real 307 to /login before render)
   ▼
 src/app/**              thin: parse input → call a service → map result or error
   │  page.tsx / actions.ts / api/**/route.ts
   ▼
 src/server/forms/*      FormData → service call → form state     (server actions only)
   ▼
 src/server/services/*   business rules, transactions, authorization
   │        │
   │        └── src/domain/*            pure: state machine, zod schemas, typed errors
   ▼
 src/server/repositories/*   every Prisma query
   ▼
 PostgreSQL 16  ◄─────────────────────────────┐
                                              │  FOR UPDATE SKIP LOCKED
 src/worker/main.ts (separate process) ── provisioning-service ── MailboxProvider (Strategy)
                                                                   ├─ Google (mock)
                                                                   └─ Microsoft (mock)
```

Order status flow. `src/domain/order/order-state-machine.ts` is the only place that defines it.

```
PENDING ──► PROVISIONING ──► ACTIVE
   ▲              │
   │              ▼
   └────────── FAILED        (admin retry only)
```

---

## Patterns

### 1. Layered architecture (thin routes, service layer, repositories)

**Where:**
- Routes: `src/app/**`, such as `api/orders/route.ts`, `orders/new/actions.ts` and `orders/[id]/page.tsx`.
- Services: `src/server/services/`.
- Repositories: `src/server/repositories/`.
- Pure domain code: `src/domain/`.

**Why:**
- The task treats business logic in route handlers as a red flag.
- Because routes only parse input, call a service and map the result, the same use case serves three entry points with identical rules: the JSON API, a server action and a page. For example, `retryOrder` is used by both `POST /api/orders/:id/retry` and the Retry button.
- Services take a `db` parameter, so the integration tests call them directly against a real PostgreSQL test database, without HTTP.

**Rejected:** putting the logic in server actions or route handlers, which is the default style in Next.js. The rules would end up duplicated between the API and the forms, and could only be tested through HTTP.

### 2. Repository

**Where:**
- `src/server/repositories/order-repository.ts`
- `src/server/repositories/auth-repository.ts`

**Why:**
- Every Prisma call and every raw SQL statement lives in one place. That covers the `FOR UPDATE SKIP LOCKED` claim, the row lock for retry, and the keyset page query.
- Services read as use cases.
- Query shapes can be unit-tested. `order-repository.test.ts` pins the sort keys, the cursor bound, the scope and the limit.
- Functions accept `PrismaClient | TransactionClient`, so a service can compose several of them inside one transaction.

**Rejected:** calling Prisma directly from services. That works for small apps, but the SQL that matters most (claiming, locking, paging) would be spread across business code, and there would be no single place to review it.

### 3. State machine (pure module)

**Where:**
- `src/domain/order/order-state-machine.ts`: `ORDER_TRANSITIONS`, `canTransition` and `assertTransition`.
- Tests in `order-state-machine.test.ts` cover all 16 status pairs.

**Why:**
- Invariant 3 says every status change must be checked by one authority.
- The module has no I/O, so it is trivially unit-testable.
- Services call `assertTransition` before every write:
  - claim: PENDING → PROVISIONING
  - finish: PROVISIONING → ACTIVE or FAILED
  - retry: FAILED → PENDING
- An illegal move throws `InvalidTransitionError`, which the API maps to 409. Authorization, such as "retry is admin-only", stays in the service, so the machine answers only "is this move legal?".

**Rejected:** a state machine library such as XState. Four states and four edges do not justify the dependency. Also rejected: a PostgreSQL trigger. It would enforce the rules but give poor error messages, and it would need DB-level tests for every rule.

### 4. Strategy (provider abstraction)

**Where:**
- `src/server/providers/mailbox-provider.ts`: the `MailboxProvider` interface and `ProviderRegistry`.
- `src/server/providers/mock-provider.ts`: `MockMailboxProvider` for `GOOGLE` and `MICROSOFT`, and `createMockProviders()`.

**Why:**
- The worker looks up `providers[order.provider]` and calls `provisionMailbox`. It never branches on the provider.
- A real Google Workspace or Microsoft Graph client would replace the mock without touching the worker.
- The mocks take `random` and `sleep` as injected functions. That gives realistic behaviour in the worker (1–3 s per call, 20% failure, configurable through env) and fully deterministic tests.
- Expected failures are returned as `{ ok: false, error }` instead of thrown. An unexpected throw is caught and recorded as that mailbox's failure.

**Rejected:** a `switch (provider)` inside the provisioning service. Every new provider, and every test double, would then mean editing business code.

### 5. Database-backed job queue with a competing-consumers worker

**Where:**
- `src/worker/main.ts`: the separate process (`npm run worker`) that runs the loop.
- `src/server/services/provisioning-service.ts`: `claimNextOrder`, `provisionClaimedOrder` and `runOnce`.
- `lockNextPendingOrderId` in the order repository.

**Why:**
- The orders table already is the queue: `status = 'PENDING'`, oldest first.
- The claim runs one short transaction: `SELECT … WHERE status='PENDING' ORDER BY created_at, id LIMIT 1 FOR UPDATE SKIP LOCKED`, then updates the order to PROVISIONING (with `claimed_by`, `claimed_at` and `attempts + 1`) and inserts the audit entry. That transaction commits *before* any provider call, so:
  - two workers can never claim the same order (invariant 2). Tested with two real worker processes in `tests/integration/provisioning-worker.test.ts`;
  - slow provider calls never hold a lock or an open transaction;
  - a crash leaves a visible PROVISIONING order rather than silently rolling back.
- The final transition is guarded with `WHERE status='PROVISIONING' AND claimed_by = <this worker>`. A worker that lost its claim cannot overwrite the result (`LostClaimError`).
- Mailbox success is guarded with `status <> 'ACTIVE'`, so on a retry, mailboxes that already succeeded are never sent to the provider again.

**Rejected:** Redis with BullMQ, or `pg-boss`. Either means a second source of truth for status, and a dual-write problem between the queue and the orders table, for a workload PostgreSQL handles easily. Also rejected: a conditional `UPDATE … WHERE status='PENDING'` without `SKIP LOCKED`. It is correct too, but concurrent workers would contend for the same oldest row instead of each taking the next free one.

### 6. Idempotency key backed by a unique constraint

**Where:**
- The `@@unique([customerId, idempotencyKey])` constraint in `prisma/schema.prisma`.
- `createOrder` in `src/server/services/order-service.ts`.

**Why (invariant 1):**
- The client sends an `idempotencyKey`. The create form renders a fresh UUID and keeps the same key when a submission is retried after errors.
- `createOrder` first looks up an existing order with that key.
- If none exists, it inserts the order, its mailboxes and the first audit entry in one transaction.
- If a concurrent request wins the race, the insert fails with a unique violation (`P2002`). The service then re-reads the winner and returns it, so both callers get the same order id.
- Reusing a key with a different payload is a 409 `IDEMPOTENCY_CONFLICT`, never a silent overwrite.
- Tested with simultaneous identical requests: one order, no duplicate mailboxes or audit entries.

**Rejected:** checking before inserting, with no constraint. Two simultaneous requests would both see "no order" and both insert. A pre-check is only an optimisation; the constraint is the guarantee.

### 7. Audit log written in the same transaction (atomic state change + audit)

**Where:**
- `insertAuditEntry` in the order repository.
- Called inside the same `db.$transaction` as every status update: `createOrder`, `claimNextOrder`, `provisionClaimedOrder` (finish) and `retryOrder`.

**Why (invariant 4):**
- A status change without its audit row, or an audit row without its change, is impossible.
- Each entry records `from`, `to`, the actor (`customer`, `admin`, or `worker:<id>`, plus `actor_user_id` when a person acted), a reason and a timestamp.
- The detail page lists entries by `created_at, id`.
- Rollback tests install a failing `BEFORE INSERT` trigger and assert that nothing at all was written.

**Rejected:** a PostgreSQL trigger that writes the audit row. It cannot know the acting user or the reason without passing session variables through every connection. Also rejected: logging after commit, which can lose entries on a crash.

### 8. Typed domain errors mapped to one JSON error shape

**Where:**
- `src/domain/errors.ts`: `DomainError` subclasses, each with a `code`. `InvalidTransitionError` lives next to the state machine.
- `src/server/http/error-response.ts`: maps each code to an HTTP status.
- `src/server/forms/*`: maps the same errors to form messages.

**Why:**
- Every API error has the same body: `{ error: { code, message, issues? } }`.
- Status codes come from the error code, never from parsing message text.
- Unknown errors become a 500 with no internal details.
- Pages handle expected errors with `ErrorState` or `notFound()`.

**Rejected:** a `try/catch` in each route that returns ad-hoc `{ message }` bodies and status codes. Responses become inconsistent and status codes drift between routes.

### 9. Validation at the boundary with zod

**Where:**
- `src/domain/order/order-input.ts`: the create-order schema.
- `src/domain/order/order-list.ts`: the cursor, status and provider filters, and the order id.
- `src/domain/auth/login-input.ts`: the login schema.

**Why:**
- Services validate untrusted input on entry and return `ValidationError` with field-level issues. The forms show these inline and the API returns them as `issues`.
- Unknown keys, such as a smuggled `customerId`, are stripped. The customer always comes from the session.
- `mailboxCount` accepts only integers 1–50, or digit-only strings from forms. `z.coerce` was removed after it accepted `true` and `[1]`; see the worklog.

**Rejected:** relying on the TypeScript types and the HTML `min`/`max` attributes. Neither exists at runtime for a hand-made HTTP request.

### 10. Keyset (cursor) pagination done in PostgreSQL

**Where:**
- `listOrdersPage` in the order repository.
- Cursor encoding and decoding in `src/domain/order/order-list.ts`.
- Indexes in migrations `20261204080432_order_list_indexes` and `20261204082111_order_filter_indexes`.

**Why:**
- Pages are sorted by `(created_at DESC, id DESC)`, so orders with identical timestamps still page deterministically.
- The opaque cursor encodes `{createdAt, id, direction}`. "Previous" runs the mirrored query in ascending order, then reverses the rows.
- The query fetches 21 rows to detect a next page, so there is no `COUNT`.
- Composite indexes cover each access path: per customer, all orders, by status, by provider, and status + provider. EXPLAIN tests on 20k rows assert an Index Scan with no Sort.
- Filters are validated, combined with AND in SQL, and kept in the pagination links. Changing a filter resets the cursor.

**Rejected:** `OFFSET`/`LIMIT`. It gets slower with depth, and it skips or repeats rows when orders are inserted while someone is paging.

### 11. Database-backed sessions with a request gate (proxy)

**Where:**
- `src/server/services/auth-service.ts` and `src/server/auth/*`.
- `src/proxy.ts`.
- `src/server/http/same-origin.ts`.

**Why:**
- At sign-in, the password is checked against its bcrypt hash. The session token is random, and only its SHA-256 hash is stored.
- The cookie is http-only, `SameSite=Lax`, and `Secure` in production. It expires after 7 days, checked by the database clock.
- Sign-out deletes the row, so a stolen cookie can be revoked. Signing in again rotates the token.
- The proxy resolves the session before rendering and returns a real 307 to `/login`. Every page and action still calls `requireUser()`, and services check the role again.
- POSTs must match `APP_ORIGIN` exactly.

**Rejected:**
- Stateless JWT sessions. They cannot be revoked on sign-out without a deny-list, which is a session table again.
- Auth.js. It adds a dependency and configuration that two seeded roles do not need.

### 12. Form adapters (FormData → service → form state)

**Where:**
- `src/server/forms/create-order-form.ts`
- `src/server/forms/retry-order-form.ts`

**Why:**
- Server actions in `src/app/**/actions.ts` are one-liners: get the user, call the adapter, redirect.
- The adapter maps a service result or domain error to UI state: field errors, entered values echoed back, the same idempotency key, and a submission counter for the error toast.
- It takes the user as a parameter, so it is integration-tested without Next.js. One such test covers a signed-out submission, which writes nothing.

**Rejected:** writing the mapping inside each server action. Untestable without a running Next.js server, and it would drift between forms.

### 13. Dependency injection through default parameters

**Where:**
- Every service takes `db: PrismaClient = prisma`.
- The provisioning service takes `providers: ProviderRegistry`.
- The mock providers take `random` and `sleep`.

**Why:** tests pass a test-database client, deterministic providers, or a failing provider without any module mocking. Production code just uses the defaults.

**Rejected:** a DI container (for example `tsyringe`) or `vi.mock` module patching. The first is heavy for this size of app; the second couples tests to import paths and hides real wiring bugs.

### 14. Frontend: design tokens, presentational components, hooks for behaviour

**Where:**
- `src/app/globals.css`: the only place for tokens. Tailwind's default palettes are cleared.
- `src/components/ui`: primitives such as `Button`, `FormField`, `DataTable`, `CursorPagination` and `EmptyState`.
- `src/components/layout`: the shell, sidebar and top bar.
- `src/components/orders`: feature components.
- `src/hooks`: all client behaviour.
- `src/config`: navigation, labels and notices.

**Why:**
- UI files only render markup: no data access, no auth, no effects. Pages compose them after resolving data through `src/server`.
- Loading states (`loading.tsx` with matching skeletons), empty states, error states and toasts use the same components everywhere.
- Hiding a link is never authorization; the server checks every page and action.

**Rejected:** installing a component kit (shadcn/ui, MUI). A dozen small primitives built on the tokens kept the dependency list short, and gave full control over accessibility (labels, `aria-current`, focus ring).

---

## Where the invariants are enforced

| Invariant | Enforced in | Proven by |
|---|---|---|
| Idempotent creation | unique `(customer_id, idempotency_key)` + P2002 re-read in `createOrder` | `tests/integration/create-order.test.ts` (simultaneous requests) |
| No double processing | `FOR UPDATE SKIP LOCKED` claim committed before provider calls; guarded finish | `tests/integration/provisioning-worker.test.ts` (two real worker processes) |
| Status changes only via the state machine | `assertTransition` before every write | `src/domain/order/order-state-machine.test.ts` (16 pairs) |
| Audit entry in the same transaction | `insertAuditEntry` inside each status transaction | rollback tests with a failing trigger |
| Retry only from FAILED, admin only | `retryOrder`: role check, row lock, `assertTransition` | `tests/integration/order-detail-and-retry.test.ts`, `tests/e2e/order-detail.e2e.test.ts` (403 / 409) |
| Customers see only their own orders | scope from the session in `listOrders` / `getOrderDetail` (NotFound for others) | integration + e2e isolation tests, including by direct URL |
| 1–50 mailboxes, google or microsoft | zod schema + DB `CHECK` / enum | `create-order.test.ts` validation cases |
