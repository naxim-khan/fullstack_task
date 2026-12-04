import { AppShell, AppTopbarSkeleton, PageHeaderSkeleton, SidebarSkeleton } from "@/components/layout";
import { DataTableSkeleton, LoadingRegion } from "@/components/ui";
import { OrderStatsSkeleton } from "./_components/order-stats";

/** Shown while the dashboard loads. Same frame and boxes as the page, so nothing jumps. */
export default function DashboardLoading() {
  return (
    <LoadingRegion label="Loading dashboard…" className="flex flex-1 flex-col">
      <AppShell sidebar={<SidebarSkeleton items={1} />} topbar={<AppTopbarSkeleton />}>
        <PageHeaderSkeleton />
        <OrderStatsSkeleton />
        <DataTableSkeleton columns={6} rows={5} />
      </AppShell>
    </LoadingRegion>
  );
}
