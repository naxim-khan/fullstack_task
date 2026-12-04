import { AlertTriangleIcon, CheckCircleIcon, ClockIcon, PackageIcon } from "@/components/icons";
import { StatCard, StatCardSkeleton, StatGrid } from "@/components/ui/stat-card";
import { formatNumber } from "@/lib/format";
import type { OrderStats as Stats } from "@/server/services/dashboard-service";

/** The four headline numbers. All values come from the server, already scoped to the viewer. */
export function OrderStats({ stats }: { stats: Stats }) {
  const inProgress = stats.byStatus.PENDING + stats.byStatus.PROVISIONING;
  return (
    <StatGrid label="Order summary">
      <StatCard
        label="Total orders"
        value={formatNumber(stats.totalOrders)}
        hint={`${formatNumber(stats.totalMailboxes)} mailboxes ordered`}
        icon={<PackageIcon />}
      />
      <StatCard
        label="Active"
        value={formatNumber(stats.byStatus.ACTIVE)}
        hint="Fully provisioned"
        icon={<CheckCircleIcon />}
        tone="success"
      />
      <StatCard
        label="In progress"
        value={formatNumber(inProgress)}
        hint={`${formatNumber(stats.byStatus.PENDING)} pending, ${formatNumber(stats.byStatus.PROVISIONING)} provisioning`}
        icon={<ClockIcon />}
        tone="info"
      />
      <StatCard
        label="Failed"
        value={formatNumber(stats.byStatus.FAILED)}
        hint={stats.byStatus.FAILED > 0 ? "Need attention" : "Nothing to retry"}
        icon={<AlertTriangleIcon />}
        tone="danger"
      />
    </StatGrid>
  );
}

export function OrderStatsSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <StatCardSkeleton key={i} />
      ))}
    </div>
  );
}
