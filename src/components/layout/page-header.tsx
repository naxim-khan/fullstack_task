import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** The page's <h1>, a short description and optional actions. One per page. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
        {description && <p className="text-sm text-ink-muted">{description}</p>}
      </div>
      {actions}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <Skeleton className="h-8 w-48 sm:h-9" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  );
}
