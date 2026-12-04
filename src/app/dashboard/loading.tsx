import { Container, LoadingRegion, Skeleton, SkeletonText } from "@/components/ui";

/** Shown while the dashboard resolves the session. Same layout as the page, so nothing jumps. */
export default function DashboardLoading() {
  return (
    <LoadingRegion label="Loading dashboard…" className="flex flex-1 flex-col">
      <div className="border-b border-border bg-surface">
        <Container className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-8 w-56" />
        </Container>
      </div>
      <Container className="flex flex-col gap-8 py-8">
        <Skeleton className="h-8 w-40 sm:h-9" />
        <SkeletonText lines={3} className="max-w-md" />
      </Container>
    </LoadingRegion>
  );
}
