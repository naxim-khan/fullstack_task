import { PageHeaderSkeleton } from "@/components/layout";
import { DataTableSkeleton, LoadingRegion } from "@/components/ui";

export default function OrdersLoading() {
  return (
    <LoadingRegion label="Loading orders…" className="flex flex-col gap-6">
      <PageHeaderSkeleton />
      <DataTableSkeleton columns={5} rows={8} />
    </LoadingRegion>
  );
}
