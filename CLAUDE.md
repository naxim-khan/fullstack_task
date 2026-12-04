# CLAUDE.md: Mailbox Order Manager

An internal tool for ordering pre-warmed Google and Microsoft mailboxes. Customers create orders and see only their own. Admins see all orders, filter them and retry failures.
Spec: `Full Stack Engineer Test Task Mailbox Order Manager (...).pdf` in the repo root. Time box: 4 hours, hard cap.

## Stack
- Next.js App Router with **strict** TypeScript. No `any`, no `@ts-ignore` unless there is a comment saying why.
- PostgreSQL through Prisma, with migrations and a seed. `docker-compose.yml` runs Postgres. `.env.example` is kept current.
- zod validates every input at the boundary.

## Architecture (layered)
- **Route handlers, server actions and components are thin.** They parse input with zod, call a service and map the result or error to a response or UI. They contain no business rules and no direct Prisma calls.
- **Services** (order service, retry, provisioning) hold the business logic. **Repositories** hold the Prisma access. The **state machine** is a pure module with no I/O.
- **Provider abstraction** (Strategy): one `MailboxProvider` interface with mocked Google and Microsoft implementations. Each call takes a few seconds and fails about 20% of the time.
- **Worker** runs as a separate process from the web app.
- Errors use one shape everywhere: typed domain errors mapped to a consistent JSON error response.

## Frontend: separation of concerns
Each folder has one job. UI files render markup. They do not fetch data, check auth, hold business rules or run effects.

| Concern | Lives in | Rules |
|---|---|---|
| Design tokens | `src/app/globals.css` | The only place for font, type scale, line heights, colors, 4px spacing, radii, widths, focus ring, pointer cursor and toast styling. Default palettes are cleared, so use token classes (`bg-surface`, `text-ink-muted`), never raw hex values or off-system classes. |
| Routes | `src/app/**` (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`, `route.ts`, `actions.ts`) | Thin. Resolve the user and data through `src/server`, map search params with `src/config`, then compose components. Signed-in pages live in the `(app)` route group, whose layout renders the shell once; each page still calls `requireUser()`. Route handlers and server actions: session, then service, then response or redirect. |
| Route-specific UI | `src/app/<route>/_components/` | Used by one route only. Move it to `src/components` once a second route needs it. |
| Reusable UI primitives | `src/components/ui` | Button, ButtonLink (navigation styled as a button), SubmitButton (native and action forms), FormField, RadioGroupField, SelectField, Alert, Badge (tones), StatGrid/StatCard, DataTable (typed columns), CursorPagination, ErrorState, Skeleton/SkeletonText/LoadingRegion, EmptyState, Spinner, Toaster, FlashToast, each with a `*Skeleton` where it has a shape. Presentational, typed props, no data access. Every button passes an explicit `type`. |
| App frame | `src/components/layout` | AppShell (fixed collapsible sidebar plus a full-width content column), Sidebar, AppTopbar, PageHeader, plus their skeletons. App pages are full width; do not add max-width containers. |
| Feature UI | `src/components/<feature>` (e.g. `orders/`) | Components shared by several routes of one feature, e.g. OrderStatusBadge, MailboxStatusBadge, `orderColumns()`, OrderSummary, MailboxesTable, AuditTimeline. |
| Form submission mapping | `src/server/forms` | Turns a FormData submission into service calls and form state (field errors, echoed values, the same idempotency key), e.g. `create-order-form`, `retry-order-form`. Takes the user as a parameter, so it is testable without Next.js. |
| Icons | `src/components/icons` | Inline SVG, `aria-hidden`, drawn in `currentColor`. |
| Client behaviour | `src/hooks` (`use-*.ts`) | All custom hooks: state, effects, subscriptions, browser APIs. A component that needs them calls a hook and keeps only markup, even when the hook has one caller. No JSX in hooks. |
| Pure helpers | `src/lib` | Framework-free functions (`cn`, `isActivePath`) and thin adapters over libraries (`notify` wraps sonner). Unit tested. |
| Constants and config | `src/config` | App name, navigation per role (`navigationFor`), notice codes, order labels, sidebar cookie. Data only. No secrets, no env reads. |
| Server and domain | `src/server`, `src/domain` | Auth, services (e.g. `dashboard-service` for scoped read models), repositories, Prisma, state machine; `src/server/ui` for server-read UI preferences. Never imported by client components (type-only imports are fine). |

Always reuse, never re-create:
- Buttons: `Button` or `SubmitButton`.
- Inputs: `FormField`.
- Loading states: `loading.tsx` plus `LoadingRegion` with the matching skeletons (`SidebarSkeleton`, `AppTopbarSkeleton`, `PageHeaderSkeleton`, `StatCardSkeleton`, `DataTableSkeleton`).
- Metrics: `StatGrid` + `StatCard`. Lists: `DataTable` with typed `DataTableColumn<T>[]`, paged with `CursorPagination` (keyset, sorted and limited in PostgreSQL, never in JS).
- Failures: `error.tsx` with `ErrorState`. Expected errors (e.g. a bad cursor) are rendered by the page with `ErrorState`. Form-level errors: inline `Alert` plus an error toast; field errors stay inline.
- Empty lists: `EmptyState`.
- Toasts: `notify.*` from `@/lib/notify`. Never import `sonner` outside `toaster.tsx` and `notify.ts`.
- After a redirect, show a toast with `withNotice()` in the route handler and `<FlashToast notice={noticeFrom(...)} />` on the page.

Toasts are for transient confirmations. An error that blocks a form stays inline, next to the form (`Alert` or `FormField` `error`). Sidebar links come only from `src/config/navigation.ts`. Hiding a link is not authorization; the server still checks every page and action.

## Invariants: never break these
1. **Idempotent order creation.** Submitting the same order again (same idempotency key) returns the existing order. It never creates a duplicate. A DB unique constraint enforces this, not only a check before the insert.
2. **No double processing.** Two workers running at once must never claim the same PENDING order. Claim atomically in the DB (`SELECT … FOR UPDATE SKIP LOCKED`, or a conditional `UPDATE … WHERE status='PENDING'`), then move the order to PROVISIONING in the same transaction.
3. **State machine is the only way to change status.** `PENDING → PROVISIONING → ACTIVE | FAILED`, and `FAILED → PENDING` (admin retry only). Every other transition is rejected with a domain error.
4. **Every status change writes an audit entry** (from, to, actor, timestamp, reason) **in the same transaction** as the status update.
5. **Only FAILED orders can be retried**, and only by an admin.
6. **Authorization:** a customer can read and create only their own orders. Admin-only actions are checked on the server, never only hidden in the UI.
7. Mailbox count is an integer from 1 to 50. Provider is `google` or `microsoft`.

## Tests (required)
- Unit tests for the state machine: every valid transition passes, every invalid one throws, and retry works only from FAILED.
- An integration test for order creation against a real Postgres: it creates the order and its audit entry, a repeated submission returns the same order, and invalid input is rejected.
- Add a test when you touch an invariant above. Run tests and typecheck before every commit.

## Workflow
- **Make small, meaningful commits**, one concern each. Never make one giant commit.
- **Keep `docs/AI_WORKLOG.md` up to date as you go:** the actual prompts used, the times Claude was wrong and how it was fixed, the manual edits, and the time spent per phase with a running total.
- **Log every user prompt in `docs/PROMPTS.md`.** Do this at the start of each turn, before any other work. Paste the prompt word for word, typos included, with the current PKT time from `TZ=Asia/Karachi date`. Number the prompts in order, add a one-line result, and never edit or delete earlier entries.
- `docs/ARCHITECTURE.md` names each pattern, where it lives, why it was chosen and one rejected alternative.
- Priority if time runs short: order creation and the state machine, then the provider and worker, then the admin list with retry and audit log, then the customer views, then tests. At 4 hours, stop and list what is unfinished.
