import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Breadcrumbs } from "./breadcrumbs";
import { SidebarTrigger } from "./sidebar-triggers";

/**
 * Sticky top bar: sidebar trigger, the breadcrumb trail for the current path and optional
 * actions. The page's own <h1> lives in the content (<PageHeader>).
 */
export function AppTopbar({ actions }: { actions?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-topbar shrink-0 items-center gap-2 border-b border-border bg-surface/90 px-4 backdrop-blur sm:px-6">
      <SidebarTrigger />
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-border" />
      <Breadcrumbs />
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
