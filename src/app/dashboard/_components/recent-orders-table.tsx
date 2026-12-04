import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PROVIDER_LABELS } from "@/config/orders";
import { formatDateTime, formatNumber, shortId } from "@/lib/format";
import type { RecentOrder } from "@/server/services/dashboard-service";

const columns = (showCustomer: boolean): DataTableColumn<RecentOrder>[] => [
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
    ? [{ id: "customer", header: "Customer", cell: (o: RecentOrder) => o.customerEmail, hideBelow: "md" as const }]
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

/** The newest orders the viewer may see. Admins also get the customer column. */
export function RecentOrdersTable({ orders, showCustomer }: { orders: RecentOrder[]; showCustomer: boolean }) {
  return (
    <DataTable
      title="Recent orders"
      description={showCustomer ? "The newest orders from every customer." : "Your newest orders."}
      caption="Recent orders, newest first"
      columns={columns(showCustomer)}
      rows={orders}
      getRowKey={(o) => o.id}
      empty={
        <EmptyState
          title="No orders yet"
          description={
            showCustomer ? "Orders appear here as soon as customers place them." : "Orders you place will appear here."
          }
        />
      }
    />
  );
}
