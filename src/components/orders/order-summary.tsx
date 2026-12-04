import { PROVIDER_LABELS } from "@/config/orders";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { OrderDetail } from "@/server/services/order-service";
import { OrderStatusBadge } from "./order-status-badge";

/** Key facts of one order as a description list. The customer row is for admins. */
export function OrderSummary({ order, showCustomer }: { order: OrderDetail; showCustomer: boolean }) {
  const rows = [
    { label: "Status", value: <OrderStatusBadge status={order.status} /> },
    { label: "Provider", value: PROVIDER_LABELS[order.provider] },
    { label: "Mailboxes", value: formatNumber(order.mailboxCount) },
    ...(showCustomer ? [{ label: "Customer", value: <span className="break-all">{order.customerEmail}</span> }] : []),
    { label: "Provisioning attempts", value: formatNumber(order.attempts) },
    { label: "Created", value: <time dateTime={order.createdAt.toISOString()}>{formatDateTime(order.createdAt)}</time> },
    { label: "Last updated", value: <time dateTime={order.updatedAt.toISOString()}>{formatDateTime(order.updatedAt)}</time> },
    ...(order.lastError ? [{ label: "Last error", value: <span className="text-danger">{order.lastError}</span> }] : []),
  ];

  return (
    <section aria-labelledby="order-summary-heading" className="rounded-lg border border-border bg-surface">
      <h2 id="order-summary-heading" className="border-b border-border px-5 py-4 text-lg font-semibold">
        Summary
      </h2>
      <dl className="grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-col gap-1">
            <dt className="text-sm text-ink-muted">{row.label}</dt>
            <dd className="text-sm font-medium text-ink">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
