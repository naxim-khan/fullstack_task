"use client";

import { usePathname } from "next/navigation";
import { breadcrumbsFor } from "@/config/navigation";

/** The top bar trail for the current path (from src/config/navigation.ts). */
export function Breadcrumbs() {
  const crumbs = breadcrumbsFor(usePathname());
  return (
    <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-2 text-sm">
        {crumbs.map((crumb, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li key={crumb} className="flex min-w-0 items-center gap-2">
              {i > 0 && (
                <span aria-hidden="true" className="text-ink-muted">
                  /
                </span>
              )}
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
  );
}
