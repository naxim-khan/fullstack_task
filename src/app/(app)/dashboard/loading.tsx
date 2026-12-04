import { PageHeaderSkeleton } from "@/components/layout";
import { DataTableSkeleton, LoadingRegion } from "@/components/ui";
import { OrderStatsSkeleton } from "./_components/order-stats";

/** Content placeholder; the frame (sidebar, top bar) stays mounted from the layout. */
export default function DashboardLoading() {
  return (
    <LoadingRegion label="Loading dashboard…" className="flex flex-col gap-6">
      <PageHeaderSkeleton />
      <OrderStatsSkeleton />
      <DataTableSkeleton columns={6} rows={5} />
    </LoadingRegion>
  );
}
