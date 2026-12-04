import { PageHeaderSkeleton } from "@/components/layout";
import { LoadingRegion, Skeleton } from "@/components/ui";

export default function NewOrderLoading() {
  return (
    <LoadingRegion label="Loading order form…" className="flex flex-col gap-6">
      <PageHeaderSkeleton />
      <div aria-hidden="true" className="flex max-w-2xl flex-col gap-6 rounded-lg border border-border bg-surface p-5 sm:p-6">
        {[0, 1].map((i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-10" />
          </div>
        ))}
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
        <Skeleton className="h-10 w-32" />
      </div>
    </LoadingRegion>
  );
}
