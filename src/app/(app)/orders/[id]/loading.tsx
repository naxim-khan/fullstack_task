import { PageHeaderSkeleton } from "@/components/layout";
import { DataTableSkeleton, LoadingRegion, Skeleton, SkeletonText } from "@/components/ui";

export default function OrderDetailLoading() {
  return (
    <LoadingRegion label="Loading order…" className="flex flex-col gap-6">
      <Skeleton className="h-8 w-36" />
      <PageHeaderSkeleton />
      <Skeleton className="h-36" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <DataTableSkeleton columns={4} rows={4} />
        <div aria-hidden="true" className="rounded-lg border border-border bg-surface p-5">
          <SkeletonText lines={6} />
        </div>
      </div>
    </LoadingRegion>
  );
}
