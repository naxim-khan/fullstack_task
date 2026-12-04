import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A short label such as a role or status. Text only, so it never depends on color. */
export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border border-border bg-surface-muted px-1.5",
        "text-xs font-semibold tracking-wide text-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
