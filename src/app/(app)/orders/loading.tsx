import { PageHeaderSkeleton } from "@/components/layout";
import { DataTableSkeleton, LoadingRegion, Skeleton } from "@/components/ui";

export default function OrdersLoading() {
  return (
    <LoadingRegion label="Loading orders…" className="flex flex-col gap-6">
      <PageHeaderSkeleton />
      <Skeleton className="h-20" />
      <DataTableSkeleton columns={5} rows={8} />
    </LoadingRegion>
  );
}
