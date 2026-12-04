import { formatDateTime } from "@/lib/format";
import type { OrderDetail } from "@/server/services/order-service";
import { OrderStatusBadge } from "./order-status-badge";

type Entry = OrderDetail["auditEntries"][number];

/** "admin" → "Admin (admin@example.com)", "worker:w-1" → "Worker w-1". */
function actorLabel(entry: Entry): string {
  const [kind, detail] = entry.actor.split(":", 2);
  const name = (kind ?? entry.actor).replace(/^\w/, (c) => c.toUpperCase());
  if (entry.actorEmail) return `${name} (${entry.actorEmail})`;
  return detail ? `${name} ${detail}` : name;
}

/**
 * An order's status history, oldest first: one row per audit entry with the transition, who made
 * it, why, and when. An ordered list, so screen readers announce the sequence.
 */
export function AuditTimeline({ entries }: { entries: readonly Entry[] }) {
  return (
    <ol className="flex flex-col">
      {entries.map((entry, i) => (
        <li key={entry.id} className="relative flex gap-4 pb-6 last:pb-0">
          {i < entries.length - 1 && (
            <span aria-hidden="true" className="absolute top-5 left-2 h-full w-px -translate-x-1/2 bg-border" />
          )}
          <span aria-hidden="true" className="relative mt-1 size-4 shrink-0 rounded-full border-2 border-accent bg-surface" />
          <div className="flex min-w-0 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {entry.fromStatus ? (
                <>
                  <OrderStatusBadge status={entry.fromStatus} />
                  <span aria-label="to">→</span>
                </>
              ) : (
                <span className="font-medium">Created as</span>
              )}
              <OrderStatusBadge status={entry.toStatus} />
            </p>
            <p className="text-sm text-ink">
              {actorLabel(entry)}
              {entry.reason && <span className="text-ink-muted"> · {entry.reason}</span>}
            </p>
            <time dateTime={entry.createdAt.toISOString()} className="text-xs text-ink-muted">
              {formatDateTime(entry.createdAt)}
            </time>
          </div>
        </li>
      ))}
    </ol>
  );
}
