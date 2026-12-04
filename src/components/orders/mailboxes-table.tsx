import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime, formatNumber } from "@/lib/format";
import type { OrderDetail } from "@/server/services/order-service";
import { MailboxStatusBadge } from "./mailbox-status-badge";

type Mailbox = OrderDetail["mailboxes"][number];

const columns: DataTableColumn<Mailbox>[] = [
  { id: "address", header: "Mailbox", cell: (m) => <span className="font-mono text-ink">{m.address}</span> },
  { id: "status", header: "Status", cell: (m) => <MailboxStatusBadge status={m.status} /> },
  { id: "attempts", header: "Attempts", cell: (m) => formatNumber(m.attempts), align: "end", hideBelow: "sm" },
  {
    id: "provisioned",
    header: "Provisioned",
    cell: (m) =>
      m.provisionedAt ? <time dateTime={m.provisionedAt.toISOString()}>{formatDateTime(m.provisionedAt)}</time> : "—",
    hideBelow: "md",
    className: "text-ink-muted",
  },
  {
    id: "error",
    header: "Last error",
    cell: (m) => m.error ?? "—",
    hideBelow: "lg",
    className: "max-w-xs truncate text-ink-muted",
  },
];

/** Every mailbox of one order with its own status, so partial failures are visible. */
export function MailboxesTable({ mailboxes }: { mailboxes: readonly Mailbox[] }) {
  const active = mailboxes.filter((m) => m.status === "ACTIVE").length;
  return (
    <DataTable
      title="Mailboxes"
      description={`${formatNumber(active)} of ${formatNumber(mailboxes.length)} active.`}
      caption="Mailboxes in this order"
      columns={columns}
      rows={mailboxes}
      getRowKey={(m) => m.id}
      empty={<EmptyState title="No mailboxes" />}
    />
  );
}
