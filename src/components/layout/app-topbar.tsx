import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { SidebarTrigger } from "./sidebar-triggers";

/**
 * Sticky top bar: sidebar trigger, a breadcrumb trail and optional actions at the right. The
 * page's own <h1> lives in the content (<PageHeader>), so the trail is plain navigation text.
 */
export function AppTopbar({ breadcrumbs, actions }: { breadcrumbs: readonly string[]; actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-topbar shrink-0 items-center gap-2 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
      <SidebarTrigger />
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
      <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-2 text-sm">
          {breadcrumbs.map((crumb, i) => {
            const last = i === breadcrumbs.length - 1;
            return (
              <li key={crumb} className="flex min-w-0 items-center gap-2">
                {i > 0 && <span aria-hidden="true" className="text-ink-muted">/</span>}
                <span
                  aria-current={last ? "page" : undefined}
                  className={last ? "truncate font-medium text-ink" : "truncate text-ink-muted"}
                >
                  {crumb}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>
      {actions}
    </header>
  );
}

export function AppTopbarSkeleton() {
  return (
    <div className="flex h-topbar shrink-0 items-center gap-3 border-b border-border bg-surface px-4 sm:px-6">
      <Skeleton className="size-8" />
      <Skeleton className="h-4 w-40" />
    </div>
  );
}
