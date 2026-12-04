import type { DataTableColumn } from "@/components/ui/data-table";
import { PROVIDER_LABELS } from "@/config/orders";
import { formatDateTime, formatNumber, shortId } from "@/lib/format";
import type { OrderListItem } from "@/server/services/order-service";
import { OrderStatusBadge } from "./order-status-badge";

/**
 * Columns for every order table (dashboard, my orders, all orders). The customer column is
 * only for admins; customers only ever see their own orders.
 */
export function orderColumns({ showCustomer }: { showCustomer: boolean }): DataTableColumn<OrderListItem>[] {
  return [
    {
      id: "order",
      header: "Order",
      cell: (o) => (
        <div className="flex flex-col">
          <span className="font-medium text-ink">{o.domain}</span>
          <span className="font-mono text-xs text-ink-muted">#{shortId(o.id)}</span>
        </div>
      ),
    },
    ...(showCustomer
      ? [{ id: "customer", header: "Customer", cell: (o: OrderListItem) => o.customerEmail, hideBelow: "md" as const }]
      : []),
    { id: "provider", header: "Provider", cell: (o) => PROVIDER_LABELS[o.provider], hideBelow: "sm" },
    { id: "mailboxes", header: "Mailboxes", cell: (o) => formatNumber(o.mailboxCount), align: "end" },
    { id: "status", header: "Status", cell: (o) => <OrderStatusBadge status={o.status} /> },
    {
      id: "created",
      header: "Created",
      cell: (o) => <time dateTime={o.createdAt.toISOString()}>{formatDateTime(o.createdAt)}</time>,
      hideBelow: "lg",
      className: "text-ink-muted",
    },
  ];
}
